'use client';

import { forwardRef, useContext } from 'react';
import { MoreHorizontal, MoreVertical } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { DisabledContext } from '../../utils/disabled-context';
import { Menu, MenuButton, MenuContainer, type MenuButtonProps, type MenuProps } from '../Menu';
import styles from './DotsMenu.module.css';

export interface DotsMenuProps extends MenuProps {
    /** `false` keeps the menu open after an item was used. @default true */
    closeOnSelect?: boolean;
    disabled?: boolean;
    /** Size of the dots in pixels. @default 18 */
    iconSize?: number;
    /** `false` puts the dots above each other. @default true */
    horizontal?: boolean;
    /** Props of the button, for example an `aria-label` that names what the actions are for. */
    menuButtonProps?: MenuButtonProps;
    menuButtonClassName?: string;
}

/** Three dots that open a `Menu` with further actions. The children are its items. */
export const DotsMenu = forwardRef<HTMLUListElement, DotsMenuProps>(
    (
        {
            children,
            closeOnSelect,
            disabled,
            iconSize = 18,
            horizontal = true,
            menuButtonProps,
            menuButtonClassName,
            style,
            ...props
        },
        ref,
    ) => {
        const isDisabled = useContext(DisabledContext) || disabled;
        const Dots = horizontal ? MoreHorizontal : MoreVertical;
        return (
            <MenuContainer closeOnSelect={closeOnSelect} position="bottom-end">
                <MenuButton
                    className={cn(styles.button, menuButtonClassName)}
                    data-testid="legacy/dots-menu"
                    disabled={disabled}
                    shape="square"
                    size="small"
                    variant="tertiary"
                    {...menuButtonProps}
                >
                    <span className={cn(styles.dots, isDisabled && styles.disabled)} data-oxobz-dots-menu="">
                        <span className={styles.icon}>
                            <Dots size={iconSize} />
                        </span>
                    </span>
                </MenuButton>
                <Menu
                    ref={ref}
                    data-testid="legacy/dots-menu-list"
                    style={{ minWidth: 200, ...style }}
                    width="auto"
                    {...props}
                >
                    {children}
                </Menu>
            </MenuContainer>
        );
    },
);

DotsMenu.displayName = 'DotsMenu';
