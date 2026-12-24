'use client';

import {
    createContext,
    forwardRef,
    isValidElement,
    useContext,
    useEffect,
    useId,
    useImperativeHandle,
    useMemo,
    useReducer,
    useRef,
    useState,
    type ComponentType,
    type CSSProperties,
    type HTMLAttributes,
    type InputHTMLAttributes,
    type KeyboardEvent as ReactKeyboardEvent,
    type LiHTMLAttributes,
    type MouseEvent as ReactMouseEvent,
    type ReactElement,
    type ReactNode,
    type RefObject,
} from 'react';
import * as Popover from '@radix-ui/react-popover';
import { mergeRefs, useFocusRing } from 'react-aria';
import { Check, ChevronDown, Cross, MagnifyingGlass } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { useDialogContainer } from '../../utils/dialog-context';
import { useDisabled } from '../../utils/disabled-context';
import { useIsMobile } from '../../utils/use-is-mobile';
import { useLayoutEffect } from '../../utils/use-layout-effect';
import { Drawer } from '../Drawer';
import { Spinner } from '../Spinner';
import { matchOptions, type ComboboxOptionData } from './match-options';
import styles from './Combobox.module.css';

/*
 * Port of production's Combobox, read from the live bundle of vercel.com/geist/combobox on
 * 24 Dec 2026 (module 841809).
 */

export type ComboboxSize = 'small' | 'medium' | 'large';

/** What a `ref` on a Combobox gets: its element, which can also be steered. */
export interface ComboboxHandle extends HTMLDivElement {
    /** Writes into the field without opening the list. */
    setValue: (text: string) => void;
    /** Selects a value and opens the list. A controlled `value` stays what it is. */
    setSelectedValue: (value: string | null) => void;
    /** Highlights the option in this place of the list, counted from 0. */
    setSelectedIndex: (index: number) => void;
    getSelectedIndex: () => number;
    /** Empties the field and selects nothing, without calling `onChange`. */
    clear: () => void;
    /** Goes to the field or, on a phone, to the button that opens the drawer. */
    focus: () => void;
    close: () => void;
}

/* ------------------------------------------------------------------ */
/*  Context                                                            */
/* ------------------------------------------------------------------ */

interface ComboboxState {
    isOpen: boolean;
    /** Every option, whatever is in the field: nothing has been typed since the list opened. */
    showsAll: boolean;
    isPristine: boolean;
    text: string;
    selected: string | null;
    /** Place of the option that Enter picks, or -1 while the focus is in the footer of the list. */
    active: number;
}

const OPENED = { isOpen: true, showsAll: true, active: 0 };
const CLOSED = { isOpen: false, isPristine: true };

/** What is typed stays in the field for as long as the list needs to go, in ms. */
const CLOSING_TIME = 150;

interface RegisteredOption extends ComboboxOptionData {
    pick: () => void;
}

interface ComboboxContextValue extends ComboboxState {
    settings: ComboboxProps;
    isDisabled: boolean;
    isMobile: boolean;
    listId: string;
    fieldId: string;
    patch: (part: Partial<ComboboxState>) => void;
    open: () => void;
    select: (value: string) => void;
    clear: (event: ReactMouseEvent) => void;
    /** Closes because the focus goes elsewhere. */
    leave: (to: Element | null) => void;
    options: RefObject<Map<string, RegisteredOption>>;
    /** Renders again after `options` has changed. */
    refresh: () => void;
    selectedOption: ComboboxOptionData | undefined;
    /** How well the options match by their id, the best first. Those that do not match are missing. */
    ranks: Map<string, number>;
    /** The ids of the options as they stand in the page, and the place of each. */
    inPage: string[];
    places: Map<string, number>;
    inputRef: RefObject<HTMLInputElement | null>;
    listRef: RefObject<HTMLUListElement | null>;
    footerRef: RefObject<HTMLElement | null>;
}

const ComboboxContext = createContext<ComboboxContextValue | null>(null);
ComboboxContext.displayName = 'ComboboxContext';

function useCombobox(part: string): ComboboxContextValue {
    const context = useContext(ComboboxContext);
    if (!context) throw new Error(`${part} must be used within a <Combobox>.`);
    return context;
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

const isSame = (a: string[], b: string[]) => a.length === b.length && a.every((id, index) => id === b[index]);

/** What the search and the field go by. */
const FACTS = ['id', 'value', 'label', 'disabled', 'displayValue', 'isMenu'] as const;
const isSameOptions = (a: ComboboxOptionData[], b: ComboboxOptionData[]) =>
    a.length === b.length && a.every((option, index) => FACTS.every((fact) => option[fact] === b[index][fact]));

/** The text of an option, also of `{name} ({code})`, which React takes apart. That of a component is not seen. */
function textOf(node: ReactNode): string {
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(textOf).join('');
    return isValidElement<{ children?: ReactNode }>(node) ? textOf(node.props.children) : '';
}

/** The name of the list, which is that of the field. */
const nameOf = ({ 'aria-label': label, 'aria-labelledby': labelledBy, placeholder }: ComboboxProps) => ({
    'aria-label': label ?? placeholder,
    'aria-labelledby': labelledBy,
});

/** The size of an element with its border. What has gone keeps the last one. */
function useSize(element: Element | null) {
    const [size, setSize] = useState({ width: 0, height: 0 });
    useEffect(() => {
        // Tests run without it.
        if (!element || typeof ResizeObserver === 'undefined') return undefined;
        const observer = new ResizeObserver(([entry]) => {
            const [box] = entry.borderBoxSize;
            if (box.blockSize > 0) setSize({ width: box.inlineSize, height: box.blockSize });
        });
        observer.observe(element, { box: 'border-box' });
        return () => observer.disconnect();
    }, [element]);
    return size;
}

/** Keeps the text of the field clear of the suffix of the selected option. */
function useSuffixSpace() {
    const [suffix, setSuffix] = useState<HTMLElement | null>(null);
    const { width } = useSize(suffix);
    return [setSuffix, suffix && width > 0 ? 40 + width : undefined] as const;
}

/** What the arrow keys go to in the footer of the list. */
const getFirstStop = (footer: HTMLElement | null) =>
    footer?.querySelector<HTMLElement>('input:not([type="hidden"]), select, button, textarea, a');

const isIOS = () =>
    /^iP(hone|ad)/.test(navigator.platform) || (/^Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);

/* ------------------------------------------------------------------ */
/*  Combobox                                                           */
/* ------------------------------------------------------------------ */

export interface ComboboxProps
    extends Omit<HTMLAttributes<HTMLDivElement>, 'defaultValue' | 'onChange' | 'placeholder' | 'role'> {
    /** The selected value, `null` for none. Leave it out to let the Combobox keep it. */
    value?: string | null;
    /** The value to start with, when the Combobox keeps it. */
    defaultValue?: string | null;
    /** Called with the value that was picked, and with `null` after the field was cleared. */
    onChange?: (value: string | null) => void;
    /** Called when the list opens and when it closes, and once at the start with `false`. */
    onChangeOpen?: (open: boolean) => void;
    /** The text in the field, for those who keep it themselves. Typing calls `onChange` of `ComboboxInput`. */
    inputValue?: string;
    placeholder?: string;
    /** Name of the field for screen readers, when it has no `<label>`. */
    'aria-label'?: string;
    /** Name of the value in a form. */
    name?: string;
    disabled?: boolean;
    /** Shows the field in red. */
    errored?: boolean;
    /** @default 'medium' */
    size?: ComboboxSize;
    /** Width of the field. A number is pixels. By default it fills the space it has. */
    width?: CSSProperties['width'];
    /** A cross that empties the field stands in it as long as there is text. @default true */
    clearable?: boolean;
    /** The cross was pressed. `onChange` follows, with `null`. */
    onClear?: () => void;
    /** Picks the options that match and puts them in order. By default it looks at `value` and `label`. */
    filter?: (options: ComboboxOptionData[], text: string) => ComboboxOptionData[];
    /** Keeps the list open after an option was picked. */
    shouldContinue?: boolean;
    /** The Tab key picks, too, as long as the list is open. */
    allowTab?: boolean;
    /** Icon at the start of the field, instead of that of the selected option or a magnifying glass. */
    prefixIcon?: ReactNode;
    /** Leaves the start of the field without an icon. */
    noInputPrefix?: boolean;
    /** Shows a spinner in the field on a phone. For wider screens, `ComboboxInput` has a `loading` of its own. */
    loading?: boolean;
    /** Shows the suffix of the selected option at the end of the field. */
    displaySelectedSuffix?: boolean;
    /** `false` leaves out the arrow that opens the list. @default true */
    showMenuButton?: boolean;
    /** Leaves the text of the field unselected when the list opens. */
    noTextSelection?: boolean;
    /** Leaves the field empty when no option has the selected value, instead of showing the value. */
    noRawSelectedValue?: boolean;
    /** Highlights no option while the focus is in the footer of the list, instead of the first one. */
    noNegativeIndex?: boolean;
    /** Leaves the element around the field without a position, corners and a focus ring. */
    disableFocusStylingOnContainerDiv?: boolean;
    /** Name of the button that opens the drawer on a phone. By default the name of the field and the text in it. */
    mobileTriggerLabel?: string;
    /** Shows the list below the field on a phone, too, instead of a drawer. */
    disableMobileDrawer?: boolean;
    /** Element to render the drawer into on a phone, instead of `<body>`. */
    container?: HTMLElement | null;
    children?: ReactNode;
}

/** Filters a long list down to the option one is looking for. On a phone it takes a drawer of its own. */
const ComboboxRoot = forwardRef<ComboboxHandle, ComboboxProps>((props, ref) => {
    const reactId = useId();
    const {
        'aria-describedby': describedBy,
        'aria-required': isRequired,
        children,
        className,
        container,
        defaultValue = null,
        disabled,
        disableFocusStylingOnContainerDiv = false,
        disableMobileDrawer = false,
        errored,
        filter = matchOptions,
        id = `combobox-input-${reactId}`,
        inputValue,
        loading,
        mobileTriggerLabel,
        name,
        noInputPrefix,
        noRawSelectedValue,
        noTextSelection,
        onChange,
        onChangeOpen,
        onClear,
        placeholder,
        shouldContinue = false,
        size,
        style,
        value,
        width,
        // These only concern the parts, which have all of the props in the context.
        allowTab,
        'aria-label': label,
        clearable,
        displaySelectedSuffix,
        noNegativeIndex,
        prefixIcon,
        showMenuButton,
        ...rest
    } = props;
    const isDisabled = useDisabled() || Boolean(disabled);
    const isMobile = useIsMobile() && !disableMobileDrawer;
    const listId = `combobox-list-${reactId}`;
    // On Geist a <label> that points here leads nowhere on a phone, unless there is a `mobileTriggerLabel`.
    const isTriggerNamed = isMobile && Boolean(props.id || mobileTriggerLabel);

    const rootRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const hiddenRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLUListElement>(null);
    const footerRef = useRef<HTMLElement>(null);
    const [suffixRef, suffixSpace] = useSuffixSpace();

    const [state, patch] = useReducer(
        (now: ComboboxState, part: Partial<ComboboxState>): ComboboxState => ({ ...now, ...part }),
        { isOpen: false, showsAll: true, isPristine: true, text: '', selected: defaultValue, active: 0 },
    );
    const { isOpen, showsAll, active } = state;
    const text = inputValue ?? state.text;
    const triggerText = text || placeholder;
    const selected = value === undefined ? state.selected : value;

    /* ---- Options ---- */

    const options = useRef(new Map<string, RegisteredOption>());
    const [round, refresh] = useReducer((count: number) => count + 1, 0);
    const [inPage, setInPage] = useState<string[]>([]);
    const all = [...options.current.values()];
    const choices = all.filter((option) => !option.isMenu);
    const matches = showsAll ? choices : filter(choices, text);
    const shown = showsAll || matches.length > 0 ? [...matches, ...all.filter((option) => option.isMenu)] : [];

    const places = useMemo(() => new Map(inPage.map((option, place) => [option, place])), [inPage]);

    // After every option has entered itself and the list has put them in order.
    useLayoutEffect(() => {
        // On Geist an option that only gets another text is still looked up by the old one.
        if (!isSameOptions([...options.current.values()], all)) refresh();
        const elements = listRef.current?.querySelectorAll('[data-descendant]') ?? [];
        const ids = Array.from(elements, (element) => element.id);
        if (!isSame(ids, inPage)) setInPage(ids);
    });

    // The list starts at what is selected, as in 0.8.0. From the first option, the Tab key and then Enter would
    // change a field that is filled in. The Tab key does not open a drawer, which also does not scroll to it.
    const hasStarted = useRef(false);
    useLayoutEffect(() => {
        if (!isOpen) hasStarted.current = false;
        if (!isOpen || hasStarted.current || inPage.length === 0) return;
        hasStarted.current = true;
        const place = places.get(all.find((option) => option.value === selected)?.id ?? '');
        if (!isMobile && showsAll && active === 0 && place) patch({ active: place });
    });

    // Once the list has closed, the field shows what is selected again.
    useEffect(() => {
        if (isOpen || !selected) return undefined;
        const option = [...options.current.values()].find((candidate) => candidate.value === selected);
        if (!option && noRawSelectedValue) return undefined;
        const isRaw = !option || option.displayValue;
        const write = () => patch({ text: isRaw ? selected : option.label });
        if (isRaw || !text) {
            write();
            return undefined;
        }
        const timer = setTimeout(write, CLOSING_TIME);
        return () => clearTimeout(timer);
        // What is typed is not to start this again.
    }, [selected, isOpen, round, noRawSelectedValue]);

    useEffect(() => {
        if (value === null) patch({ text: '' });
    }, [value]);

    // Like any other field, back to the first value with the form, unless the page prevents that.
    const firstValue = value === undefined ? defaultValue : value;
    useEffect(() => {
        const form = rootRef.current?.closest('form');
        const reset = (event: Event) => {
            setTimeout(() => {
                if (!event.defaultPrevented) patch({ selected: firstValue, ...(!firstValue && { text: '' }) });
            });
        };
        form?.addEventListener('reset', reset);
        return () => form?.removeEventListener('reset', reset);
    }, [firstValue]);

    /* ---- Opening and closing ---- */

    const wasOpen = useRef(false);
    useEffect(() => {
        onChangeOpen?.(isOpen);
        if (wasOpen.current && !isOpen && isMobile) triggerRef.current?.focus();
        wasOpen.current = isOpen;
        // Not for a new `onChangeOpen`, which an inline function is each time.
    }, [isOpen]);

    // The focus goes without a word then, and nothing would close the list any more.
    useEffect(() => {
        if (isDisabled && isOpen) patch(CLOSED);
    }, [isDisabled, isOpen]);

    const latest = useRef({ active, isMobile });
    useLayoutEffect(() => {
        latest.current = { active, isMobile };
    });
    useImperativeHandle(
        ref,
        () =>
            Object.assign(rootRef.current!, {
                setValue: (next: string) => patch({ text: next }),
                setSelectedValue: (next: string | null) => patch({ selected: next, isOpen: true }),
                setSelectedIndex: (index: number) => patch({ active: index }),
                getSelectedIndex: () => latest.current.active,
                clear: () => patch({ text: '', selected: null }),
                focus: () => (latest.current.isMobile ? triggerRef : inputRef).current?.focus(),
                close: () => patch(CLOSED),
            }),
        [],
    );

    const open = () => {
        if (isOpen) return;
        setTimeout(() => {
            // Chrome also gives it the focus. That is wanted in a drawer, but may have moved on by now anywhere else.
            const input = inputRef.current;
            if (!noTextSelection && (isMobile || input?.matches(':focus'))) input?.select();
        }, 10);
        patch(OPENED);
    };

    const change = (next: string | null) => {
        // Already in place for an `onChange` that sends the form.
        if (hiddenRef.current) hiddenRef.current.value = next ?? '';
        onChange?.(next);
    };

    // Deliberately a new one each time: every option then renders, too, and enters itself in its turn.
    const context: ComboboxContextValue = {
        ...state,
        text,
        selected,
        settings: props,
        isDisabled,
        isMobile,
        listId,
        fieldId: isTriggerNamed ? `${id}-search` : id,
        patch,
        open,
        select: (next) => {
            change(next);
            patch({ selected: next, isOpen: shouldContinue });
        },
        clear: (event) => {
            event.preventDefault();
            onClear?.();
            change(null);
            // On Geist the focus is lost with the cross on a phone, where the field is in the drawer.
            (isMobile && !isOpen ? triggerRef : inputRef).current?.focus();
            if (!isMobile) patch(CLOSED);
            const empty = () => patch({ text: '', selected: null });
            if (isOpen) setTimeout(empty, CLOSING_TIME);
            else empty();
        },
        leave: (to) => {
            // A modal Sheet calls the focus back when something goes from the page before it has arrived. On Geist
            // the Tab key never gets to what comes after a Combobox there.
            const dialog = rootRef.current?.closest('[role$="dialog"]');
            if (dialog?.contains(to)) setTimeout(() => patch(CLOSED), 0);
            else patch(CLOSED);
        },
        options,
        refresh,
        selectedOption: all.find((option) => option.value === selected),
        ranks: new Map(shown.map((option, rank) => [option.id, rank])),
        inPage,
        places,
        inputRef,
        listRef,
        footerRef,
    };

    return (
        <ComboboxContext.Provider value={context}>
            <div
                {...rest}
                ref={rootRef}
                aria-controls={listId}
                aria-disabled={isDisabled || undefined}
                aria-expanded={isOpen}
                aria-haspopup="listbox"
                aria-owns={listId}
                aria-required={isRequired}
                className={cn(!disableFocusStylingOnContainerDiv && styles.container, className)}
                role="combobox"
                style={{ width, ...style }}
                tabIndex={isDisabled ? undefined : -1}
            >
                {name ? (
                    <input
                        ref={hiddenRef}
                        disabled={isDisabled}
                        name={name}
                        readOnly
                        type="hidden"
                        value={selected ?? ''}
                    />
                ) : null}
                {isMobile ? (
                    <>
                        <div className={cn(styles.field, size && styles[size])}>
                            {noInputPrefix ? null : <FieldPrefix loading={loading} />}
                            <button
                                ref={triggerRef}
                                aria-describedby={describedBy}
                                aria-expanded={isOpen}
                                aria-haspopup="dialog"
                                aria-invalid={errored}
                                /* On Geist a value or "Search..." is all there is to hear. */
                                aria-label={
                                    mobileTriggerLabel ||
                                    (label && !triggerText?.includes(label)
                                        ? [label, triggerText].filter(Boolean).join(': ')
                                        : undefined)
                                }
                                className={cn(
                                    styles.input,
                                    styles.trigger,
                                    noInputPrefix && styles.withoutPrefix,
                                    errored && styles.errored,
                                    !text && placeholder && styles.isEmpty,
                                )}
                                data-field-name={name}
                                disabled={isDisabled}
                                id={isTriggerNamed ? id : undefined}
                                onClick={open}
                                onMouseDown={(event) => event.preventDefault()}
                                style={{ paddingRight: suffixSpace }}
                                type="button"
                            >
                                {triggerText}
                            </button>
                            <FieldButtons suffixRef={suffixRef} />
                        </div>
                        <Drawer
                            {...nameOf(props)}
                            container={container}
                            onDismiss={() => patch(CLOSED)}
                            show={isOpen}
                        >
                            {children}
                        </Drawer>
                        {isOpen ? null : <div hidden>{children}</div>}
                    </>
                ) : (
                    children
                )}
            </div>
        </ComboboxContext.Provider>
    );
});
ComboboxRoot.displayName = 'Combobox';

/* ------------------------------------------------------------------ */
/*  Field                                                              */
/* ------------------------------------------------------------------ */

function FieldPrefix({ loading }: { loading?: boolean }) {
    const { settings, selectedOption } = useCombobox('ComboboxInput');
    return (
        <div aria-hidden="true" className={styles.prefix}>
            {loading ? (
                <Spinner size="md" />
            ) : (
                settings.prefixIcon || selectedOption?.prefix || <MagnifyingGlass className={styles.icon} />
            )}
        </div>
    );
}

function FieldButtons({ suffixRef }: { suffixRef: (element: HTMLElement | null) => void }) {
    const context = useCombobox('ComboboxInput');
    const { settings, isDisabled, isMobile, isOpen, text, selectedOption, patch, clear, inputRef } = context;
    const { clearable = true, displaySelectedSuffix, errored, showMenuButton = true } = settings;
    const toggle = () => {
        patch(isOpen ? CLOSED : OPENED);
        if (!isOpen) inputRef.current?.focus();
    };
    return (
        <>
            {displaySelectedSuffix && selectedOption?.suffix ? (
                <div ref={suffixRef} className={cn(styles.selectedSuffix, errored && styles.errored)}>
                    {selectedOption.suffix}
                </div>
            ) : null}
            {clearable ? (
                <button
                    aria-label="Clear selected value"
                    className={cn(styles.button, styles.clear, errored && styles.errored)}
                    data-open={isOpen}
                    disabled={isDisabled}
                    onClick={clear}
                    style={{ display: text ? undefined : 'none' }}
                    tabIndex={0}
                    type="button"
                >
                    <Cross className={styles.icon} />
                </button>
            ) : null}
            {showMenuButton && !(clearable && text) ? (
                <button
                    aria-label={isOpen ? 'Close menu' : 'Open menu'}
                    className={cn(styles.button, styles.toggle)}
                    data-open={isOpen}
                    disabled={isDisabled}
                    /* The drawer comes up under the mouse, and on Geist a slow press picks what it is released on. */
                    onClick={isMobile ? toggle : undefined}
                    onMouseDown={(event) => {
                        event.preventDefault();
                        if (!isMobile) toggle();
                    }}
                    tabIndex={-1}
                    type="button"
                >
                    <ChevronDown className={styles.icon} />
                </button>
            ) : null}
        </>
    );
}

export interface ComboboxInputProps
    extends Omit<
        InputHTMLAttributes<HTMLInputElement>,
        'aria-label' | 'defaultValue' | 'disabled' | 'placeholder' | 'size' | 'type' | 'value'
    > {
    /** Shows a spinner at the start of the field, for options that are on their way. */
    loading?: boolean;
    /**
     * The browser holds the form as long as the field is empty. Not on a phone, where the field is in a drawer:
     * there that is up to `onInvalid` or the page.
     */
    required?: boolean;
    /** Takes the spaces around the text away while it is typed. */
    trimValue?: boolean;
}

/** The field. Placeholder, size and name come from the `Combobox`. */
export const ComboboxInput = forwardRef<HTMLInputElement, ComboboxInputProps>(
    (
        {
            autoComplete = 'off',
            className,
            id,
            loading,
            onBlur,
            onChange,
            onFocus,
            onKeyDown,
            onMouseDown,
            onTouchEnd,
            required,
            style,
            trimValue = false,
            ...props
        },
        ref,
    ) => {
        const context = useCombobox('ComboboxInput');
        const { settings, isDisabled, isMobile, isOpen, active, text, listId, fieldId, inPage, options } = context;
        const { patch, open, leave, inputRef, footerRef } = context;
        const { errored, noInputPrefix, size } = settings;
        const setRef = useMemo(() => mergeRefs(ref, inputRef), [ref, inputRef]);
        const [suffixRef, suffixSpace] = useSuffixSpace();
        const { focusProps, isFocusVisible } = useFocusRing({ isTextInput: true });

        const optionAt = (place: number) => options.current.get(inPage[place]);

        const step = (by: 1 | -1) => {
            const count = inPage.length;
            for (let tries = 1; tries <= count; tries++) {
                const next = (((active + by * tries) % count) + count) % count;
                if (!optionAt(next)?.disabled) {
                    patch({ active: next });
                    return;
                }
            }
        };

        const handleKey = (event: ReactKeyboardEvent<HTMLInputElement>) => {
            const { key } = event;
            // Belongs to the characters that are being put together, in Japanese for example.
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            if (!isOpen) {
                if (key === 'ArrowDown' || key === 'ArrowUp') {
                    event.preventDefault();
                    patch(OPENED);
                    if (!settings.noTextSelection) event.currentTarget.select();
                }
                // Every other key does what it does in a text field. On Geist Enter does not send the form, and Home
                // does not move the cursor. Held down, Enter is still the one that has picked.
                if (key === 'Enter' && event.repeat) event.preventDefault();
                return;
            }
            if (key === 'Escape') {
                event.preventDefault();
                // Only the list closes, and not the Drawer or the Modal it is in.
                event.stopPropagation();
                patch(CLOSED);
            } else if (key === 'Home' || key === 'End') {
                if (inPage.length === 0) return;
                event.preventDefault();
                patch({ active: key === 'Home' ? 0 : inPage.length - 1 });
            } else if (key === 'ArrowDown' || key === 'ArrowUp') {
                event.preventDefault();
                const footer = getFirstStop(footerRef.current);
                if (footer && (key === 'ArrowDown' ? active >= inPage.length - 1 : active <= 0)) {
                    footer.focus();
                    patch({ active: -1 });
                } else {
                    step(key === 'ArrowDown' ? 1 : -1);
                }
            } else if (key === 'Enter' || (key === 'Tab' && settings.allowTab)) {
                event.preventDefault();
                const option = optionAt(active);
                if (option) option.pick();
                else patch(CLOSED);
            }
        };

        return (
            <div className={cn(styles.field, size && styles[size])}>
                {noInputPrefix ? null : <FieldPrefix loading={loading} />}
                <input
                    /* On Geist the placeholder is the name, and nobody hears the <label> that the page puts to it. */
                    aria-label={settings['aria-label']}
                    aria-labelledby={settings['aria-labelledby']}
                    {...props}
                    ref={setRef}
                    aria-activedescendant={isOpen ? inPage[active] : undefined}
                    aria-autocomplete="list"
                    aria-controls={listId}
                    aria-describedby={props['aria-describedby'] ?? settings['aria-describedby']}
                    aria-invalid={errored}
                    aria-required={settings['aria-required']}
                    autoComplete={autoComplete}
                    className={cn(
                        styles.input,
                        noInputPrefix && styles.withoutPrefix,
                        errored && styles.errored,
                        isFocusVisible && styles.isFocusVisible,
                        isMobile && styles.inDrawer,
                        className,
                    )}
                    disabled={isDisabled}
                    id={id || fieldId}
                    onBlur={(event) => {
                        onBlur?.(event);
                        focusProps.onBlur?.(event);
                        if (!isMobile && !event.relatedTarget?.closest('[data-list-footer]')) leave(event.relatedTarget);
                    }}
                    onChange={(event) => {
                        const { value } = event.target;
                        patch({
                            text: trimValue ? value.trim() : value,
                            isOpen: true,
                            showsAll: false,
                            isPristine: false,
                            active: 0,
                        });
                        onChange?.(event);
                    }}
                    onFocus={(event) => {
                        onFocus?.(event);
                        const { dataset } = event.currentTarget;
                        // The focus comes from a Modal that has just opened. Nobody has asked for the list yet.
                        if (dataset.dialog) {
                            delete dataset.dialog;
                            return;
                        }
                        if (isMobile) event.currentTarget.select();
                        else open();
                        focusProps.onFocus?.(event);
                    }}
                    onKeyDown={(event) => {
                        // The Escape key comes in prevented: the open panel, a layer of Radix, does that.
                        const wasPrevented = event.defaultPrevented;
                        onKeyDown?.(event);
                        if (wasPrevented || !event.defaultPrevented) handleKey(event);
                    }}
                    onMouseDown={(event) => {
                        onMouseDown?.(event);
                        open();
                    }}
                    onTouchEnd={(event) => {
                        onTouchEnd?.(event);
                        if (!isIOS()) return;
                        // Out of sight while it takes the focus, or iOS scrolls the page to it.
                        const input = event.currentTarget;
                        event.preventDefault();
                        input.style.transform = 'translateY(-10000px)';
                        input.focus();
                        // It has the focus already after a pick, and on Geist a tap then does nothing.
                        open();
                        setTimeout(() => {
                            input.style.transform = '';
                        }, 50);
                    }}
                    placeholder={settings.placeholder}
                    /* Closed, it is out of sight on a phone: the browser holds the form then and does not say why. */
                    required={required && (!isMobile || isOpen || Boolean(props.onInvalid))}
                    role="searchbox"
                    spellCheck={false}
                    style={{ paddingRight: suffixSpace, ...style }}
                    type="text"
                    value={text}
                />
                <FieldButtons suffixRef={suffixRef} />
            </div>
        );
    },
);
ComboboxInput.displayName = 'ComboboxInput';

/* ------------------------------------------------------------------ */
/*  List                                                               */
/* ------------------------------------------------------------------ */

export interface ComboboxListProps
    extends Omit<HTMLAttributes<HTMLUListElement>, 'id' | 'role'>,
        Pick<
            Popover.PopoverContentProps,
            'align' | 'alignOffset' | 'avoidCollisions' | 'collisionPadding' | 'hideWhenDetached' | 'side'
        > {
    /** Class for the panel below the field. A phone has none. */
    className?: string;
    /** Width of the panel, instead of that of the field. A number is pixels. */
    width?: CSSProperties['width'];
    /** Lets the panel grow with its options, up to this many pixels. */
    maxWidth?: number;
    /** How many options are in sight before the list scrolls. @default 5 */
    maxVisibleOptions?: number;
    /** Gives the panel the height of its content instead of counting its rows, for a footer or rows that differ. */
    autoHeight?: boolean;
    /** Shown when no option matches. @default 'No results' */
    emptyMessage?: ReactNode;
    emptyMessageClassName?: string;
    /** Shows no panel at all when no option matches. */
    hideOnEmpty?: boolean;
    /** Leaves the options out of the page while the list is closed. The field then only knows their values. */
    hideOptions?: boolean;
    /** Shown below the options, for example a button that adds one. The arrow keys lead there. */
    ListFooterComponent?: ReactElement | ComponentType;
    /** Element to render the panel into, instead of `<body>`. */
    container?: HTMLElement | null;
    children?: ReactNode;
}

/** The options: in a panel below the field or, on a phone, in the drawer. */
export const ComboboxList = forwardRef<HTMLUListElement, ComboboxListProps>(
    (
        {
            align,
            alignOffset,
            autoHeight = false,
            avoidCollisions = true,
            children,
            className,
            collisionPadding,
            container,
            emptyMessage = 'No results',
            emptyMessageClassName,
            hideOnEmpty = false,
            hideOptions = false,
            hideWhenDetached = false,
            ListFooterComponent,
            maxVisibleOptions = 5,
            maxWidth,
            side,
            width,
            ...props
        },
        ref,
    ) => {
        const context = useCombobox('ComboboxList');
        const { settings, isOpen, isPristine, isMobile, listId, inPage, patch, leave } = context;
        const { inputRef, listRef, footerRef } = context;
        const sheet = useDialogContainer(isOpen);
        const setRef = useMemo(() => mergeRefs(ref, listRef), [ref, listRef]);
        const count = inPage.length;

        // The best match comes first, and with it the group that it is in.
        const [firstRow, setFirstRow] = useState<Element | null>(null);
        useLayoutEffect(() => {
            const list = listRef.current;
            const rows = Array.from(list?.querySelectorAll('[data-descendant]') ?? []);
            const rank = (row: Element) => Number(row.getAttribute('data-order'));
            if (rows.some((row, place) => place > 0 && rank(rows[place - 1]) > rank(row))) {
                const moved = new Set<Element | null>();
                for (const row of rows.sort((a, b) => rank(a) - rank(b))) {
                    row.parentElement?.append(row);
                    const group = row.closest('[data-oxobz-combobox-list] > *');
                    if (group && group !== row && !moved.has(group)) list?.append(group);
                    moved.add(group);
                }
            }
            const first = list?.querySelector('[data-descendant]') ?? null;
            if (first !== firstRow) setFirstRow(first);
        });
        const rowHeight = useSize(firstRow).height || 36;

        // In a drawer the list reaches down to the end of the screen, however short it is.
        useEffect(() => {
            if (!isMobile || !isOpen) return;
            const height = Math.max(document.documentElement.clientHeight, window.innerHeight);
            listRef.current?.style.setProperty('min-height', `${height}px`);
        }, [isMobile, isOpen, listRef]);

        // On Geist it is missing when the list opens with a text that nothing matches.
        const empty =
            count === 0 ? (
                <p
                    className={cn('text-copy-14', styles.empty, emptyMessageClassName)}
                    style={{ lineHeight: 'initial' }}
                >
                    {emptyMessage}
                </p>
            ) : null;

        const goBack = (place: number) => {
            inputRef.current?.focus();
            patch({ active: place });
        };
        const footer = ListFooterComponent ? (
            <footer
                ref={footerRef}
                data-list-footer
                onBlur={({ currentTarget, relatedTarget }) => {
                    // As from the field. On Geist the list stays open for good when the focus moves on from here.
                    const isLeaving = relatedTarget !== inputRef.current && !currentTarget.contains(relatedTarget);
                    if (!isMobile && isLeaving) leave(relatedTarget);
                }}
                onClick={({ currentTarget, target }) => {
                    const button = getFirstStop(currentTarget);
                    if (button?.tagName !== 'BUTTON' || !button.contains(target as Node)) return;
                    setTimeout(() => goBack(count - 1), 0);
                }}
                onKeyDown={(event) => {
                    const { key } = event;
                    if (event.target !== getFirstStop(event.currentTarget)) return;
                    if (!/^(Escape|Home|End|ArrowDown|ArrowUp|Tab)$/.test(key)) return;
                    event.preventDefault();
                    if (key === 'Tab') inputRef.current?.focus();
                    else goBack(key === 'End' || key === 'ArrowUp' ? count - 1 : 0);
                    if (key !== 'Escape') return;
                    event.stopPropagation();
                    patch(CLOSED);
                }}
            >
                {isValidElement(ListFooterComponent) ? ListFooterComponent : <ListFooterComponent />}
            </footer>
        ) : null;

        if (isMobile) {
            return (
                <>
                    <ul
                        {...(isOpen && nameOf(settings))}
                        {...props}
                        ref={setRef}
                        className={styles.drawerList}
                        data-oxobz-combobox-list=""
                        hidden={!isOpen}
                        id={listId}
                        role="listbox"
                    >
                        {empty}
                        {children}
                    </ul>
                    {footer}
                </>
            );
        }

        // With 6px of padding at both ends, and half a row more to show that the list goes on.
        const height = Math.max(count, 1) * rowHeight + 12;
        const maxHeight = (maxVisibleOptions + 0.5) * rowHeight + 12;

        return (
            <>
                <Popover.Root open={isOpen}>
                    {inputRef.current ? (
                        <Popover.Anchor virtualRef={inputRef as RefObject<HTMLInputElement>} />
                    ) : null}
                    {/* On Geist the list lies outside a modal Sheet, too, and the wheel of the mouse does not scroll it. */}
                    <Popover.Portal container={container ?? sheet}>
                        <Popover.Content
                            {...nameOf(settings)}
                            align={align}
                            alignOffset={alignOffset}
                            avoidCollisions={avoidCollisions}
                            className={cn(styles.list, className)}
                            collisionPadding={collisionPadding}
                            data-pristine={isPristine}
                            hideWhenDetached={hideWhenDetached}
                            onCloseAutoFocus={(event) => event.preventDefault()}
                            /* Leaves the focus in the field. */
                            onMouseDown={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                            }}
                            onOpenAutoFocus={(event) => event.preventDefault()}
                            side={side}
                            sideOffset={8}
                            style={{
                                display: hideOnEmpty && empty ? 'none' : undefined,
                                overflowY: autoHeight || height > maxHeight ? 'auto' : 'hidden',
                                ...(maxWidth && !width
                                    ? {
                                          maxWidth,
                                          minWidth: `min(${maxWidth}px, var(--radix-popover-trigger-width, 0px))`,
                                      }
                                    : { width: width || 'var(--radix-popover-trigger-width)' }),
                                height: autoHeight ? 'auto' : height,
                                maxHeight,
                            }}
                            tabIndex={-1}
                        >
                            <ul
                                /* Made anew each time, with the options in the order they are written in. */
                                key={String(isOpen)}
                                {...nameOf(settings)}
                                {...props}
                                ref={setRef}
                                data-oxobz-combobox-list=""
                                id={listId}
                                role="listbox"
                            >
                                {empty}
                                {children}
                            </ul>
                            {footer}
                        </Popover.Content>
                    </Popover.Portal>
                </Popover.Root>
                {/* Closed, the options are there for their names only. */}
                {isOpen || hideOptions ? null : (
                    <ul aria-hidden="true" id={listId} style={{ display: 'none' }}>
                        {children}
                    </ul>
                )}
                {isOpen ? (
                    <div aria-live="polite" className="oxobz-sr-only" role="status">
                        {count > 0 ? `${count} result${count > 1 ? 's' : ''} available` : null}
                        {count === 0 ? (typeof emptyMessage === 'string' ? emptyMessage : 'No results') : null}
                    </div>
                ) : null}
            </>
        );
    },
);
ComboboxList.displayName = 'ComboboxList';

/* ------------------------------------------------------------------ */
/*  Option                                                             */
/* ------------------------------------------------------------------ */

export interface ComboboxOptionProps extends Omit<LiHTMLAttributes<HTMLLIElement>, 'id' | 'prefix' | 'role' | 'value'> {
    /** What `onChange` of the `Combobox` gets. */
    value: string;
    /** The name of the option in the field and for the search. By default the text that is written in it. */
    label?: string;
    /** Greys the option out and lets nobody pick it. */
    disabled?: boolean;
    /** Icon before the text. The field shows it, too, once the option is selected. */
    prefix?: ReactNode;
    /** Icon at the end of the row, in the place of the check mark of the selected option. */
    suffix?: ReactNode;
    /** Cuts off a long text in `prefix`. */
    truncatePrefix?: boolean;
    /** Cuts off a long text in `suffix`. */
    truncateSuffix?: boolean;
    /** Shows the value in the field and not the name. */
    displayValue?: boolean;
    /** Lets the row be as high as its content, for more than one line. */
    ignoreDefaultHeight?: boolean;
    /** Keeps the option at the end, however well it matches. */
    displayLast?: boolean;
    /** An action and not a result: it stays below the options that match, and goes when there are none. */
    isMenu?: boolean;
    /** Runs instead of selecting the option. The list stays open. */
    onCustomSelect?: () => void;
    children?: ReactNode;
}

/** One option. Text that is a plain string is cut off when it is too long. */
export const ComboboxOption = forwardRef<HTMLLIElement, ComboboxOptionProps>(
    (
        {
            children,
            className,
            disabled,
            displayLast = false,
            displayValue,
            ignoreDefaultHeight = false,
            isMenu,
            label,
            onClick,
            onCustomSelect,
            onMouseMove,
            onMouseUp,
            onPointerOver,
            prefix,
            suffix,
            truncatePrefix = false,
            truncateSuffix = false,
            value,
            ...props
        },
        ref,
    ) => {
        const context = useCombobox('ComboboxOption');
        const { settings, active, isMobile, isOpen, selected, ranks, places, options, inputRef } = context;
        const { patch, refresh, select } = context;
        const id = useId();
        const rowRef = useRef<HTMLLIElement>(null);
        const setRef = useMemo(() => mergeRefs(ref, rowRef), [ref]);

        const pick = () => {
            // On Geist the Enter key picks a disabled option.
            if (disabled) return;
            if (onCustomSelect) onCustomSelect();
            else select(value);
        };

        // Each time and at the end, so that they are in the order of the page. On Geist an option that
        // comes later, such as a result from a server, stands behind all others.
        useLayoutEffect(() => {
            const name = label || textOf(children).trim() || value;
            options.current.delete(id);
            options.current.set(id, { id, value, label: name, disabled, displayValue, isMenu, prefix, suffix, pick });
        });
        useLayoutEffect(() => {
            const all = options.current;
            refresh();
            return () => {
                all.delete(id);
                refresh();
            };
        }, [options, id]);

        const place = places.get(id) ?? -1;
        // The first one stands in while the focus is in the footer.
        const isActive =
            place >= 0 && (place === active || (place === 0 && active === -1 && !settings.noNegativeIndex));
        const isSelected = isOpen && selected === value;
        const isInSight = isActive && isOpen && !isMobile;
        useEffect(() => {
            if (isInSight) rowRef.current?.scrollIntoView({ block: 'nearest' });
        }, [isInSight]);

        // Nothing is left out before the options have been compared.
        const rank = ranks.get(id);
        if (rank === undefined && options.current.has(id)) return null;

        return (
            <li
                {...props}
                ref={setRef}
                aria-disabled={disabled || undefined}
                aria-selected={isActive}
                className={cn(
                    styles.option,
                    settings.size === 'large' && styles.large,
                    ignoreDefaultHeight && styles.anyHeight,
                    disabled && styles.isDisabled,
                    className,
                )}
                data-descendant={id}
                data-highlighted={isSelected}
                data-order={displayLast ? 999999 : rank}
                data-value={value}
                id={id}
                onMouseMove={(event) => {
                    onMouseMove?.(event);
                    if (place !== active) patch({ active: place });
                }}
                onMouseUp={(event) => {
                    onMouseUp?.(event);
                    // On Geist the right button picks as well.
                    if (event.button === 0) {
                        // The option is gone before the browser would send its own.
                        onClick?.(event);
                        if (!event.defaultPrevented) pick();
                    }
                    event.preventDefault();
                }}
                onPointerOver={(event) => {
                    onPointerOver?.(event);
                    // Under a finger the keyboard goes, which covers half of the options. On Geist the mouse in a
                    // narrow window also takes the focus from the field, and nothing can be typed any more.
                    if (!isMobile || event.pointerType === 'mouse') return;
                    requestAnimationFrame(() => inputRef.current?.blur());
                }}
                role="option"
            >
                {prefix ? (
                    <span
                        className={cn(styles.prefixOfOption, truncatePrefix && styles.truncate)}
                        data-oxobz-combobox-option-prefix
                    >
                        {prefix}
                    </span>
                ) : null}
                {typeof children === 'string' ? (
                    <span className={styles.truncate} title={children}>
                        {children}
                    </span>
                ) : (
                    children
                )}
                {suffix ? (
                    <span
                        className={cn(styles.suffixOfOption, truncateSuffix && styles.truncate)}
                        data-oxobz-combobox-option-suffix
                    >
                        {suffix}
                    </span>
                ) : null}
                {!suffix && isSelected ? <Check className={styles.icon} style={{ marginLeft: 'auto' }} /> : null}
            </li>
        );
    },
);
ComboboxOption.displayName = 'ComboboxOption';

export const Combobox = Object.assign(ComboboxRoot, {
    Input: ComboboxInput,
    List: ComboboxList,
    Option: ComboboxOption,
});
