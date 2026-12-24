'use client';

import { forwardRef, type InputHTMLAttributes } from 'react';
import { useObjectRef } from 'react-aria';
import { cn } from '../../utils/cn';
import { useDisabled } from '../../utils/disabled-context';
import { useResetValue } from '../../utils/use-reset-value';
import styles from './Radio.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface RadioProps
    extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
    /** Whether the radio is visually & functionally disabled */
    disabled?: boolean;

    /** Gives the control the height of a text line, to line up with the label next to it */
    alignRadioToText?: boolean;

    /** Class for the drawn circle */
    iconClassName?: string;

    /** Class for the (visually hidden) input */
    inputClassName?: string;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * The radio control on its own. RadioGroup.Item and the choicebox build on it.
 *
 * DOM structure mirrors Geist production (geist→oxobz prefix rename).
 * ```html
 * <span class="check group" data-slot="radio">
 *   <input class="input oxobz-sr-only" type="radio" />
 *   <span class="icon" aria-hidden="true" />
 * </span>
 * ```
 */
const Radio = forwardRef<HTMLInputElement, RadioProps>(
    (
        { alignRadioToText, className, disabled, iconClassName, inputClassName, ...rest },
        ref,
    ) => {
        const isDisabled = useDisabled() || disabled;
        const inputRef = useObjectRef(ref);
        useResetValue(inputRef, rest.checked);

        return (
            <span
                className={cn(
                    styles.check,
                    isDisabled ? styles.disabled : 'group',
                    className,
                )}
                data-slot="radio"
            >
                {alignRadioToText ? '\u200B' : null}
                <input
                    {...rest}
                    className={cn(styles.input, 'oxobz-sr-only', inputClassName)}
                    disabled={isDisabled}
                    ref={inputRef}
                    type="radio"
                />
                <span
                    aria-hidden="true"
                    className={cn(styles.icon, iconClassName)}
                    // The input is hidden, so without a <label> around it a click would do nothing, as on Geist.
                    onClick={({ currentTarget }) => {
                        if (currentTarget.closest('label')) return;
                        inputRef.current?.focus();
                        inputRef.current?.click();
                    }}
                />
            </span>
        );
    },
);

Radio.displayName = 'Radio';

export { Radio };
