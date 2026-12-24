'use client';

import { forwardRef, useId, type CSSProperties, type TextareaHTMLAttributes } from 'react';
import { cn } from '../../utils/cn';
import { useDisabled } from '../../utils/disabled-context';
import { Error as ErrorMessage, type ErrorContent } from '../Error';
import frame from '../Input/Input.module.css';
import { Label } from '../Label';
import styles from './Textarea.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export type TextareaSize = 'small' | 'medium' | 'large';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
    /** Visual size of the field (default: 'medium') */
    size?: TextareaSize;

    /** Width of the text field and of its error message */
    width?: number | string;

    /** Lets the visitor resize the field (default: 'none') */
    resize?: CSSProperties['resize'];

    /**
     * Error message rendered below the field. When set, the outline turns
     * red and the message is announced via role="alert".
     */
    error?: ErrorContent;

    /** Label text rendered above the field */
    label?: string;

    /** Shows `label` as written instead of capitalizing every word. */
    bypassLabelCasing?: boolean;

    /** Pill shape (fully rounded corners) */
    rounded?: boolean;

    /** Class for the <label> around the field; `className` goes to the <textarea>. */
    wrapperClassName?: string;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * Retrieve multi-line user input.
 *
 * Rendered DOM (Geist production structure):
 * ```html
 * <label data-version="v1">
 *   <!-- with label: the text comes first -->
 *   <div class="container wrapper" data-oxobz-textarea-wrapper="">
 *     <textarea class="textarea" id="textarea-:id:" spellcheck="false"
 *       autocapitalize="off" autocomplete="off" autocorrect="off"></textarea>
 *   </div>
 *   <!-- with error, our Error with the id textarea-:id:-error -->
 * </label>
 * ```
 */
const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
    (
        {
            autoCapitalize = 'off',
            autoComplete = 'off',
            autoCorrect = 'off',
            bypassLabelCasing = false,
            className,
            disabled,
            error,
            id,
            label,
            resize,
            rounded = false,
            size = 'medium',
            spellCheck = false,
            style,
            width,
            wrapperClassName,
            ...rest
        },
        ref,
    ) => {
        const autoId = useId();
        const textareaId = id ?? `textarea-${autoId}`;
        const isDisabled = useDisabled() || disabled;

        const field = (
            <>
                <div
                    className={cn(
                        frame.container,
                        size === 'large' && frame.large,
                        rounded && frame.rounded,
                        Boolean(error) && frame.error,
                        styles.wrapper,
                    )}
                    data-disabled={isDisabled ? '' : undefined}
                    data-oxobz-textarea-wrapper=""
                >
                    <textarea
                        {...rest}
                        aria-describedby={
                            cn(rest['aria-describedby'], error ? `${textareaId}-error` : undefined) || undefined
                        }
                        aria-invalid={error ? true : rest['aria-invalid']}
                        autoCapitalize={autoCapitalize}
                        autoComplete={autoComplete}
                        autoCorrect={autoCorrect}
                        className={cn(styles.textarea, className)}
                        disabled={isDisabled}
                        id={textareaId}
                        ref={ref}
                        spellCheck={spellCheck}
                        // On Geist a `style` replaces both `resize` and `width` (not copied).
                        style={{ resize, width, ...style }}
                    />
                </div>
                {error && (
                    <ErrorMessage
                        error={error}
                        id={`${textareaId}-error`}
                        size={size === 'large' ? 'large' : 'small'}
                        style={{ width, marginTop: 'var(--oxobz-gap-quarter)' }}
                    />
                )}
            </>
        );

        return label ? (
            <Label bypassCasing={bypassLabelCasing} value={label} wrapperClassName={wrapperClassName}>
                {field}
            </Label>
        ) : (
            <label className={wrapperClassName} data-version="v1">
                {field}
            </label>
        );
    },
);

Textarea.displayName = 'Textarea';

export { Textarea };
