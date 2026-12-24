'use client';

import {
    forwardRef,
    useCallback,
    useId,
    useRef,
    type ChangeEvent,
    type InputHTMLAttributes,
    type ReactNode,
} from 'react';
import { cn } from '../../utils/cn';
import { useDisabled } from '../../utils/disabled-context';
import { useResetValue } from '../../utils/use-reset-value';
import { useLayoutEffect } from '../../utils/use-layout-effect';
import { Label } from '../Label';
import styles from './Checkbox.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface CheckboxProps
    extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
    /** Label content rendered next to the checkbox */
    children?: ReactNode;

    /** Neither on nor off: shows a dash and reads as "mixed" to screen readers */
    indeterminate?: boolean;

    /** Forces the inverted visual style (dark checkbox outline) */
    inverted?: boolean;

    /** Makes the checkbox + label take 100 % width */
    fullWidth?: boolean;

    /**
     * Text above the checkbox, as on Input and Select. `false` renders a <span>
     * instead of a <label>, for use inside a <label> of your own.
     */
    label?: string | false;

    /** `false` clips a label that does not fit */
    textOverflow?: boolean;

    /** Class for the drawn square */
    iconClassName?: string;

    /** Class for the label next to the checkbox */
    labelClassName?: string;

    /** Same element as `className` */
    containerClassName?: string;

    /** data-version attribute matching Geist production output */
    'data-version'?: string;
}

/* ------------------------------------------------------------------ */
/*  SVG Icons                                                          */
/* ------------------------------------------------------------------ */

/** Internal SVG used inside the checkbox icon — checkmark + dash */
function CheckboxSvg() {
    return (
        <svg fill="none" height="16" viewBox="0 0 20 20" width="16">
            {/* Checkmark path — hidden by default, visible when checked */}
            <path
                className={styles.tanda}
                d="M14 7L8.5 12.5L6 10"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
            />
            {/* Indeterminate dash line — visible when .indeterminate class applied */}
            <line
                className={styles.garis}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                x1="5"
                x2="15"
                y1="10"
                y2="10"
            />
        </svg>
    );
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
    (
        {
            children,
            className,
            containerClassName,
            disabled,
            fullWidth = false,
            iconClassName,
            id: idProp,
            indeterminate = false,
            inverted = false,
            label,
            labelClassName,
            onChange,
            style,
            textOverflow,
            'data-version': dataVersion = 'v1',
            ...rest
        },
        ref,
    ) => {
        const autoId = useId();
        const inputId = idProp ?? `checkbox-${autoId}`;
        // As in production, a disabled Fieldset disables the input but leaves the
        // cursor and the text color to the `disabled` prop.
        const isDisabled = useDisabled() || disabled;
        const Tag = label === undefined ? 'label' : 'span';

        // `indeterminate` exists only as a DOM property, and the browser clears
        // it on every click: put it back once React has handled the change.
        const inputRef = useRef<HTMLInputElement | null>(null);
        const indeterminateRef = useRef(indeterminate);
        useResetValue(inputRef, rest.checked);

        useLayoutEffect(() => {
            indeterminateRef.current = indeterminate;
            if (inputRef.current) inputRef.current.indeterminate = indeterminate;
        }, [indeterminate]);

        const setInput = useCallback(
            (input: HTMLInputElement | null) => {
                inputRef.current = input;
                if (input) input.indeterminate = indeterminateRef.current;
                if (typeof ref === 'function') return ref(input);
                if (ref) ref.current = input;
            },
            [ref],
        );

        const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
            onChange?.(event);
            const input = event.currentTarget;
            queueMicrotask(() => {
                input.indeterminate = indeterminateRef.current;
            });
        };

        const control = (
            <Tag
                className={cn(
                    styles.container,
                    disabled && styles.disabled,
                    fullWidth && styles.fullWidth,
                    className,
                    containerClassName,
                )}
                data-version={dataVersion}
                htmlFor={Tag === 'label' ? inputId : undefined}
                style={style}
            >
                <span className={styles.check}>
                    {/* Gives the control the height of a text line, next to its label */}
                    {children ? '\u200B' : null}
                    <input
                        {...rest}
                        className={cn('oxobz-sr-only', styles.input)}
                        disabled={isDisabled}
                        id={inputId}
                        onChange={handleChange}
                        ref={setInput}
                        type="checkbox"
                    />
                    <span
                        aria-hidden="true"
                        className={cn(
                            styles.icon,
                            indeterminate && 'indeterminate',
                            inverted && 'inverted',
                            iconClassName,
                        )}
                    >
                        <CheckboxSvg />
                    </span>
                </span>
                {children ? (
                    <span
                        className={cn(styles.text, labelClassName)}
                        style={textOverflow === false ? { overflow: 'hidden' } : undefined}
                    >
                        {children}
                    </span>
                ) : null}
            </Tag>
        );

        return label ? (
            <Label id={inputId} value={label}>
                {control}
            </Label>
        ) : (
            control
        );
    },
);

Checkbox.displayName = 'Checkbox';

export { Checkbox };
