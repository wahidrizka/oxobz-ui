'use client';

import {
    createContext,
    forwardRef,
    useContext,
    useMemo,
    useRef,
    useState,
    type ElementType,
    type HTMLAttributes,
    type ReactNode,
} from 'react';
import * as Radix from '@radix-ui/react-context-menu';
import { cn } from '../../utils/cn';
import { menuOrigins } from '../../utils/dialog-context';
import { toasts } from '../Toast';
import styles from './ContextMenu.module.css';

/** The link that was right clicked, for which the menu offers what the browser's own would. */
const LinkContext = createContext<{ href: string | null; setHref: (href: string | null) => void }>({
    href: null,
    setHref: () => {},
});

function linkAt(target: EventTarget): string | null {
    const link = target instanceof Element ? target.closest<HTMLAnchorElement>('a[href]') : null;
    if (!(link instanceof HTMLAnchorElement)) return null;
    const written = link.getAttribute('href');
    return written && written !== '#' ? link.href : null;
}

export interface ContextMenuProps {
    children?: ReactNode;
    onOpenChange?: (open: boolean) => void;
}

/** A menu that opens where the visitor right clicks, or presses for long on a touch screen. */
export function ContextMenu({ children, onOpenChange }: ContextMenuProps) {
    const [href, setHref] = useState<string | null>(null);
    const link = useMemo(() => ({ href, setHref }), [href]);
    return (
        <LinkContext.Provider value={link}>
            <Radix.Root
                onOpenChange={(open) => {
                    if (!open) setHref(null);
                    onOpenChange?.(open);
                }}
            >
                {children}
            </Radix.Root>
        </LinkContext.Provider>
    );
}

export interface ContextMenuTriggerProps extends HTMLAttributes<HTMLSpanElement> {
    /** Leaves the right click to the browser. */
    disabled?: boolean;
}

/** The area with the menu. Two right clicks in a row bring up the browser's own menu. */
export const ContextMenuTrigger = forwardRef<HTMLSpanElement, ContextMenuTriggerProps>(
    ({ onContextMenu, onContextMenuCapture, ...props }, ref) => {
        const { setHref } = useContext(LinkContext);
        const lastClick = useRef<number | null>(null);
        return (
            <Radix.Trigger
                {...props}
                ref={ref}
                onContextMenu={(event) => {
                    setHref(linkAt(event.target));
                    onContextMenu?.(event);
                }}
                onContextMenuCapture={(event) => {
                    onContextMenuCapture?.(event);
                    if (event.defaultPrevented || event.isPropagationStopped() || event.button !== 2) return;
                    const isSecond = lastClick.current !== null && event.timeStamp - lastClick.current <= 500;
                    lastClick.current = isSecond ? null : event.timeStamp;
                    if (isSecond) event.stopPropagation();
                }}
            />
        );
    },
);
ContextMenuTrigger.displayName = 'ContextMenuTrigger';

export interface ContextMenuItemProps {
    children?: ReactNode;
    /** Handed to `onClick`. */
    value?: string;
    /** Runs with `value` when the item is chosen. */
    onClick?: (value?: string) => void;
    /** Makes the item a link. */
    href?: string;
    target?: string;
    /** Before the text, for example an icon. */
    prefix?: ReactNode;
    /** At the end of the row. */
    suffix?: ReactNode;
    disabled?: boolean;
    className?: string;
}

export const ContextMenuItem = forwardRef<HTMLElement, ContextMenuItemProps>(
    ({ children, value, onClick, href, target, prefix, suffix, disabled, className }, ref) => {
        const Row = (href ? 'a' : 'div') as ElementType;
        return (
            <Radix.Item asChild disabled={disabled}>
                <Row
                    ref={ref}
                    className={cn(styles.item, className)}
                    onClick={() => onClick?.(value)}
                    {...(href ? { href, target } : {})}
                >
                    {prefix ? <span className={styles.prefix}>{prefix}</span> : null}
                    {children}
                    {suffix ? <span className={styles.suffix}>{suffix}</span> : null}
                </Row>
            </Radix.Item>
        );
    },
);
ContextMenuItem.displayName = 'ContextMenuItem';

export interface ContextMenuContentProps extends HTMLAttributes<HTMLDivElement> {
    /** Width of the menu; on phones it fills the screen. @default 160 */
    width?: number | string;
    /** Room to keep to the edges of the window. */
    collisionPadding?: number;
}

/** Holds the items. On a link, "Open in New Tab" and "Copy Link Address" come first. */
export const ContextMenuContent = forwardRef<HTMLDivElement, ContextMenuContentProps>(
    ({ children, width, className, onFocus, ...props }, ref) => {
        const { href } = useContext(LinkContext);
        const copyAddress = async () => {
            // A page over http has no clipboard at all: production says nothing there.
            try {
                await navigator.clipboard.writeText(href ?? '');
                toasts.message('Copied');
            } catch {
                toasts.error('Failed to copy to clipboard');
            }
        };
        return (
            <Radix.Portal>
                <Radix.Content
                    ref={ref}
                    style={{ width: width || 160 }}
                    {...props}
                    className={cn(styles.menu, className)}
                    onFocus={(event) => {
                        onFocus?.(event);
                        const { currentTarget: menu, relatedTarget: origin } = event;
                        if (origin && !menu.contains(origin)) menuOrigins.set(menu, origin);
                    }}
                    onCloseAutoFocus={(event) => {
                        // An item has opened a dialog that has the focus by now. Production takes it from there.
                        if (document.activeElement !== document.body) event.preventDefault();
                    }}
                >
                    {href ? (
                        <>
                            <ContextMenuItem href={href} target="_blank">
                                Open in New Tab
                            </ContextMenuItem>
                            <ContextMenuItem onClick={copyAddress}>Copy Link Address</ContextMenuItem>
                            {children ? <Radix.Separator className={styles.divider} /> : null}
                        </>
                    ) : null}
                    {children}
                </Radix.Content>
            </Radix.Portal>
        );
    },
);
ContextMenuContent.displayName = 'ContextMenuContent';
