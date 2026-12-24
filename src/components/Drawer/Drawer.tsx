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
import { useDialogContainer } from '../../utils/dialog-context';
import { useScrollLock } from '../../utils/scroll-lock';
import { InModalContext } from '../Modal/in-modal-context';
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
    /** Stack above a modal. Detected on its own inside a `Modal`, a modal `Sheet` and another drawer. */
    nested?: boolean;
    /** Where the drawer is mounted. Default `document.body` or, in a modal `Sheet`, the sheet. */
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
 * - What the on-screen keyboard covers, if over 50px, becomes padding of the
 *   viewport. The panel is fixed to the bottom and stays there all the same.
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
    ...name
}: DrawerProps) {
    const popupRef = useRef<HTMLDivElement>(null);
    const opening = useRef(false);
    const isInDrawer = useContext(InsideDrawer);
    const isInModal = useContext(InModalContext);
    // A modal Sheet keeps the focus and the clicks to itself. On Geist that shuts out this drawer as well.
    const sheet = useDialogContainer(show);
    const [keyboard, setKeyboard] = useState(0);
    const wasPrevented = useRef(false);
    const isNested = nested ?? (isInDrawer || isInModal || Boolean(sheet));

    useScrollLock(show);

    useEffect(() => {
        if (show) opening.current = true;
    }, [show]);

    // On the way down of a key, before anything in the drawer answers it. A Sheet around the drawer has
    // prevented the Escape key by then, to stay open itself.
    useEffect(() => {
        if (!show) return;
        const note = (event: KeyboardEvent) => {
            wasPrevented.current = event.defaultPrevented;
        };
        document.addEventListener('keydown', note, true);
        return () => document.removeEventListener('keydown', note, true);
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
            onOpenChange={(open, { event, reason }) => {
                // On Geist the Escape key that closes a Calendar in the drawer closes the drawer as well.
                const isAnswered = reason === 'escape-key' && event.defaultPrevented && !wasPrevented.current;
                if (!open && !opening.current && !isAnswered) onDismiss();
            }}
            onOpenChangeComplete={(open) => {
                if (open) opening.current = false;
                else onAnimationDone?.();
            }}
        >
            <BaseDrawer.Portal container={container ?? sheet}>
                {/* Inside another one Base UI leaves it out, and a tap beside this drawer closes both. */}
                <BaseDrawer.Backdrop className={cn(styles.backdrop, isNested && styles.nested)} forceRender />
                <BaseDrawer.Viewport
                    className={cn(styles.viewport, isNested && styles.nested)}
                    style={{ paddingBottom: keyboard || undefined }}
                >
                    <BaseDrawer.Popup
                        /* Only what is given: an `undefined` would take the name away that a Title in it gives. */
                        {...name}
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
