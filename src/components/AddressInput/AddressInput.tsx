'use client';

import {
    forwardRef,
    useEffect,
    useId,
    useMemo,
    useRef,
    useState,
    type ClipboardEvent,
    type HTMLAttributes,
    type KeyboardEvent,
    type ReactNode,
} from 'react';
import { mergeRefs, useLocale } from 'react-aria';
import { cn } from '../../utils/cn';
import { useDisabled } from '../../utils/disabled-context';
import { useLayoutEffect } from '../../utils/use-layout-effect';
import { Combobox, ComboboxInput, ComboboxList, ComboboxOption, type ComboboxHandle } from '../Combobox';
import { Error as ErrorMessage } from '../Error';
import { Input } from '../Input';
import { Label } from '../Label';
import { Select } from '../Select';
import { Spinner } from '../Spinner';
import {
    COUNTRIES,
    fieldsOf,
    isComplete,
    normalizeAddress,
    regionsOf,
    rowsOf,
    type AddressCountryRules,
    type AddressErrors,
    type AddressField,
    type AddressValue,
    type FieldInfo,
} from './address';
import { CountryInput, isAutofilled } from './CountryInput';
import { parseAddress, suggestsAddress } from './parse-address';
import styles from './AddressInput.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

/** An address that a provider proposes while the street is typed. */
export interface AddressSuggestion {
    /** Tells the suggestions apart. One without it is left out. */
    id: string;
    /** First line of the suggestion, most often the number and the street. */
    label: string;
    /** Second line: the city, the region, the country. */
    description?: string;
    /** The address, if the search knows it already. When nothing required is missing, `resolve` is not called. */
    address?: Partial<AddressValue>;
}

export interface AddressLookupContext {
    /** Two-letter code of the selected country. */
    country: string;
    locale: string;
    /** Aborts as soon as nobody waits for the answer any more. */
    signal: AbortSignal;
    /** Stays the same from the first search up to the chosen address, for services that charge by session. */
    sessionId: string;
}

/**
 * Where the suggestions come from. Keep it the same between renders, with `useState` or outside of the
 * component: another provider starts the search again.
 */
export interface AddressProvider<Suggestion extends AddressSuggestion = AddressSuggestion> {
    /** Suggestions for what has been typed as the street, the best one first. */
    search(text: string, context: AddressLookupContext): Promise<Suggestion[]>;
    /** The address behind a suggestion that was picked. */
    resolve(suggestion: Suggestion, context: AddressLookupContext): Promise<Partial<AddressValue>>;
    /** Shown below the suggestions, for services that want to be named there. */
    attribution?: ReactNode;
}

export type AddressLookupState = 'idle' | 'searching' | 'resolving';

export interface AddressChangeDetails {
    /** The country is one of `countries` and no required field is empty. */
    complete: boolean;
    /** What the user did: picked a country, picked a suggestion, or typed. */
    source: 'country' | 'input' | 'suggestion';
}

export interface AddressInputProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'defaultValue' | 'onChange'> {
    /** The address. Leave it out to let the component keep it. */
    value?: Partial<AddressValue>;
    /** The address to start with, when the component keeps it. A reset of the form goes back to it. */
    defaultValue?: Partial<AddressValue>;
    /** Called with the whole address after every change. */
    onChange?: (value: AddressValue, details: AddressChangeDetails) => void;
    /** Suggests addresses while the street is typed. Without it all fields are there from the start. */
    provider?: AddressProvider;
    /** Called when a search or the loading of an address starts and ends. */
    onLookupStateChange?: (state: AddressLookupState) => void;
    /** The countries to pick from, as two-letter codes. By default all of them. */
    countries?: readonly string[];
    /** Other regions or other required fields for some countries, by their two-letter code. */
    countryRules?: Record<string, AddressCountryRules>;
    /** Shows only these, of the fields that a country has. The country is always there. */
    fields?: readonly AddressField[];
    /** A message for each field that is not right. `getAddressErrors` finds the empty ones. */
    errors?: AddressErrors;
    disabled?: boolean;
    /** Language of the country names, and the one that `provider` is told. By default that of the browser. */
    locale?: string;
    /** Start of the names of the fields in a form, such as `address.city`. @default 'address' */
    name?: string;
    /** Start of the ids of the fields, such as `<id>-city`. The element around them has none. */
    id?: string;
    /** Name of the group of fields for screen readers. @default 'Address' */
    'aria-label'?: string;
    /** Put in front of what each field tells the browser's autofill, such as `shipping`. */
    autoComplete?: string;
    /** How long the typing has to pause before a search, in milliseconds. @default 350 */
    debounceMs?: number;
    /** How many letters a search needs. @default 3 */
    minQueryLength?: number;
    /** After how many milliseconds an unanswered lookup counts as failed. @default 10000 */
    lookupTimeoutMs?: number;
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

const AUTOFILL: Record<AddressField, string> = {
    country: 'country',
    line1: 'address-line1',
    line2: 'address-line2',
    city: 'address-level2',
    region: 'address-level1',
    postalCode: 'postal-code',
    dependentLocality: 'address-level3',
    sortingCode: 'off',
};

const FILLED = 'Address filled. Review the details below.';
const ENTER_THE_REST = 'Enter the remaining address details.';
const FAILED = 'Failed to load this address. Enter your address manually.';

const hasDetails = (address: AddressValue) =>
    Object.entries(address).some(([name, text]) => name !== 'country' && text.trim() !== '');

const withoutDuplicates = (found: AddressSuggestion[]) =>
    found.filter(({ id }, place) => id && found.findIndex((other) => other.id === id) === place);

/** Fails when `signal` aborts and when the time is up, whether or not the provider cares about either. */
async function lookUp<Answer>(ask: () => Promise<Answer>, signal: AbortSignal, timeout: number): Promise<Answer> {
    let stop = () => {};
    const interruption = new Promise<never>((_, reject) => {
        const cancel = () => reject(new Error('Address lookup canceled.'));
        const timer = setTimeout(() => reject(new Error('Address lookup timed out.')), Math.max(1, timeout));
        signal.addEventListener('abort', cancel);
        stop = () => {
            clearTimeout(timer);
            signal.removeEventListener('abort', cancel);
        };
    });
    try {
        // Not at once, so that an error thrown by the provider is one more answer that fails.
        return await Promise.race([Promise.resolve().then(ask), interruption]);
    } finally {
        stop();
    }
}

interface Query {
    text: string;
    /** The address as it was with this text. When it differs now, somebody else has changed it. */
    address: string;
}

interface Search {
    text: string;
    signal: AbortSignal;
    answer: Promise<AddressSuggestion[]>;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * The fields of an address in the order in which its country writes them, with a search that fills
 * them in. Without a `provider`, or when it fails, they are filled in by hand.
 */
export const AddressInput = forwardRef<HTMLDivElement, AddressInputProps>(
    (
        {
            'aria-label': label = 'Address',
            autoComplete,
            className,
            countries = COUNTRIES,
            countryRules,
            debounceMs = 350,
            defaultValue,
            disabled,
            errors,
            fields: only,
            id,
            locale,
            lookupTimeoutMs = 10000,
            minQueryLength = 3,
            name = 'address',
            onChange,
            onLookupStateChange,
            provider,
            value,
            ...props
        },
        ref,
    ) => {
        const reactId = useId();
        const baseId = id ?? reactId;
        const browserLocale = useLocale().locale;
        const language = locale ?? browserLocale;
        const isDisabled = useDisabled() || Boolean(disabled);

        const rulesOf = (country = '') => countryRules?.[country.toUpperCase()];
        const getFirst = () => normalizeAddress(defaultValue ?? {}, rulesOf(defaultValue?.country));
        const [kept, setKept] = useState(getFirst);
        const given = value ?? kept;
        const rules = rulesOf(given.country);
        const address = normalizeAddress(given, rules);
        const { country } = address;
        const addressKey = JSON.stringify(address);
        const fields = fieldsOf(country, rules, only);
        const regions = regionsOf(country, rules);
        const supported = useMemo(
            () => [...new Set(countries.map((code) => code.toUpperCase()))].filter((code) => COUNTRIES.includes(code)),
            [countries],
        );
        const isSupported = supported.includes(country);

        const rootRef = useRef<HTMLDivElement>(null);
        const setRef = useMemo(() => mergeRefs(ref, rootRef), [ref]);
        const countryRef = useRef<ComboboxHandle>(null);
        const listRef = useRef<ComboboxHandle>(null);
        const streetRef = useRef<HTMLInputElement>(null);

        /** Set by typing in the street, and only by that: nothing else starts a search. */
        const [query, setQuery] = useState<Query | null>(null);
        const [state, setState] = useState<AddressLookupState | 'ready' | 'unavailable'>('idle');
        const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
        /** Stands in the field while the address behind it is loading. */
        const [chosen, setChosen] = useState<string | null>(null);
        /** The street is a plain field. */
        const [isManual, setManual] = useState(!provider);
        const [isExpanded, setExpanded] = useState(() => hasDetails(address));
        const [failure, setFailure] = useState<string | null>(null);
        const [message, setMessage] = useState<string | null>(null);

        const controller = useRef<AbortController | null>(null);
        const search = useRef<Search | null>(null);
        const session = useRef(0);
        /** A suggestion has been picked. Until its address is there, no other one can be. */
        const isPicking = useRef(false);
        const isListOpen = useRef(false);
        /** A word is being put together: in Japanese for example, or any word on an Android keyboard. */
        const isComposing = useRef(false);
        /** Where the cursor was in the street, which turns from one kind of field into the other. */
        const cursor = useRef<[start: number | null, end: number | null] | null>(null);
        /** The search is over, and the street still has the focus. */
        const movesOn = useRef(false);
        /** The address of a change that has just been made, until the page shows it. */
        const upcoming = useRef<AddressValue | null>(null);

        const lookup: AddressLookupState = state === 'searching' || state === 'resolving' ? state : 'idle';
        const isBusy = lookup !== 'idle';
        const isTyped =
            provider !== undefined && !isManual && !isDisabled && isSupported && query?.address === addressKey;
        const isLongEnough = (query?.text.trim().length ?? 0) >= Math.max(1, minQueryLength);
        const isPending = isBusy || (state === 'idle' && isTyped && isLongEnough);
        const showsDetails =
            isExpanded ||
            isManual ||
            !provider ||
            !fields.some((field) => field.name === 'line1') ||
            Object.entries(errors ?? {}).some(([field, error]) => field !== 'country' && field !== 'line1' && error);

        /* ---- Options ---- */

        /** What was typed is an address by itself. It then comes first, and needs no provider. */
        const typed = useMemo(() => {
            if (!isTyped || !query) return null;
            const found = parseAddress(query.text, country, rules);
            return found && isComplete(found, rules, only) ? found : null;
        }, [country, isTyped, only, query, rules]);

        const options = useMemo(() => {
            const typedOption = typed && {
                id: `${baseId}-parsed`,
                key: JSON.stringify(typed),
                label: [typed.line1, typed.line2].filter(Boolean).join(', '),
                description: [
                    typed.city,
                    typed.region,
                    typed.postalCode,
                    new Intl.DisplayNames([language], { type: 'region' }).of(country),
                ]
                    .filter(Boolean)
                    .join(', '),
                suggestion: null,
            };
            if (typedOption && suggestions.some((it) => suggestsAddress(it, typed, language, rules))) {
                return [typedOption];
            }
            const found = suggestions.map((suggestion) => {
                const optionId = `provider:${suggestion.id}`;
                const { description, label: text } = suggestion;
                return { id: optionId, key: optionId, label: text, description, suggestion };
            });
            return typedOption ? [typedOption, ...found] : found;
        }, [baseId, country, language, rules, suggestions, typed]);
        const shownOptions = state === 'resolving' ? [] : options;

        /* ---- Changing the address ---- */

        const cancel = () => {
            controller.current?.abort();
            controller.current = null;
            search.current = null;
            isPicking.current = false;
            setChosen(null);
        };

        /** Ends the search that may be running, and says what there is to do now. */
        const finish = (todo: string | null, nextQuery: Query | null = null) => {
            cancel();
            setQuery(nextQuery);
            setSuggestions([]);
            setFailure(null);
            setState('idle');
            setMessage(todo);
        };

        const commit = (next: AddressValue, source: AddressChangeDetails['source']) => {
            upcoming.current = next;
            queueMicrotask(() => {
                upcoming.current = null;
            });
            if (value === undefined) setKept(next);
            const complete = supported.includes(next.country) && isComplete(next, rulesOf(next.country), only);
            latest.current.onChange?.(next, { complete, source });
        };

        /** The plain field and the one with a list are two elements. */
        const swapStreet = (toManual: boolean) => {
            const field = streetRef.current;
            const hasFocus = field !== null && field === document.activeElement;
            cursor.current = hasFocus ? [field.selectionStart, field.selectionEnd] : null;
            setManual(toManual);
        };

        const edit = (field: AddressField, text: string) => {
            // A browser may fill in one field right after the other, before React has rendered. On Geist the
            // country is lost that way.
            const now = upcoming.current ?? address;
            if (field === 'country' && text === now.country) return;
            if (provider && isManual && !isComposing.current && (field === 'line1' || field === 'country')) {
                swapStreet(false);
            }
            if (field === 'country') {
                session.current += 1;
                finish(null);
                commit(
                    { ...now, country: text, region: '', postalCode: '', dependentLocality: '', sortingCode: '' },
                    'country',
                );
            } else {
                // The street that was picked stays, even if the rest of it no longer comes. On Geist it turns
                // back into the few letters that were typed, while one goes on in the next field.
                const line1 = upcoming.current?.line1 ?? chosen ?? address.line1;
                const next = { ...now, line1, [field]: text };
                finish(null, field === 'line1' && provider ? { text, address: JSON.stringify(next) } : null);
                commit(next, 'input');
            }
        };

        const readStreet = () => parseAddress(address.line1, country, rules);

        /** The search is over. The other fields follow, filled in when an address was found. */
        const goOn = (found: AddressValue | null, source: AddressChangeDetails['source'] = 'input') => {
            finish(found ? FILLED : ENTER_THE_REST);
            movesOn.current = document.activeElement === streetRef.current;
            session.current += 1;
            setExpanded(true);
            if (found) commit(found, source);
        };

        /** The provider has failed. The street turns into a plain field until it is edited again. */
        const giveUp = () => {
            // A word that is not finished yet would be lost with its field.
            if (isComposing.current) listRef.current?.close();
            else swapStreet(true);
            setExpanded(true);
            setSuggestions([]);
            setState('unavailable');
        };

        /** The form was reset. */
        const startOver = () => {
            finish(null);
            setKept(getFirst());
            swapStreet(!provider);
        };

        // For what happens later, such as an answer. On Geist it reaches the `onChange` of the time when it was
        // asked for: a page that keeps its form in one object then loses what was typed elsewhere since.
        const latest = useRef({ lookup, onChange, onLookupStateChange, startOver, typed });
        useLayoutEffect(() => {
            latest.current = { lookup, onChange, onLookupStateChange, startOver, typed };
        });

        /* ---- Asking the provider ---- */

        const contextOf = (signal: AbortSignal) => ({
            country,
            locale: language,
            signal,
            sessionId: `${baseId}-${session.current}`,
        });

        const ask = (source: AddressProvider, text: string, signal: AbortSignal): Search => {
            const found = lookUp(() => source.search(text, contextOf(signal)), signal, lookupTimeoutMs);
            return (search.current = { text, signal, answer: found.then(withoutDuplicates) });
        };

        const pick = async (suggestion: AddressSuggestion) => {
            if (!provider) return;
            const written = readStreet();
            const read = (answer: Partial<AddressValue>) => normalizeAddress({ country, ...answer }, rules);
            /** An apartment that was typed stays, whatever the provider knows about it. */
            const take = (found: AddressValue) =>
                goOn(written?.line2 ? { ...found, line2: written.line2 } : found, 'suggestion');

            const known = suggestion.address && read(suggestion.address);
            if (known?.line1.trim() && known.country === country && isComplete(known, rules, only)) {
                take(known);
                return;
            }

            cancel();
            const { signal } = (controller.current = new AbortController());
            isPicking.current = true;
            setChosen(suggestion.address?.line1 || suggestion.label);
            setFailure(null);
            setState('resolving');
            let found: AddressValue | null = null;
            try {
                found = read(
                    await lookUp(() => provider.resolve(suggestion, contextOf(signal)), signal, lookupTimeoutMs),
                );
            } catch {
                // Handled below, like an address in another country.
            }
            if (signal.aborted) return;
            // On Geist an answer without an address counts as one, and empties the street.
            if (found?.country === country && hasDetails(found)) take(found);
            else if (written) goOn(written);
            else {
                setChosen(null);
                setFailure(FAILED);
                giveUp();
            }
        };

        /** Enter, with nothing to pick from yet: waits for the search and takes its first suggestion. */
        const pickFirst = async () => {
            if (!provider || isPicking.current || !address.line1.trim()) return;
            // On Geist the first suggestion also takes the place of a whole address in which nothing was typed.
            const isDone = !query && isComplete(address, rules, only);
            if (isManual || !isSupported || state === 'ready' || isDone) {
                goOn(readStreet());
                return;
            }
            let running = search.current;
            if (running?.text !== address.line1 || running.signal.aborted) {
                cancel();
                running = ask(provider, address.line1, (controller.current = new AbortController()).signal);
            }
            isPicking.current = true;
            setState('resolving');
            const [first] = await running.answer.catch((): AddressSuggestion[] => []);
            if (running.signal.aborted) return;
            if (first) await pick(first);
            else goOn(readStreet());
        };

        useEffect(() => {
            const own = new AbortController();
            const { signal } = own;
            controller.current?.abort();
            controller.current = own;
            search.current = null;
            isPicking.current = false;
            setChosen(null);
            setSuggestions([]);
            setState('idle');
            const stop = () => controller.current?.abort();
            if (!provider || !query || !isTyped || !isLongEnough) return stop;
            const timer = setTimeout(() => {
                // Enter has started a search of its own.
                if (signal.aborted) return;
                setState('searching');
                ask(provider, query.text, signal)
                    .answer.then((found) => {
                        if (signal.aborted || isPicking.current) return;
                        setSuggestions(found);
                        setState('ready');
                    })
                    .catch(() => {
                        if (signal.aborted || isPicking.current) return;
                        if (latest.current.typed) {
                            setState('ready');
                            return;
                        }
                        setFailure(null);
                        setMessage(ENTER_THE_REST);
                        giveUp();
                    });
            }, debounceMs);
            return () => {
                clearTimeout(timer);
                stop();
            };
            // Only what concerns the search starts it again. The address is part of `query`.
        }, [
            addressKey,
            baseId,
            debounceMs,
            isDisabled,
            isManual,
            isSupported,
            language,
            lookupTimeoutMs,
            minQueryLength,
            provider,
            query,
        ]);

        /* ---- What follows from it ---- */

        // Not for a new callback, which an inline function is each time: it may be what renders the page again.
        useEffect(() => {
            latest.current.onLookupStateChange?.(lookup);
        }, [state]);

        // A page that waits for the end of a lookup would wait for ever once the address is gone.
        useEffect(
            () => () => {
                if (latest.current.lookup !== 'idle') latest.current.onLookupStateChange?.('idle');
            },
            [],
        );

        // Like any other field, back to the first address with the form, unless the page prevents the reset.
        const isControlled = value !== undefined;
        useEffect(() => {
            const form = rootRef.current?.closest('form');
            if (!form || isControlled) return undefined;
            const reset = (event: Event) => {
                setTimeout(() => {
                    if (!event.defaultPrevented) latest.current.startOver();
                });
            };
            form.addEventListener('reset', reset);
            return () => form.removeEventListener('reset', reset);
        }, [isControlled]);

        // Fields that have been there once stay, also when an error is gone or the text is deleted.
        const isFilledElsewhere = hasDetails(address) && query?.address !== addressKey;
        useEffect(() => {
            if (showsDetails || isFilledElsewhere) setExpanded(true);
        }, [isFilledElsewhere, showsDetails]);

        // On Geist the cursor goes to the end, and the next letters with it.
        useLayoutEffect(() => {
            if (!cursor.current) return;
            streetRef.current?.focus();
            streetRef.current?.setSelectionRange(...cursor.current);
            cursor.current = null;
        }, [isManual]);

        // On to the first field that is still to be filled in, or to the second line for a last look.
        useEffect(() => {
            if (!movesOn.current || state !== 'idle') return;
            movesOn.current = false;
            if (document.activeElement !== streetRef.current) return;
            if (!isSupported) {
                countryRef.current?.focus();
                return;
            }
            const next = fields.find((field) => field.name !== 'line1' && field.required && !address[field.name].trim());
            const all = rootRef.current?.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select') ?? [];
            Array.from(all)
                .find((field) => field.name === `${name}.${next?.name ?? 'line2'}`)
                ?.focus();
        });

        useEffect(() => {
            if (state === 'idle' && !query) listRef.current?.close();
        }, [query, state]);

        /* ---- Handlers of the street ---- */

        const handleKey = (event: KeyboardEvent<HTMLInputElement>) => {
            const { key } = event;
            const hold = () => {
                event.preventDefault();
                event.stopPropagation();
            };
            if (key === 'Escape' && state === 'resolving') {
                hold();
                finish(ENTER_THE_REST);
                setExpanded(true);
            }
            if (key !== 'Enter' || !provider) return;
            // Belongs to the characters that are being put together, in Japanese for example.
            if (event.nativeEvent.isComposing || event.keyCode === 229) {
                event.stopPropagation();
                return;
            }
            // The Combobox picks the highlighted option. On Geist it no longer does after Escape, although a
            // click has opened the list again.
            if (shownOptions.length > 0 && isListOpen.current && !isManual) return;
            hold();
            if (state === 'resolving') return;
            const written = readStreet();
            if (isSupported && written && isComplete(written, rules, only)) goOn(written);
            else void pickFirst();
        };

        /** A field has one line. An address that was copied from several gets commas instead. */
        const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
            const text = event.clipboardData.getData('text');
            if (!/[\r\n]/.test(text)) return;
            event.preventDefault();
            const field = event.currentTarget;
            const { selectionEnd, selectionStart, value: old } = field;
            const before = old.slice(0, selectionStart ?? 0) + text.trim().replace(/\s*[\r\n]+\s*/g, ', ');
            // Written here and not left to React, which would send the cursor to the end.
            field.value = before + old.slice(selectionEnd ?? old.length);
            field.setSelectionRange(before.length, before.length);
            edit('line1', field.value);
        };

        /** What the street needs, whichever kind of field it is. */
        const streetProps = {
            ref: streetRef,
            onCompositionEnd: () => {
                isComposing.current = false;
            },
            onCompositionStart: () => {
                isComposing.current = true;
            },
            onKeyDownCapture: handleKey,
            onPaste: handlePaste,
        };

        /* ---- Fields ---- */

        const autofillOf = (field: AddressField) => cn(autoComplete, AUTOFILL[field]);

        const renderSearch = (street: FieldInfo) => {
            const streetId = `${baseId}-line1`;
            const errorId = errors?.line1 ? `${streetId}-error` : undefined;
            const expandIfFilled = (text: string) => {
                if (text.trim()) setExpanded(true);
            };
            return (
                <div key={street.name}>
                    <Label id={streetId} value={street.label} />
                    <Combobox
                        ref={listRef}
                        aria-label={street.label}
                        clearable={false}
                        disableMobileDrawer
                        disabled={isDisabled}
                        errored={Boolean(errorId)}
                        filter={(all) => all}
                        id={streetId}
                        inputValue={chosen ?? address.line1}
                        noInputPrefix
                        noTextSelection
                        onChange={(optionId) => {
                            const option = options.find((it) => it.id === optionId);
                            if (!option || isPicking.current) return;
                            if (option.suggestion) void pick(option.suggestion);
                            else goOn(typed, 'suggestion');
                        }}
                        onChangeOpen={(isOpen) => {
                            isListOpen.current = isOpen;
                        }}
                        shouldContinue
                        showMenuButton={false}
                        value={null}
                    >
                        <ComboboxInput
                            {...streetProps}
                            aria-describedby={errorId}
                            autoComplete={autofillOf('line1')}
                            name={`${name}.line1`}
                            onBlur={(event) => expandIfFilled(event.currentTarget.value)}
                            onChange={({ currentTarget: field }) => {
                                edit('line1', field.value);
                                if (!isAutofilled(field)) return;
                                // The browser fills in the other fields as well, as soon as they are there. On
                                // Geist it only gets this one, and the list stays open when the focus is elsewhere.
                                expandIfFilled(field.value);
                                if (field !== document.activeElement) listRef.current?.close();
                            }}
                            onKeyDown={(event) => {
                                if (event.key === 'Tab') expandIfFilled(event.currentTarget.value);
                            }}
                            required={street.required}
                        />
                        <ComboboxList
                            autoHeight
                            className={styles.list}
                            emptyMessage={
                                isPending
                                    ? ''
                                    : state === 'ready'
                                      ? `No addresses match “${query?.text ?? address.line1}”. Press Enter to continue.`
                                      : 'Start typing to find your address.'
                            }
                            emptyMessageClassName={isPending ? styles.hidden : styles.message}
                            ListFooterComponent={
                                isPending && !shownOptions.length ? (
                                    <div className={styles.pending}>
                                        <Spinner aria-hidden="true" size="sm" />
                                        <span>{state === 'resolving' ? 'Loading address…' : 'Searching…'}</span>
                                    </div>
                                ) : provider?.attribution && shownOptions.some((option) => option.suggestion) ? (
                                    <div className={styles.attribution}>{provider.attribution}</div>
                                ) : undefined
                            }
                        >
                            {shownOptions.map((option) => (
                                <ComboboxOption
                                    key={option.key}
                                    ignoreDefaultHeight
                                    label={option.label}
                                    value={option.id}
                                >
                                    <div className={styles.suggestion}>
                                        <span className={styles.label}>{option.label}</span>
                                        {option.description ? (
                                            <span className={styles.description}>{option.description}</span>
                                        ) : null}
                                    </div>
                                </ComboboxOption>
                            ))}
                        </ComboboxList>
                    </Combobox>
                    {errorId ? (
                        <ErrorMessage id={errorId} size="small">
                            {errors?.line1}
                        </ErrorMessage>
                    ) : null}
                </div>
            );
        };

        const renderField = (field: FieldInfo) => {
            if (field.name === 'line1' && provider && !isManual) return renderSearch(field);
            const text = address[field.name];
            const fieldLabel = field.required ? field.label : `${field.label} (Optional)`;
            const shared = {
                autoComplete: autofillOf(field.name),
                disabled: isDisabled,
                error: errors?.[field.name],
                label: fieldLabel,
                name: `${name}.${field.name}`,
                required: field.required,
                value: text,
            };
            if (field.name === 'region' && regions.length > 0) {
                return (
                    <Select
                        key={field.name}
                        {...shared}
                        onChange={(event) => edit('region', event.currentTarget.value)}
                    >
                        <option value="">Select a {field.label.toLowerCase()}</option>
                        {text && !regions.some((region) => region.value === text) ? (
                            <option value={text}>{text}</option>
                        ) : null}
                        {regions.map((region) => (
                            <option key={region.value} value={region.value}>
                                {region.label}
                            </option>
                        ))}
                    </Select>
                );
            }
            return (
                <Input
                    key={field.name}
                    {...shared}
                    {...(field.name === 'line1' && streetProps)}
                    aria-label={fieldLabel}
                    id={`${baseId}-${field.name}`}
                    onChange={(event) => edit(field.name, event.currentTarget.value)}
                />
            );
        };

        return (
            <div
                {...props}
                ref={setRef}
                aria-busy={isBusy}
                aria-label={label}
                className={cn(styles.root, className)}
                role="group"
            >
                <CountryInput
                    ref={countryRef}
                    autoComplete={cn(autoComplete, 'country-name')}
                    countries={supported}
                    disabled={isDisabled}
                    error={errors?.country}
                    id={`${baseId}-country`}
                    locale={language}
                    name={`${name}.country`}
                    onChange={(code) => edit('country', code)}
                    value={country}
                />
                {rowsOf(country, rules, only)
                    .map((row) => row.filter((field) => field.name === 'line1' || showsDetails))
                    .filter((row) => row.length > 0)
                    .map((row) => (
                        <div
                            key={row.map((field) => field.name).join('-')}
                            className={cn(styles.row, row.length > 1 && styles.pair)}
                        >
                            {row.map(renderField)}
                        </div>
                    ))}
                <div
                    aria-atomic="true"
                    aria-live="polite"
                    className={failure ? styles.failure : 'oxobz-sr-only'}
                >
                    {failure ??
                        (isBusy
                            ? state === 'resolving'
                                ? 'Completing address…'
                                : 'Searching for addresses…'
                            : message)}
                </div>
            </div>
        );
    },
);
AddressInput.displayName = 'AddressInput';
