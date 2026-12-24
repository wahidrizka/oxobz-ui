'use client';

import {
    Children,
    forwardRef,
    isValidElement,
    useEffect,
    useId,
    type ReactNode,
    type SelectHTMLAttributes,
} from 'react';
import { useObjectRef } from 'react-aria';
import { ChevronDown } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { useDisabled } from '../../utils/disabled-context';
import { Error as ErrorMessage, type ErrorContent } from '../Error';
import { Label } from '../Label';
import styles from './Select.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export type SelectSize = 'small' | 'medium' | 'large';

export interface SelectProps
    extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size' | 'prefix'> {
    /** Height of the control: 32, 36 or 40 pixels (default: 'medium') */
    size?: SelectSize;

    /**
     * A quieter look without an outline until it is hovered or focused.
     * `secondary` also moves the text to where the page starts.
     */
    type?: 'secondary' | 'ghost';

    /** Width of the control, its label and its error message */
    width?: number | string;

    /**
     * Text of a disabled first option, which is selected while `value` or
     * `defaultValue` is empty. `required` asks for another one.
     */
    placeholder?: string;

    /** Decoration before the value */
    prefix?: ReactNode;

    /** Decoration in place of the chevron; `null` leaves it out */
    suffix?: ReactNode;

    /** Text label rendered above the control */
    label?: string;

    /** Shows `label` as written instead of capitalizing every word. */
    bypassCasing?: boolean;

    /**
     * Wraps the control in a <label>. Pass false when it already stands in one;
     * `className` and `label` have no place then (default: true).
     */
    withLabel?: boolean;

    /** Error message rendered below the control, in a red outline */
    error?: ErrorContent;

    /** Class for the <label> around the control, not for the <select>. */
    className?: string;

    /** Class for the <select>. */
    selectClassName?: string;

    /** Class for the element around `prefix`. */
    prefixContainerClassName?: string;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * Display a dropdown list of items (wrapper around the native <select>).
 *
 * Rendered DOM (Geist production structure):
 * ```html
 * <!-- with label, this is our Label with the text in front -->
 * <label for="select-:id:" data-version="v1">
 *   <div class="container" data-oxobz-select="" data-version="v1">
 *     <span class="prefix">…</span>
 *     <select class="select" id="select-:id:" aria-invalid="false">…</select>
 *     <span class="suffix">…</span>
 *   </div>
 *   <!-- with error, our Error with the id select-:id:-error -->
 * </label>
 * ```
 */
const Select = forwardRef<HTMLSelectElement, SelectProps>(
    (
        {
            'aria-describedby': ariaDescribedBy,
            bypassCasing = false,
            children,
            className,
            defaultValue,
            disabled,
            error,
            id,
            label,
            placeholder,
            prefix,
            prefixContainerClassName,
            selectClassName,
            size,
            suffix,
            type,
            value,
            width,
            withLabel = true,
            ...rest
        },
        ref,
    ) => {
        const isDisabled = useDisabled(disabled);
        const autoId = useId();
        /*
         * With an `id` production's label points to a field that does not exist.
         * Not copied: every reference below uses this same id.
         */
        const selectId = id ?? `select-${autoId}`;
        const errorId = error ? `${selectId}-error` : undefined;

        // The placeholder has no value, as HTML wants it. On Geist its text is its value, so that
        // `required` lets it through and a state that starts empty shows the first real option.
        // Next to an empty option of the page it is so here too, or that one could not be picked.
        const hasEmptyOption =
            Boolean(placeholder) &&
            Children.toArray(children).some(
                (child) => isValidElement<{ value?: unknown }>(child) && child.props.value === '',
            );
        const placeholderValue = hasEmptyOption ? placeholder : '';
        const asValue = <T,>(given: T) =>
            placeholder && (given ?? placeholder) === placeholder ? placeholderValue : given;

        // Like useResetValue, for the `selected` attributes: React writes them for a `defaultValue` only.
        const selectRef = useObjectRef(ref);
        useEffect(() => {
            if (value === undefined || !selectRef.current) return;
            const chosen = [value].flat().map((one) => String(asValue(one)));
            for (const option of selectRef.current.options) option.defaultSelected = chosen.includes(option.value);
        });

        const field = (
            <>
                <div
                    className={cn(
                        styles.container,
                        error ? styles.error : type && styles[type],
                        isDisabled && styles.disabled,
                    )}
                    data-oxobz-select=""
                    data-version="v1"
                >
                    {prefix ? (
                        <span className={cn(styles.prefix, prefixContainerClassName)}>{prefix}</span>
                    ) : null}
                    <select
                        aria-invalid={Boolean(error)}
                        {...rest}
                        {...(value === undefined
                            ? { defaultValue: asValue(defaultValue) }
                            : { value: asValue(value) })}
                        aria-describedby={cn(ariaDescribedBy, errorId) || undefined}
                        className={cn(
                            styles.select,
                            size === 'small' && styles.small,
                            size === 'large' && styles.large,
                            type === 'secondary' && styles.flush,
                            placeholder && value !== undefined && asValue(value) === placeholderValue && styles.empty,
                            selectClassName,
                        )}
                        disabled={isDisabled}
                        id={selectId}
                        ref={selectRef}
                    >
                        {placeholder ? (
                            <option
                                className={styles.placeholder}
                                disabled
                                label={placeholder}
                                value={placeholderValue}
                            >
                                {placeholder}
                            </option>
                        ) : null}
                        {children}
                    </select>
                    {suffix === null ? null : (
                        <span className={styles.suffix}>
                            {suffix || <ChevronDown className={styles.chevron} />}
                        </span>
                    )}
                </div>
                {errorId && (
                    <ErrorMessage
                        error={error}
                        id={errorId}
                        size={size ?? 'small'}
                        style={{ width, marginTop: 8 }}
                    />
                )}
            </>
        );

        if (!withLabel) return field;

        return label ? (
            <Label
                bypassCasing={bypassCasing}
                id={selectId}
                style={{ width }}
                value={label}
                wrapperClassName={className}
            >
                {field}
            </Label>
        ) : (
            <label className={className} data-version="v1" htmlFor={selectId} style={{ width }}>
                {field}
            </label>
        );
    },
);

Select.displayName = 'Select';

export { Select };
