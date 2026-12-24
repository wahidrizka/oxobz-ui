'use client';

import {
    forwardRef,
    type ChangeEvent,
    type CSSProperties,
    type FocusEventHandler,
    type InputHTMLAttributes,
    type KeyboardEvent,
    type KeyboardEventHandler,
    type LabelHTMLAttributes,
    type MouseEventHandler,
    type ReactNode,
} from 'react';
import { useObjectRef } from 'react-aria';
import { cn } from '../../utils/cn';
import { useDisabled } from '../../utils/disabled-context';
import { useResetValue } from '../../utils/use-reset-value';
import styles from './Toggle.module.css';

/** Size of the track: 28 x 14, 36 x 20 or 40 x 24 pixels. */
export type ToggleSize = 'small' | 'medium' | 'large';

/**
 * `amber`, `amber-track-only` (with a black icon) and `red` color the track
 * while it is off, `amber-inverted` while it is on.
 */
export type ToggleColor = 'amber' | 'amber-inverted' | 'amber-track-only' | 'red';

/** Which of the two comes first. */
export type ToggleDirection = 'label-first' | 'switch-first';

/** `title` starts every word of the label with a capital. */
export type ToggleLabelCasing = 'title' | 'normal';

/** What the thumb shows in either state. */
export interface ToggleIcon {
    checked: ReactNode;
    unchecked: ReactNode;
}

type HandledByToggle =
    | 'checked'
    | 'disabled'
    | 'name'
    | 'onBlur'
    | 'onChange'
    | 'onClick'
    | 'onFocus'
    | 'onKeyDown'
    | 'type';

/** What is not listed here goes to the `<label>` around the checkbox. */
export interface ToggleProps
    extends Omit<
        LabelHTMLAttributes<HTMLLabelElement>,
        'color' | 'onBlur' | 'onChange' | 'onClick' | 'onFocus' | 'onKeyDown'
    > {
    /** On or off. The state is yours: change it from `onChange`. */
    checked: boolean;

    /** Called with the new state. */
    onChange?: (checked: boolean) => void;

    onBlur?: FocusEventHandler<HTMLInputElement>;
    onClick?: MouseEventHandler<HTMLInputElement>;
    onFocus?: FocusEventHandler<HTMLInputElement>;
    onKeyDown?: KeyboardEventHandler<HTMLInputElement>;

    /** Keeps the change, and the Enter key that made it, from the elements around the toggle. */
    stopPropagation?: boolean;

    disabled?: boolean;

    /** Name of the checkbox in a form. */
    name?: string;

    /** Id of the label. The checkbox gets the same one with `-input` behind it. */
    id?: string;

    /** @default 'small' */
    size?: ToggleSize;

    color?: ToggleColor;

    icon?: ToggleIcon;

    /** @default 'label-first' */
    direction?: ToggleDirection;

    /** @default 'title' */
    labelCasing?: ToggleLabelCasing;

    /** Takes away a margin the page gives to every `<span>`. */
    noMargin?: boolean;

    /** Anything else for the checkbox itself. */
    inputProps?: Omit<InputHTMLAttributes<HTMLInputElement>, HandledByToggle>;

    /** Test id of the label. The checkbox gets the same one with `/input` behind it. */
    'data-testid'?: string;
}

const overrides = (off: string, on: string, icon: string, iconInLight: string): CSSProperties & Record<`--${string}`, string> => ({
    '--unchecked-bg-color-override': `var(--ds-${off})`,
    '--checked-bg-color-override': `var(--ds-${on})`,
    '--thumb-fg-color-override': `var(--ds-${icon})`,
    '--thumb-light-fg-color-override': `var(--ds-${iconInLight})`,
});

const COLORS: Record<ToggleColor, CSSProperties> = {
    amber: overrides('amber-700', 'gray-100', 'amber-100', 'amber-1000'),
    'amber-inverted': overrides('gray-100', 'amber-700', 'gray-100', 'amber-1000'),
    'amber-track-only': overrides('amber-700', 'gray-100', 'black', 'black'),
    red: overrides('red-600', 'gray-100', 'red-100', 'red-1000'),
};

/** A single setting that is on or off at once. For a choice between a few views use `Switch`. */
const Toggle = forwardRef<HTMLInputElement, ToggleProps>(
    (
        {
            checked,
            children,
            className,
            color,
            direction = 'label-first',
            disabled: disabledProp,
            icon,
            id,
            inputProps,
            labelCasing = 'title',
            name,
            noMargin,
            onBlur,
            onChange,
            onClick,
            onFocus,
            onKeyDown,
            size = 'small',
            stopPropagation,
            style,
            'data-testid': testId,
            ...rest
        },
        ref,
    ) => {
        const disabled = useDisabled() || disabledProp;
        const inputRef = useObjectRef(ref);
        useResetValue(inputRef, checked);

        const toggle = (event: ChangeEvent<HTMLInputElement> | KeyboardEvent<HTMLInputElement>) => {
            if (disabled || !onChange) return;
            if (stopPropagation) event.stopPropagation();
            onChange(!checked);
        };

        return (
            <label
                data-testid={testId}
                data-version="v1"
                id={id}
                {...rest}
                className={cn(
                    styles.wrapper,
                    labelCasing === 'title' && styles.titleCasing,
                    direction === 'switch-first' && styles.switchFirst,
                    size !== 'small' && styles[size],
                    color && styles.colored,
                    className,
                )}
                // On Geist a `style` replaces the colors of `color` as a whole.
                style={{ ...(color && COLORS[color]), ...style }}
            >
                {children || children === 0 ? <span>{children}</span> : null}
                <input
                    data-testid={`${testId ?? 'toggle'}/input`}
                    {...inputProps}
                    checked={checked}
                    className={cn('oxobz-sr-only', styles.input, inputProps?.className)}
                    disabled={disabled}
                    id={inputProps?.id ?? (id === undefined ? undefined : `${id}-input`)}
                    name={name}
                    onBlur={onBlur}
                    onChange={toggle}
                    onClick={onClick}
                    onFocus={onFocus}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                            // On Geist the same key sends the form around it.
                            if (onChange) event.preventDefault();
                            toggle(event);
                        }
                        onKeyDown?.(event);
                    }}
                    ref={inputRef}
                    type="checkbox"
                />
                <span
                    className={cn(
                        styles.track,
                        noMargin && styles.noMargin,
                        checked && styles.checked,
                        disabled && styles.disabled,
                    )}
                >
                    <div className={cn(styles.thumb, checked && styles.checked, disabled && styles.disabled)}>
                        {icon ? (
                            <div aria-hidden="true" className={styles.thumbIcon}>
                                {checked ? icon.checked : icon.unchecked}
                            </div>
                        ) : null}
                    </div>
                </span>
            </label>
        );
    },
);

Toggle.displayName = 'Toggle';

export { Toggle };
