'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { cn } from '../../utils/cn';
import { useDisabled } from '../../utils/disabled-context';
import { Input, type InputProps } from '../Input';
import { Kbd } from '../Kbd';
import styles from './ClearableInput.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface ClearableInputProps extends Omit<InputProps, 'suffixStyling'> {
    /**
     * Shows a "⌘ K" hint instead of the clear button, which turns into "Esc"
     * while there is text. Only a hint: opening the Command Menu with that
     * shortcut is up to the page.
     */
    cmdk?: boolean;

    /** Called after the value is cleared, via the clear button or Escape. */
    onClear?: () => void;

    /** Scrolls the field into view when it is focused after clearing (default: true). */
    scrollOnClear?: boolean;

    /** Shows the clear button while there is text (default: true). */
    showClearButton?: boolean;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * Input with a clear button, which resets the value on click and on Escape.
 * There is no suffix at all while the field is empty, unless `cmdk` is set.
 */
const ClearableInput = forwardRef<HTMLInputElement, ClearableInputProps>(
    (
        {
            'aria-label': ariaLabel,
            cmdk = false,
            defaultValue,
            disabled,
            innerWrapperClassName,
            label,
            onChange,
            onClear,
            onKeyDown,
            scrollOnClear = true,
            showClearButton = true,
            suffix,
            title,
            value,
            width,
            ...rest
        },
        ref,
    ) => {
        const inputRef = useRef<HTMLInputElement>(null);
        useImperativeHandle(ref, () => inputRef.current!, []);
        const isDisabled = useDisabled() || disabled;

        const [filled, setFilled] = useState(String(defaultValue ?? '') !== '');
        const hasValue = value === undefined ? filled : String(value) !== '';
        // The browser may have put the previous text back before React took over.
        useEffect(() => setFilled(Boolean(inputRef.current?.value)), []);

        /*
         * The label and the error message are as wide as the field. Production
         * measures the field itself and so keeps it from growing back after the
         * window was made smaller. Here its surroundings are watched instead,
         * and the field is measured without its previous width.
         */
        const [measured, setMeasured] = useState<number>();
        useEffect(() => {
            const field = inputRef.current?.parentElement;
            const parent = (field?.closest('label') ?? field)?.parentElement;
            if (!field || !parent || width !== undefined || typeof ResizeObserver === 'undefined') {
                return;
            }
            const observer = new ResizeObserver(() => {
                flushSync(() => setMeasured(undefined));
                setMeasured(field.getBoundingClientRect().width || undefined);
            });
            observer.observe(parent);
            return () => observer.disconnect();
        }, [width]);

        const clear = () => {
            const input = inputRef.current;
            if (!input || input.disabled) return;
            if (input.value) {
                // Through the native setter and a real event, so that `onChange`
                // hears of it whether the field is controlled or not.
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
                    input,
                    '',
                );
                input.dispatchEvent(new Event('input', { bubbles: true }));
                onClear?.();
            }
            input.focus({ preventScroll: !scrollOnClear });
        };

        const hint = cmdk ? (
            <div
                aria-label={
                    hasValue ? 'Press Esc to clear' : 'Press Cmd + K to open the Command Menu'
                }
                className={styles.cmdkHint}
                data-animate={hasValue}
            >
                <Kbd aria-hidden="true" className={styles.kbdSwap} small>
                    <span className={styles.escSpan} data-key="esc">
                        Esc
                    </span>
                    <span className={styles.cmdSpan} data-key="cmd">
                        ⌘
                    </span>
                </Kbd>
                <Kbd aria-hidden="true" className={styles.cmdkKbdK} small>
                    K
                </Kbd>
            </div>
        ) : (
            showClearButton &&
            hasValue && (
                <button
                    className={styles.clearButton}
                    onClick={clear}
                    tabIndex={isDisabled ? -1 : undefined}
                    type="button"
                >
                    <Kbd className={styles.clearKbd} small>
                        Esc
                    </Kbd>
                </button>
            )
        );

        return (
            <Input
                {...rest}
                aria-label={ariaLabel || label || title}
                defaultValue={defaultValue}
                disabled={disabled}
                innerWrapperClassName={cn(styles.wrapper, innerWrapperClassName)}
                label={label}
                onChange={(event) => {
                    setFilled(event.target.value !== '');
                    onChange?.(event);
                }}
                onKeyDown={(event) => {
                    onKeyDown?.(event);
                    if (event.key !== 'Escape' || event.defaultPrevented) return;
                    event.preventDefault();
                    clear();
                }}
                ref={inputRef}
                suffix={
                    suffix ? (
                        <div data-suffix-group="">
                            {suffix}
                            {hint}
                        </div>
                    ) : (
                        hint
                    )
                }
                suffixStyling={false}
                title={title}
                value={value}
                width={width ?? measured}
            />
        );
    },
);

ClearableInput.displayName = 'ClearableInput';

export { ClearableInput };
