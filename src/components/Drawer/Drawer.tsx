'use client';

import {
    createContext,
    useContext,
    useEffect,
    useRef,
    useState,
    type AriaAttributes,
    type CSSProperties,
    type ReactNode,
} from 'react';
import { Drawer as BaseDrawer } from '@base-ui/react';
import { cn } from '../../utils/cn';
import { useScrollLock } from '../../utils/scroll-lock';
import styles from './Drawer.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface DrawerProps extends Pick<AriaAttributes, 'aria-label' | 'aria-labelledby'> {
    /** Whether the drawer is open. */
    show?: boolean;
    /** Called when the user dismisses it: tap outside, swipe down or Escape. */
    onDismiss: () => void;
    /** Called once the closing animation has finished. */
    onAnimationDone?: () => void;
    /** A number is pixels, `'max'` fills the screen, other strings are CSS. Default `auto`. */
    height?: CSSProperties['height'] | 'max';
    /** Scroll the content inside the drawer. Default `true`. */
    verticalScroll?: boolean;
    /** Called with the drawer element while its content scrolls. */
    onScroll?: (element: HTMLDivElement) => void;
    /** Scrolls back to the top whenever this value changes. */
    resetScroll?: unknown;
    /** Stack above a modal. Detected on its own inside another drawer. */
    nested?: boolean;
    /** Where the drawer is mounted. Default `document.body`. */
    container?: HTMLElement | null;
    className?: string;
    children?: ReactNode;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

const InsideDrawer = createContext(false);

/**
 * Bottom sheet for small viewports, on Base UI's Drawer like production.
 *
 * Behaviour, as in production:
 * - `modal="trap-focus"`: focus is trapped, but Base UI adds neither its own
 *   inner backdrop nor its scroll lock; the page is locked by `useScrollLock`.
 * - A dismissal that arrives before the opening animation has finished is
 *   ignored, so the tap that opened the drawer cannot close it again.
 * - The on-screen keyboard pushes the drawer up once it covers over 50px.
 */
function Drawer({
    show = false,
    onDismiss,
    onAnimationDone,
    height = 'auto',
    verticalScroll = true,
    onScroll,
    resetScroll,
    nested,
    container,
    className,
    children,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
}: DrawerProps) {
    const popupRef = useRef<HTMLDivElement>(null);
    const opening = useRef(false);
    const insideDrawer = useContext(InsideDrawer);
    const [keyboard, setKeyboard] = useState(0);
    const isNested = nested ?? insideDrawer;

    useScrollLock(show);

    useEffect(() => {
        if (show) opening.current = true;
    }, [show]);

    useEffect(() => {
        if (show && popupRef.current) popupRef.current.scrollTop = 0;
    }, [show, resetScroll]);

    useEffect(() => {
        const viewport = window.visualViewport;
        if (!show || !viewport) return;
        const update = () => {
            const covered = window.innerHeight - viewport.height - viewport.offsetTop;
            setKeyboard(covered > 50 ? covered : 0);
        };
        update();
        viewport.addEventListener('resize', update);
        viewport.addEventListener('scroll', update);
        return () => {
            setKeyboard(0);
            viewport.removeEventListener('resize', update);
            viewport.removeEventListener('scroll', update);
        };
    }, [show]);

    return (
        <BaseDrawer.Root
            modal="trap-focus"
            open={show}
            onOpenChange={(open) => {
                if (!open && !opening.current) onDismiss();
            }}
            onOpenChangeComplete={(open) => {
                if (open) opening.current = false;
                else onAnimationDone?.();
            }}
        >
            <BaseDrawer.Portal container={container}>
                <BaseDrawer.Backdrop className={cn(styles.backdrop, isNested && styles.nested)} />
                <BaseDrawer.Viewport
                    className={cn(styles.viewport, isNested && styles.nested)}
                    style={{ paddingBottom: keyboard || undefined }}
                >
                    <BaseDrawer.Popup
                        aria-label={ariaLabel}
                        aria-labelledby={ariaLabelledBy}
                        ref={popupRef}
                        className={cn(styles.popup, verticalScroll && styles.scroll, className)}
                        onScroll={() => {
                            if (popupRef.current) onScroll?.(popupRef.current);
                        }}
                        render={<BaseDrawer.Content />}
                        style={height === 'max' ? { height: '100dvh', maxHeight: '100dvh' } : { height }}
                    >
                        <InsideDrawer.Provider value={true}>{children}</InsideDrawer.Provider>
                    </BaseDrawer.Popup>
                </BaseDrawer.Viewport>
            </BaseDrawer.Portal>
        </BaseDrawer.Root>
    );
}

export { Drawer };
