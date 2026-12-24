'use client';

import {
    forwardRef,
    useId,
    type CSSProperties,
    type InputHTMLAttributes,
    type ReactNode,
} from 'react';
import { cn } from '../../utils/cn';
import { useDisabled } from '../../utils/disabled-context';
import { Error as ErrorMessage, type ErrorContent } from '../Error';
import { Label } from '../Label';
import styles from './Input.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export type InputSize = 'small' | 'medium' | 'large';

/** `type` is the native attribute here; production calls it `typeName`. */
export interface InputProps
    extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'prefix'> {
    /** Visual size of the field (default: 'medium') */
    size?: InputSize;

    /** Width of the field, its label and its error message */
    width?: number | string;

    /** Content rendered before the input (icon or text) */
    prefix?: ReactNode;

    /** Content rendered after the input (icon or text) */
    suffix?: ReactNode;

    /**
     * Gray background + divider on the prefix. Pass false to render the
     * prefix flush on the input background (default: true).
     */
    prefixStyling?: boolean;

    /**
     * Gray background + divider on the suffix. Pass false to render the
     * suffix flush on the input background (default: true).
     */
    suffixStyling?: boolean;

    /**
     * Wraps the suffix in its default container element. Pass false to
     * render the suffix node directly inside the wrapper (default: true).
     */
    suffixContainer?: boolean;

    /**
     * Error message rendered below the field. When set, the outline turns
     * red and the message is announced via role="alert".
     */
    error?: ErrorContent;

    /**
     * Render the error message block below the field. Set `false` to keep the
     * red outline and `aria-invalid` while placing the message somewhere else
     * yourself, which is what Geist's Calendar does: it shows the wording next
     * to the field's label instead of underneath the input.
     */
    showErrorMessage?: boolean;

    /** Label text rendered above the field (wraps the field in a <label>) */
    label?: string;

    /** Shows `label` as written instead of capitalizing every word. */
    bypassCasing?: boolean;

    /** Pill shape (fully rounded corners) */
    rounded?: boolean;

    /** Another name for `id`, which wins over it. On Geist only this one is kept as it is given. */
    explicitId?: string;

    /** Class for the wrapper that draws the ring, not for the <input>. */
    className?: string;

    /** Same place as `className`, for components that fill that one themselves. */
    innerWrapperClassName?: string;

    /** Class for the <label> around the field, when there is a `label`. */
    wrapperClassName?: string;
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

/**
 * --geist-icon-size set inline on the wrapper in production. The map is
 * only consulted when the size prop is explicitly passed — an implicit
 * (default) size renders 16px even though the field itself is medium,
 * exactly like production output.
 */
const ICON_SIZE: Record<InputSize, string> = {
    small: '16px',
    medium: '20px',
    large: '24px',
};

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * Retrieve text input from a user.
 *
 * Rendered DOM (Geist production structure):
 * ```html
 * <!-- with label, the whole field sits inside our Label -->
 * <div class="container" data-oxobz-input-wrapper="" data-version="v1"
 *   style="--oxobz-icon-size: 16px;">
 *   <input class="input" data-oxobz-input="" id="input-:id:" type="text"
 *     spellcheck="false" autocapitalize="none" autocomplete="off"
 *     autocorrect="off" aria-invalid="false" />
 *   <label aria-hidden="true" class="affix" data-oxobz-input-prefix=""
 *     for="input-:id:">…</label>
 *   <label aria-hidden="true" class="affix" data-oxobz-input-suffix=""
 *     for="input-:id:">…</label>
 * </div>
 * <!-- with error, our Error with the id input-:id:-error -->
 * ```
 */
const Input = forwardRef<HTMLInputElement, InputProps>(
    (
        {
            'aria-describedby': ariaDescribedBy,
            'aria-label': ariaLabel,
            autoCapitalize = 'none',
            autoComplete = 'off',
            autoCorrect = 'off',
            bypassCasing = false,
            className,
            disabled,
            error,
            explicitId,
            id,
            innerWrapperClassName,
            label,
            prefix,
            prefixStyling = true,
            rounded = false,
            showErrorMessage = true,
            size,
            spellCheck = false,
            suffix,
            suffixContainer = true,
            suffixStyling = true,
            type = 'text',
            width,
            wrapperClassName,
            ...rest
        },
        ref,
    ) => {
        const autoId = useId();
        /*
         * Production adds something of its own to a given `id` as well (`id="email"`
         * renders id="email-<reactId>"), so that a <label for="email"> next to it finds
         * no field. Not copied. Every reference below uses this same id.
         */
        const inputId = explicitId ?? id ?? `input-${autoId}`;
        const errorId = error && showErrorMessage ? `${inputId}-error` : undefined;
        const isDisabled = useDisabled() || disabled;
        const hasPrefix = Boolean(prefix);
        const hasSuffix = Boolean(suffix);

        const field = (
            <>
                <div
                    className={cn(
                        styles.container,
                        size === 'small' && styles.small,
                        size === 'large' && styles.large,
                        rounded && styles.rounded,
                        Boolean(error) && styles.error,
                        hasPrefix && styles.prefix,
                        hasSuffix && styles.suffix,
                        hasPrefix && !prefixStyling && styles.noPrefixStyle,
                        hasSuffix && !suffixStyling && styles.noSuffixStyle,
                        innerWrapperClassName,
                        className,
                    )}
                    data-disabled={isDisabled ? '' : undefined}
                    data-oxobz-input-wrapper=""
                    data-version="v1"
                    style={
                        {
                            width,
                            '--oxobz-icon-size': size ? ICON_SIZE[size] : '16px',
                        } as CSSProperties
                    }
                >
                    <input
                        {...rest}
                        aria-describedby={cn(ariaDescribedBy, errorId) || undefined}
                        aria-invalid={error ? true : (rest['aria-invalid'] ?? false)}
                        aria-label={ariaLabel || rest.title}
                        autoCapitalize={autoCapitalize}
                        autoComplete={autoComplete}
                        autoCorrect={autoCorrect}
                        className={styles.input}
                        data-oxobz-input=""
                        disabled={isDisabled}
                        id={inputId}
                        ref={ref}
                        spellCheck={spellCheck}
                        type={type}
                    />
                    {hasPrefix && (
                        <label
                            aria-hidden="true"
                            className={styles.affix}
                            data-oxobz-input-prefix=""
                            htmlFor={inputId}
                        >
                            {prefix}
                        </label>
                    )}
                    {hasSuffix &&
                        (suffixContainer ? (
                            <label
                                aria-hidden="true"
                                className={styles.affix}
                                data-oxobz-input-suffix=""
                                htmlFor={inputId}
                            >
                                {suffix}
                            </label>
                        ) : (
                            suffix
                        ))}
                </div>
                {errorId && (
                    <ErrorMessage
                        error={error}
                        id={errorId}
                        size={size === 'large' ? 'large' : 'small'}
                        style={{ width, marginTop: 'var(--oxobz-gap-quarter)' }}
                    />
                )}
            </>
        );

        return label ? (
            <Label
                bypassCasing={bypassCasing}
                id={inputId}
                style={{ width }}
                value={label}
                wrapperClassName={wrapperClassName}
            >
                {field}
            </Label>
        ) : (
            field
        );
    },
);

Input.displayName = 'Input';

export { Input };
