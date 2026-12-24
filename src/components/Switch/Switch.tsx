'use client';

import {
    Children,
    cloneElement,
    createContext,
    forwardRef,
    isValidElement,
    useContext,
    type CSSProperties,
    type HTMLAttributes,
    type InputHTMLAttributes,
    type MouseEventHandler,
    type ReactNode,
} from 'react';
import { useObjectRef } from 'react-aria';
import { cn } from '../../utils/cn';
import { useDisabled } from '../../utils/disabled-context';
import { useResetValue } from '../../utils/use-reset-value';
import styles from './Switch.module.css';

/** Height: 32, 36 (default) or 40 pixels. */
export type SwitchSize = 'small' | 'medium' | 'large';

const SwitchNameContext = createContext<string | undefined>(undefined);
SwitchNameContext.displayName = 'SwitchNameContext';

export interface SwitchControlProps
    extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'type' | 'children' | 'onClick'> {
    /** Text of the option. Next to an `icon` only screen readers get it: always give one. */
    label?: ReactNode;

    /** Takes the place of the text. Its `size` is set by the control. */
    icon?: ReactNode;

    /** Set by the Switch around it, on every control that is a direct child. */
    size?: SwitchSize;

    /** Background while selected. Set by the Switch around it, like `size`. @default 'var(--ds-gray-100)' */
    checkedColor?: string;

    /** Makes the option a link. Then `checked` marks the current one, and there is no radio. */
    href?: string;

    onClick?: MouseEventHandler<HTMLInputElement | HTMLAnchorElement>;

    /** Class for the visible part of the option. `className` is for the `<label>` around it. */
    innerDivClassName?: string;
}

/** One option of a Switch. */
const SwitchControl = forwardRef<HTMLInputElement, SwitchControlProps>(
    (
        {
            checked,
            checkedColor = 'var(--ds-gray-100)',
            className,
            disabled: disabledProp,
            href,
            icon,
            innerDivClassName,
            label,
            name,
            onClick,
            size,
            ...rest
        },
        ref,
    ) => {
        const groupName = useContext(SwitchNameContext);
        // On Geist a disabled Fieldset leaves it on: the keyboard still changes it.
        const disabled = useDisabled() || disabledProp;
        const inputRef = useObjectRef(ref);
        useResetValue(inputRef, checked);

        const look = cn(
            styles.control,
            icon ? styles.icon : styles.text,
            size && size !== 'medium' && styles[size],
            checked && styles.checked,
            disabled && styles.disabled,
        );
        const style: CSSProperties & Record<`--${string}`, string> = { '--switch-checked-color': checkedColor };
        const content = icon ? (
            <>
                {isValidElement<{ size?: number }>(icon)
                    ? cloneElement(icon, { size: size === 'large' ? 20 : 16 })
                    : icon}
                <span className="oxobz-sr-only">{label}</span>
            </>
        ) : (
            label
        );

        if (href !== undefined) {
            return disabled ? (
                <span className={cn('text-copy-14', look, className)} style={style}>
                    {content}
                </span>
            ) : (
                <a
                    aria-current={checked || undefined}
                    className={cn(look, className)}
                    href={href}
                    onClick={onClick}
                    style={style}
                >
                    {content}
                </a>
            );
        }

        return (
            <label className={cn(styles.container, className)} data-disabled={disabled ? 'true' : 'false'}>
                <input
                    {...rest}
                    checked={checked}
                    className={cn('oxobz-sr-only', styles.input)}
                    disabled={disabled}
                    name={name ?? groupName}
                    onClick={onClick}
                    ref={inputRef}
                    type="radio"
                />
                <div className={cn(look, innerDivClassName)} style={style}>
                    {content}
                </div>
            </label>
        );
    },
);

SwitchControl.displayName = 'Switch.Control';

export interface SwitchProps extends HTMLAttributes<HTMLDivElement> {
    /** Groups the options. Without it more than one can be selected at once. */
    name?: string;

    /** @default 'medium' */
    size?: SwitchSize;

    /** Background of the selected option. @default 'var(--ds-gray-100)' */
    checkedColor?: string;

    /** Leaves out the line around the switch. */
    hideBorder?: boolean;

    /** The SwitchControls, each of them directly or in a Tooltip. */
    children?: ReactNode;
}

/** A choice between two or three views. For a setting that is on or off use `Toggle`. */
const SwitchRoot = forwardRef<HTMLDivElement, SwitchProps>(
    ({ checkedColor, children, className, hideBorder, name, size, ...rest }, ref) => (
        // Geist gives the name to its direct children only. In a Tooltip two options could then be
        // selected at once.
        <SwitchNameContext.Provider value={name}>
            <div
                className={cn(
                    styles.switch,
                    !hideBorder && styles.bordered,
                    size && size !== 'medium' && styles[size],
                    className,
                )}
                {...rest}
                ref={ref}
            >
                {Children.map(children, (child) =>
                    isValidElement<SwitchControlProps>(child)
                        ? cloneElement(child, {
                              name: name ?? child.props.name,
                              size,
                              // React complains about this one on the element of a Tooltip, even when it is undefined.
                              ...(checkedColor !== child.props.checkedColor && { checkedColor }),
                          })
                        : child,
                )}
            </div>
        </SwitchNameContext.Provider>
    ),
);

SwitchRoot.displayName = 'Switch';

const Switch = Object.assign(SwitchRoot, {
    Control: SwitchControl,
});

export { Switch, SwitchControl };
