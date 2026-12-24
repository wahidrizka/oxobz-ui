'use client';

import { forwardRef, useId } from 'react';
import { cn } from '../../utils/cn';
import { Input, type InputProps } from '../Input';
import styles from './DestructiveConfirmationInput.module.css';

export interface DestructiveConfirmationInputProps extends Omit<InputProps, 'label' | 'explicitId'> {
    /** What has to be typed, shown word for word. */
    verificationPhrase: string;
    /** What the phrase is, for example "project name": "To confirm, type the project name “…”". */
    verificationLabel?: string;
    /** Class of the field as a whole. */
    className?: string;
}

/**
 * A field to type a phrase into before something is destroyed. Neither the
 * phrase nor what is typed is touched by translation, autocorrect or spellcheck.
 * Whether the two match is up to the caller, who passes `error`.
 */
export const DestructiveConfirmationInput = forwardRef<HTMLInputElement, DestructiveConfirmationInputProps>(
    ({ verificationPhrase, verificationLabel, className, id, ...props }, ref) => {
        const autoId = useId();
        const inputId = id ?? `${autoId}-input`;
        const labelId = `${autoId}-label`;
        return (
            <div className={cn('notranslate', styles.field, className)} translate="no">
                <label className={cn('notranslate', styles.label)} htmlFor={inputId} id={labelId} translate="no">
                    To confirm, type {verificationLabel ? <>the {verificationLabel} </> : null}“
                    <b className={cn('notranslate', styles.phrase)} dir="ltr" lang="zxx" translate="no">
                        {verificationPhrase}
                    </b>
                    ”
                </label>
                <Input
                    {...props}
                    ref={ref}
                    aria-labelledby={labelId}
                    autoCapitalize="none"
                    autoComplete="off"
                    autoCorrect="off"
                    className="notranslate"
                    dir="ltr"
                    explicitId={inputId}
                    lang="zxx"
                    spellCheck={false}
                    translate="no"
                />
            </div>
        );
    },
);

DestructiveConfirmationInput.displayName = 'DestructiveConfirmationInput';
