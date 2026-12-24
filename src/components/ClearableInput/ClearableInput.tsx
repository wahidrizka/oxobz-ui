'use client';

import {
    forwardRef,
    useEffect,
    useImperativeHandle,
    useRef,
    useState,
} from 'react';
import { flushSync } from 'react-dom';
import { cn } from '../../utils/cn';
import { useLayoutEffect } from '../../utils/use-layout-effect';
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
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

/** Whether a field gets wider with its content, instead of just taking the space around it. */
function growsWithContent(field: HTMLElement): boolean {
    const before = field.offsetWidth;
    field.style.paddingRight = '99px';
    const grows = field.offsetWidth > before;
    field.style.paddingRight = '';
    return grows;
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

        const [filled, setFilled] = useState(String(defaultValue ?? '') !== '');
        const isControlled = value != null;
        const hasValue = isControlled ? String(value) !== '' : filled;
        // React does not report the text that the browser put back before it took
        // over, nor the one that comes with another `defaultValue`.
        useEffect(
            () => setFilled(Boolean(inputRef.current?.value)),
            [isControlled, defaultValue],
        );

        // Nor what a reset of the form puts back. The event comes before the browser does it.
        useEffect(() => {
            const form = inputRef.current?.form;
            if (!form) return;
            const reset = () => setTimeout(() => setFilled(Boolean(inputRef.current?.value)));
            form.addEventListener('reset', reset);
            return () => form.removeEventListener('reset', reset);
        }, []);

        /*
         * The field, its label and its error message get the width that the field has
         * at first, so that the clear button does not widen it. Production never lets
         * go of that width: after the window is resized the field stays too narrow or
         * sticks out (not copied). Here it only stays where the content decides the
         * width, in a flex row for example.
         */
        const [pinned, setPinned] = useState<number>();
        useLayoutEffect(() => {
            const field = inputRef.current?.parentElement;
            const parent = (field?.closest('label') ?? field)?.parentElement;
            if (!field || !parent || width !== undefined) return;

            // Not getBoundingClientRect: in a dialog that is still scaling up it says too little.
            const measure = () => parseFloat(getComputedStyle(field).width) || undefined;
            const initial = measure();
            let first = growsWithContent(field) ? initial : undefined;
            setPinned(initial);
            if (typeof ResizeObserver === 'undefined') return;

            // Known from the first call on. A field that is hidden, in a closed dialog
            // for example, has no room yet and is measured as soon as it shows.
            let room = initial ? undefined : 0;
            const observer = new ResizeObserver(([{ contentRect }]) => {
                const before = room;
                room = contentRect.width;
                // The height changes with every message or result that comes and goes.
                if (before === undefined || before === room) return;
                // Not in here: an observer that changes what it watches reports an error.
                requestAnimationFrame(() => {
                    flushSync(() => setPinned(undefined));
                    if (!growsWithContent(field)) return;
                    const now = measure();
                    first ??= now;
                    // The clear button may have come in since the first time.
                    flushSync(() => setPinned(now && first && Math.min(now, first)));
                });
            });
            observer.observe(parent);
            return () => observer.disconnect();
        }, [width]);

        const clear = () => {
            const input = inputRef.current;
            // Production does empty a field that is read only, or disabled by a fieldset.
            if (!input || input.disabled || input.readOnly) return;
            if (input.value) {
                // React compares with the last text it heard of, which is an older one
                // after a form was reset. Assigning it tells React the current one.
                input.value = input.value;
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
            hasValue &&
            !rest.readOnly && (
                <button
                    className={styles.clearButton}
                    onClick={clear}
                    tabIndex={-1}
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
                    if (event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing) return;
                    // With nothing to clear it is for what lies around the field. Production keeps it, and
                    // our Modal would stay open.
                    if (!event.currentTarget.value || rest.readOnly) return;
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
                // Not `value={undefined}`: with it React 18 ignores a new `defaultValue`.
                {...(value === undefined ? undefined : { value })}
                width={width ?? pinned}
            />
        );
    },
);

ClearableInput.displayName = 'ClearableInput';

export { ClearableInput };
