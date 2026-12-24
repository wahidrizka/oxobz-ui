'use client';

import {
    forwardRef,
    useCallback,
    useRef,
    useState,
    type CSSProperties,
    type ElementType,
    type HTMLAttributes,
    type ReactNode,
} from 'react';
import { ChevronDown } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { Button, type ButtonLinkProps, type ButtonProps, type ButtonVariant } from '../Button';
import { Menu, MenuButton, MenuContainer, MenuItem, type MenuItemProps, type MenuProps } from '../Menu';
import styles from './SplitButton.module.css';

/** Geist leaves out the ones that destroy something, on purpose: they do not belong in a dropdown. */
export type SplitButtonVariant = Extract<ButtonVariant, 'default' | 'secondary'>;

/** The edge of the button that the menu lines up with. */
export type SplitButtonMenuAlignment = 'bottom-start' | 'bottom-end';

export interface SplitButtonProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
    /** Text of the main button. The first item of the menu should say the same. */
    children: ReactNode;
    /** Props of the main button. `size`, `variant` and `disabled` count for the arrow as well. */
    buttonProps?: Omit<ButtonProps, 'children' | 'variant'> &
        Pick<ButtonLinkProps, 'download' | 'href' | 'icon' | 'rel' | 'tab' | 'target'> & {
            variant?: SplitButtonVariant;
        };
    /** Component of the main button. `ButtonLink` makes it a link. @default Button */
    Component?: ElementType;
    /** Disables both buttons. */
    disabled?: boolean;
    /** What a screen reader calls the arrow, for example "More deploy options". */
    menuButtonLabel: string;
    /** The `SplitButtonMenuItem`s. */
    menuItems?: ReactNode;
    /** Props of the menu, for example its `width`. */
    menuProps?: Omit<MenuProps, 'children'>;
    /** `bottom-end` is for a button at the right edge of its container. @default 'bottom-start' */
    menuAlignment?: SplitButtonMenuAlignment;
}

function useWidth(): [number, (element: HTMLElement | null) => void] {
    const [width, setWidth] = useState(0);
    const observer = useRef<ResizeObserver | null>(null);
    const measure = useCallback((element: HTMLElement | null) => {
        observer.current?.disconnect();
        observer.current = null;
        if (!element) return;
        const update = () => setWidth(element.getBoundingClientRect().width);
        update();
        if (typeof ResizeObserver === 'undefined') return;
        observer.current = new ResizeObserver(update);
        observer.current.observe(element, { box: 'border-box' });
    }, []);
    return [width, measure];
}

/** A button for the usual action, joined to one that opens a menu of its variants. */
const SplitButton = forwardRef<HTMLDivElement, SplitButtonProps>(
    (
        {
            children,
            buttonProps,
            Component = Button,
            disabled = buttonProps?.disabled,
            menuButtonLabel,
            menuItems,
            menuProps,
            menuAlignment = 'bottom-start',
            className,
            style,
            ...rest
        },
        ref,
    ) => {
        const { size, variant } = buttonProps ?? {};
        const isSecondary = variant === 'secondary';
        const isStart = menuAlignment === 'bottom-start';
        // The menu hangs on the arrow, so this is how far it has to go back to start with the button.
        const [primaryWidth, measure] = useWidth();

        return (
            <div
                {...rest}
                ref={ref}
                className={cn(styles.split, className)}
                style={
                    {
                        '--divider-color': isSecondary ? 'var(--ds-gray-300)' : 'var(--ds-gray-alpha-900)',
                        ...style,
                    } as CSSProperties
                }
            >
                <Component
                    {...buttonProps}
                    ref={measure}
                    className={cn(styles.primary, buttonProps?.className)}
                    disabled={disabled}
                >
                    {children}
                </Component>
                <MenuContainer position={menuAlignment}>
                    <MenuButton
                        aria-label={menuButtonLabel}
                        className={cn(
                            styles.toggle,
                            size === 'small' && styles.small,
                            isSecondary && styles.secondary,
                        )}
                        disabled={disabled}
                        size={size}
                        variant={variant}
                    >
                        <ChevronDown />
                    </MenuButton>
                    <Menu
                        {...menuProps}
                        className={cn(styles.menu, isStart && styles.alignStart, menuProps?.className)}
                        style={
                            {
                                '--split-button-menu-offset': isStart ? `${-primaryWidth}px` : '0',
                                ...menuProps?.style,
                            } as CSSProperties
                        }
                    >
                        {menuItems}
                    </Menu>
                </MenuContainer>
            </div>
        );
    },
);
SplitButton.displayName = 'SplitButton';

export interface SplitButtonMenuItemProps {
    title: ReactNode;
    /** A line below the title that says what the action does. */
    description?: string;
    descriptionClassName?: string;
    /** Icon before the title. */
    icon?: ReactNode;
    /** Props of the `MenuItem`, for example `onClick` or `href`. */
    menuItemProps?: MenuItemProps;
}

/** An action in the menu of a `SplitButton`, with a line that explains it. */
const SplitButtonMenuItem = forwardRef<HTMLLIElement, SplitButtonMenuItemProps>(
    ({ title, description, descriptionClassName, icon, menuItemProps }, ref) => (
        <MenuItem
            {...menuItemProps}
            ref={ref}
            style={{ height: 'fit-content', padding: 8, ...menuItemProps?.style }}
        >
            <span className={styles.item}>
                <span className={styles.row}>
                    {icon}
                    <span className={styles.title}>{title}</span>
                </span>
                {description ? (
                    <span className={cn('text-copy-14', styles.description, descriptionClassName)}>{description}</span>
                ) : null}
            </span>
        </MenuItem>
    ),
);
SplitButtonMenuItem.displayName = 'SplitButtonMenuItem';

export { SplitButton, SplitButtonMenuItem };
