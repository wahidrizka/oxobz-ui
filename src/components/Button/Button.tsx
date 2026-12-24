'use client';

import {
    forwardRef,
    useState,
    type AnchorHTMLAttributes,
    type ButtonHTMLAttributes,
    type CSSProperties,
    type HTMLAttributes,
    type KeyboardEvent,
    type ReactNode,
    type Ref,
} from 'react';
import { mergeProps, useFocusRing, useHover, usePress, type PressProps } from 'react-aria';
import { ExternalSmall } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { useDisabled } from '../../utils/disabled-context';
import { Spinner } from '../Spinner';
import styles from './Button.module.css';

// ---- Types ----

/**
 * How the button looks. `unstyled` has no class and no height of its own, for
 * icon buttons such as the arrows of the Calendar's months.
 */
export type ButtonVariant = 'default' | 'secondary' | 'tertiary' | 'error' | 'warning' | 'unstyled';
export type ButtonSize = 'tiny' | 'small' | 'medium' | 'large';
export type ButtonShape = 'square' | 'circle' | 'rounded';

/** Props shared by the <button> and by the link that looks like one. */
interface ButtonLook {
    /** Visual variant. Default = 'default'. */
    variant?: ButtonVariant;
    /**
     * HTML `type` attribute (submit / button / reset). Default = 'submit'.
     * Named `typeName` (not `type`) so `type` stays free for the visual variant, matching Geist.
     */
    typeName?: 'submit' | 'button' | 'reset';
    /** Size. Default = 'medium'. */
    size?: ButtonSize;
    /** Icon-only shape. When set, button becomes square/circle icon button. */
    shape?: ButtonShape;
    /** Add box-shadow (marketing style). */
    shadow?: boolean;
    /** Text weight. Default = 'medium'. */
    weight?: 'normal' | 'medium';
    /** Fixed width. A number is treated as pixels. */
    width?: number | string;
    /** How the content sits in a button wider than it. Centered by default. */
    align?: 'start' | 'grow' | 'flex-grow' | 'center';
    /** SVG-only content. Applies flex layout to content wrapper. */
    svgOnly?: boolean;
    /** Prefix icon (before content). */
    prefix?: ReactNode;
    /** Suffix icon (after content). */
    suffix?: ReactNode;
    /** Disables the button and puts a spinner in the prefix slot. */
    loading?: boolean;
    children?: ReactNode;
}

// ---- Shared helpers ----

/**
 * Separates the look from the props that go straight onto the element, and
 * turns it into the class, inline style, data attributes and content that a
 * button and a link have in common.
 */
function splitLook<P extends ButtonLook & { className?: string; style?: CSSProperties; tabIndex?: number }>(props: P) {
    const {
        variant = 'default',
        size = 'medium',
        shape,
        shadow,
        weight,
        width,
        align,
        svgOnly,
        prefix,
        suffix,
        loading,
        className,
        style,
        tabIndex = 0,
        children,
        ...rest
    } = props;

    const look = {
        className:
            variant === 'unstyled'
                ? cn(styles.unstyled, className)
                : cn(
                      styles.button,
                      // Every size class carries its own --height/--x-padding vars now
                      // (geistcn generation), medium included.
                      styles[size],
                      variant !== 'default' && styles[variant],
                      // .shape (icon-only, width=height) only for square/circle, NOT rounded.
                      shape && shape !== 'rounded' && styles.shape,
                      shape && shape !== 'square' && styles[shape],
                      shadow && styles.shadow,
                      loading && styles.loading,
                      weight === 'normal' && styles.weightNormal,
                      className,
                  ),
        // min-width and max-width, NOT width: that is what production writes.
        style: { minWidth: width, maxWidth: width, ...style, '--oxobz-icon-size': '16px' } as CSSProperties,
        tabIndex,
        'data-oxobz-button': '',
        'data-prefix': String(Boolean(loading || prefix)),
        'data-suffix': String(Boolean(suffix)),
        'data-version': 'v1',
        children: (
            <>
                {/* aria-hidden only while the slot holds the spinner, not for an icon of the caller. */}
                {loading || prefix ? (
                    <span aria-hidden={loading || undefined} className={styles.prefix}>
                        {/* No color: the spinner takes the button's text color, as in production. */}
                        {loading ? <Spinner size={size === 'large' ? 'lg' : size === 'medium' ? 'md' : 'sm'} /> : prefix}
                    </span>
                ) : null}
                <span className={cn(styles.content, svgOnly && styles.flex, align && styles[`align-${align}`])}>
                    {children}
                </span>
                {suffix ? <span className={styles.suffix}>{suffix}</span> : null}
            </>
        ),
    };
    return { look, rest };
}

/**
 * Hover, keyboard focus and press through the React Aria hooks production uses.
 * They end up as [data-hover], [data-focus] and [data-active], which is what the
 * CSS targets, plus usePress's own data-react-aria-pressable.
 *
 * A <button>'s `onClick` has to go INTO usePress: its keydown handler cancels
 * the browser's own click on a type="button" and it calls `onClick` itself when
 * the key is released. Merged onto the element instead, Enter and Space did nothing.
 */
function useButtonStates({
    disabled,
    isDisabled,
    onClick,
}: Pick<ButtonProps, 'disabled' | 'onClick'> & { isDisabled?: boolean }) {
    const { hoverProps, isHovered } = useHover({ isDisabled });
    const { pressProps, isPressed } = usePress({ isDisabled, onClick: onClick as PressProps['onClick'] });
    const { focusProps, isFocusVisible } = useFocusRing();
    const [isHeld, setIsHeld] = useState(false);
    const release = () => setIsHeld(false);

    const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
        const element = event.currentTarget;
        if (element instanceof HTMLButtonElement) {
            // Leave a form's own button to the browser, so that Space submits it as well.
            // On Geist it does not (Send in the Feedback card ignores Space); not copied.
            if (element.form && element.type !== 'button') {
                setIsHeld(event.key === 'Enter' || event.key === ' ');
                return;
            }
            // As in production: on a submit button the browser's click would come on top of ours.
            if (event.key === ' ') event.preventDefault();
        }
        pressProps.onKeyDown?.(event);
    };

    const flag = (on: boolean) => (on && !disabled ? 'true' : undefined);
    return {
        ...mergeProps(hoverProps, { ...pressProps, onKeyDown }, focusProps, {
            onBlur: release,
            onKeyUp: release,
        }),
        'data-hover': flag(isHovered),
        'data-focus': flag(isFocusVisible),
        'data-active': flag(isPressed || isHeld),
    };
}

// ---- Button ----

export interface ButtonProps
    extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'prefix'>,
        ButtonLook {}

/**
 * Starts an action, such as sending a form. The HTML `type` goes into `typeName`.
 *
 * Geistcn generation (rebuilt 19 Jul 2026 from button-jul2026.html).
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
    ({ typeName = 'submit', disabled, onClick, ...props }, ref) => {
        const { look, rest } = splitLook(props);
        // Loading also disables, as in production, and so does a disabled Fieldset.
        const isDisabled = useDisabled() || disabled || props.loading;
        const states = useButtonStates({ disabled, isDisabled, onClick });

        return (
            <button
                ref={ref}
                {...look}
                disabled={isDisabled}
                {...mergeProps(states, rest)}
                /* After the spread on purpose: `typeName` wins over a `type`
                   handed in from outside. A Radix `Trigger asChild` passes
                   type="button" to its child, and production's trigger button
                   (the Calendar one) still renders type="submit". */
                type={typeName}
            />
        );
    },
);

Button.displayName = 'Button';

// ---- ButtonLink ----

type LinkOnlyProps = Pick<
    AnchorHTMLAttributes<HTMLAnchorElement>,
    'download' | 'href' | 'hrefLang' | 'media' | 'ping' | 'referrerPolicy' | 'rel' | 'target'
>;

export interface ButtonLinkProps extends Omit<HTMLAttributes<HTMLElement>, 'prefix'>, LinkOnlyProps, ButtonLook {
    /** A link cannot be disabled: this renders a disabled <button> instead, and so does `loading`. */
    disabled?: boolean;
    /** Opens in a new tab. */
    tab?: boolean;
    /** Puts an arrow after the text of a link that leaves the site, opens a tab, or downloads. */
    icon?: boolean;
}

/** An <a> with the look and the interaction states of a Button. */
export const ButtonLink = forwardRef<HTMLElement, ButtonLinkProps>(
    (
        {
            typeName = 'submit',
            disabled,
            tab,
            icon,
            href,
            download,
            rel = tab ? 'noopener' : undefined,
            target = tab ? '_blank' : undefined,
            ...props
        },
        ref,
    ) => {
        const { children, loading } = props;
        // A disabled Fieldset leaves it a link, one that ignores clicks.
        const isDisabled = useDisabled();
        const states = useButtonStates({ isDisabled });

        if (disabled || loading) {
            return <Button ref={ref as Ref<HTMLButtonElement>} {...props} disabled={disabled} typeName={typeName} />;
        }

        const leaves = href !== undefined && (tab || download || !href.startsWith('/'));
        const { look, rest } = splitLook({
            ...props,
            onClick: isDisabled ? undefined : props.onClick,
            children: icon && leaves ? <>{children}<ExternalSmall className={styles.linkIcon} /></> : children,
        });
        return (
            <a
                ref={ref as Ref<HTMLAnchorElement>}
                role="link"
                aria-disabled={isDisabled || undefined}
                href={href}
                download={download}
                rel={rel}
                target={target}
                {...look}
                {...mergeProps(states, rest)}
                /* `type` ikut dipasang walau ini <a>. Terukur di halaman Banner
                   live: tautan produksi membawa type="submit" persis seperti
                   tombolnya, sebab dua-duanya lewat komponen yang sama. */
                type={typeName}
            />
        );
    },
);

ButtonLink.displayName = 'ButtonLink';

// ---- CustomButton ----

/** Foreground / background / border override for a single interaction state. */
export interface CustomButtonColors {
    /** Text color. */
    foreground?: string;
    /** Background color. */
    background?: string;
    /** Border color. */
    border?: string;
}

export interface CustomButtonProps extends ButtonProps {
    /** Colors in the resting state. */
    normal?: CustomButtonColors;
    /** Colors while hovered. */
    hover?: CustomButtonColors;
    /** Colors while pressed. */
    active?: CustomButtonColors;
}

/**
 * A Button whose foreground / background / border can be overridden per
 * interaction state (production's custom-module; see `.custom` in
 * Button.module.css).
 */
export const CustomButton = forwardRef<HTMLButtonElement, CustomButtonProps>(
    ({ normal, hover, active, className, style, ...props }, ref) => (
        <Button
            ref={ref}
            {...props}
            className={cn(styles.custom, className)}
            data-custom-button=""
            style={
                {
                    ...style,
                    '--button-custom-fg': normal?.foreground,
                    '--button-custom-bg': normal?.background,
                    '--button-custom-border': normal?.border,
                    '--button-custom-fg-hover': hover?.foreground,
                    '--button-custom-bg-hover': hover?.background,
                    '--button-custom-border-hover': hover?.border,
                    '--button-custom-fg-active': active?.foreground,
                    '--button-custom-bg-active': active?.background,
                    '--button-custom-border-active': active?.border,
                } as CSSProperties
            }
        />
    ),
);

CustomButton.displayName = 'CustomButton';
