'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Drawer } from '@base-ui/react';
import { cn } from '../../utils/cn';
import { useDialogContainer } from '../../utils/dialog-context';
import { useSight } from '../../utils/phase';
import { useScrollLock } from '../../utils/scroll-lock';
import { useLayoutEffect } from '../../utils/use-layout-effect';
import { Button } from '../Button';
import styles from './Calendar.module.css';

export interface CalendarDrawerProps {
    open: boolean;
    onClose: () => void;
    title: string;
    /** The periods list runs to the edges and carries a Done button; the dates do neither. */
    variant: 'dates' | 'periods';
    children: ReactNode;
}

/**
 * What the Calendar opens on a phone instead of a popover: production's Modal
 * in its drawer form, on Base UI. Swiping down, tapping outside and Escape
 * close it.
 *
 * `modal="trap-focus"` keeps the focus inside without Base UI's own scroll lock
 * and inner backdrop; the page is locked by `useScrollLock`, as in production.
 */
export function CalendarDrawer({ open, onClose, title, variant, children }: CalendarDrawerProps) {
    useScrollLock(open);
    const sheet = useDialogContainer(open);

    // Noted before the grid takes the focus, or closing would hand it back to a day that is gone.
    const opener = useRef<HTMLElement | null>(null);
    useLayoutEffect(() => {
        if (open) opener.current = document.activeElement as HTMLElement | null;
    }, [open]);

    return (
        <Drawer.Root
            modal="trap-focus"
            open={open}
            onOpenChange={(next) => {
                if (!next) onClose();
            }}
        >
            <Drawer.Portal container={sheet}>
                {/* In another drawer Base UI leaves it out, and a tap beside this one closes both. */}
                <Drawer.Backdrop className={styles.drawerBackdrop} forceRender />
                <Drawer.Viewport className={styles.drawerViewport}>
                    <Drawer.Popup
                        className={styles.drawer}
                        data-oxobz-modal=""
                        finalFocus={opener}
                        initialFocus
                    >
                        <div style={{ position: 'sticky', top: 0, zIndex: 10 }}>
                            <div className={styles.drawerFade} />
                        </div>
                        <Drawer.Title
                            render={
                                <h3
                                    className={cn(
                                        'text-heading-20',
                                        'oxobz-sr-only',
                                        styles.drawerTitle,
                                    )}
                                    data-oxobz-modal-title=""
                                />
                            }
                        >
                            {title}
                        </Drawer.Title>
                        <DrawerBody dates={variant === 'dates'}>{children}</DrawerBody>
                        {variant === 'periods' ? (
                            <footer className={styles.drawerActions} data-oxobz-modal-actions="">
                                <Button
                                    className={styles.drawerAction}
                                    data-oxobz-modal-action=""
                                    onClick={onClose}
                                    size="small"
                                    typeName="button"
                                    variant="secondary"
                                >
                                    Done
                                </Button>
                            </footer>
                        ) : null}
                    </Drawer.Popup>
                </Drawer.Viewport>
            </Drawer.Portal>
        </Drawer.Root>
    );
}

/** Its own component, so that the watcher starts once the drawer is in the page. */
function DrawerBody({ dates, children }: { dates: boolean; children: ReactNode }) {
    const end = useRef<HTMLDivElement>(null);
    const { phase } = useSight({ ref: end });
    // Not in the first render, so that the shadow glides in with the drawer.
    const [isMounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);

    return (
        <div
            className={cn(
                'text-copy-14',
                styles.drawerBody,
                dates && styles.drawerBodyDates,
                // Part of the content is still below the fold: the footer casts a shadow.
                isMounted && phase !== 'visible' && styles.drawerBodyCut,
            )}
            data-oxobz-modal-body=""
            style={{ '--modal-padding': dates ? '20px' : '0px' } as CSSProperties}
        >
            <div>{children}</div>
            <div aria-hidden="true" className={styles.drawerStart} />
            <div aria-hidden="true" className={styles.drawerEnd} ref={end} />
        </div>
    );
}
