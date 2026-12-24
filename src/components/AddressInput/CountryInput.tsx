'use client';

import { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import { useObjectRef } from 'react-aria';
import { useHydrating } from '../../utils/use-hydrating';
import { Combobox, ComboboxInput, ComboboxList, ComboboxOption, type ComboboxHandle } from '../Combobox';
import { Error as ErrorMessage } from '../Error';
import { Label } from '../Label';
import styles from './AddressInput.module.css';

interface CountryInputProps {
    id: string;
    name: string;
    /** Two-letter code. */
    value: string;
    countries: string[];
    locale: string;
    disabled: boolean;
    error?: string;
    autoComplete: string;
    onChange: (country: string) => void;
}

/** Whether the browser has filled the field in. An old browser throws at the selector. */
export function isAutofilled(field: HTMLInputElement): boolean {
    try {
        return field.matches(':autofill');
    } catch {
        return false;
    }
}

/** The country, picked from a list that can be searched by name and by code. */
export const CountryInput = forwardRef<ComboboxHandle, CountryInputProps>(
    ({ autoComplete, countries, disabled, error, id, locale, name, onChange, value }, ref) => {
        const isHydrating = useHydrating();
        const comboboxRef = useObjectRef(ref);
        const inputRef = useRef<HTMLInputElement>(null);
        const [text, setText] = useState<string | null>(null);
        const [isMissing, setMissing] = useState(false);

        // Another machine may know other names, so the page starts out with the codes.
        const choices = useMemo(() => {
            const names = new Intl.DisplayNames([locale], { type: 'region' });
            return countries
                .map((code) => ({ code, label: (!isHydrating && names.of(code)) || code }))
                .sort((a, b) => a.label.localeCompare(b.label, locale));
        }, [countries, isHydrating, locale]);
        const selected = choices.find(({ code }) => code === value);
        const message = error || (isMissing && !selected ? 'Select a country.' : undefined);

        useEffect(() => {
            inputRef.current?.setCustomValidity(selected ? '' : 'Select a country.');
        }, [selected, text]);

        const options = useMemo(
            () =>
                choices.map(({ code, label }) => (
                    <ComboboxOption key={code} className={styles.country} value={code}>
                        {label}
                    </ComboboxOption>
                )),
            [choices],
        );

        const pick = (code: string | null) => {
            if (!code || !countries.includes(code)) return;
            setText(null);
            setMissing(false);
            if (code !== value) onChange(code);
        };

        /**
         * The browser fills in a name or a code, without anybody picking from the list. The name is in the
         * language of the browser: on Geist it then stands in a page of another language, and no country is
         * sent. The list also stays open there, over the fields below, as the focus may never have been here.
         */
        const takeAutofill = (input: HTMLInputElement) => {
            if (!isAutofilled(input)) return;
            const names = [locale, 'en', ...navigator.languages].map(
                (language) => new Intl.DisplayNames([language], { type: 'region' }),
            );
            const written = input.value.trim().toLocaleLowerCase(locale);
            const filled = countries.find((code) =>
                [code, ...names.map((it) => it.of(code))].some((it) => it?.toLocaleLowerCase(locale) === written),
            );
            setText(null);
            comboboxRef.current?.close();
            if (filled) pick(filled);
        };

        return (
            <div>
                <Label id={id} value="Country" />
                <Combobox
                    ref={comboboxRef}
                    aria-describedby={message ? `${id}-error` : undefined}
                    aria-label="Country"
                    aria-required
                    clearable={false}
                    disabled={disabled}
                    errored={Boolean(message)}
                    id={id}
                    inputValue={text ?? selected?.label ?? ''}
                    mobileTriggerLabel={`Country: ${selected?.label ?? 'Select a country'}`}
                    name={name}
                    onChange={pick}
                    onChangeOpen={(isOpen) => {
                        if (!isOpen) setText(null);
                    }}
                    placeholder="Search countries"
                    value={selected?.code ?? null}
                >
                    <ComboboxInput
                        ref={inputRef}
                        autoComplete={autoComplete}
                        data-address-field="country"
                        onBlur={(event) => takeAutofill(event.currentTarget)}
                        onChange={(event) => {
                            setText(event.currentTarget.value);
                            takeAutofill(event.currentTarget);
                        }}
                        onInvalid={(event) => {
                            event.preventDefault();
                            setMissing(true);
                            // After the browser, which now goes to the next field that is not right.
                            setTimeout(() => comboboxRef.current?.focus());
                        }}
                        required
                    />
                    <ComboboxList emptyMessage="No countries found. Try another name or country code.">
                        {options}
                    </ComboboxList>
                </Combobox>
                {message ? <ErrorMessage className={styles.countryError} error={message} id={`${id}-error`} /> : null}
            </div>
        );
    },
);
CountryInput.displayName = 'CountryInput';
