'use client';

import {
    createContext,
    forwardRef,
    useContext,
    useEffect,
    useId,
    useMemo,
    useRef,
    useState,
    type CSSProperties,
    type ElementType,
    type HTMLAttributes,
    type KeyboardEvent as ReactKeyboardEvent,
    type ReactNode,
    type RefObject,
} from 'react';
import { Drawer as BaseDrawer } from '@base-ui/react';
import { Portal } from '@radix-ui/react-portal';
import { mergeRefs } from 'react-aria';
import { cn } from '../../utils/cn';
import { useDialogContainer } from '../../utils/dialog-context';
import { useSight } from '../../utils/phase';
import { useScrollLock } from '../../utils/scroll-lock';
import { useHydrating } from '../../utils/use-hydrating';
import { useIsMobile } from '../../utils/use-is-mobile';
import { useLayoutEffect } from '../../utils/use-layout-effect';
import { Button, type ButtonProps } from '../Button';
import { findWayBack, FocusTrap, rememberOpener } from './FocusTrap';
import { InModalContext } from './in-modal-context';
import { isOverModal, isUnderModal, pushModal } from './layers';
import styles from './Modal.module.css';

/*
 * Port of production's Modal, read from the live bundle of vercel.com/geist/modal on 24 Dec 2026
 * (modules 43074, 979565, 37616, 720307, 967237, 126355 and 933013; the inset is in the page's
 * own chunk).
 */

interface ModalContextValue {
    /** On a phone the Modal is a sheet at the bottom, which names itself after its title. */
    isSheet: boolean;
    setTitleId: (id: string | undefined) => void;
}

const ModalContext = createContext<ModalContextValue | null>(null);

/* ------------------------------------------------------------------ */
/*  Modal                                                              */
/* ------------------------------------------------------------------ */

export interface ModalProps extends HTMLAttributes<HTMLDivElement> {
    /** Whether the Modal is open. */
    active: boolean;
    /** The visitor wants to leave: a press beside the dialog, Escape, or a swipe down on a phone. */
    onClickOutside?: (event: Event) => void;
    /** Called once the Modal has disappeared. */
    onAnimationDone?: () => void;
    /** Enter was pressed while the dialog is open. Not on a phone. */
    onEnterKeyPress?: (event: KeyboardEvent) => void;
    /** Keeps the header and the actions in sight while the body scrolls. */
    sticky?: boolean;
    /** What gets the focus on opening. By default the first field or button that is not a `ModalAction`. */
    initialFocusRef?: RefObject<HTMLElement | null>;
    /** Leaves the focus to the content of the dialog. */
    disableFocusTrap?: boolean;
    /** Width of the dialog. A number is pixels. The sheet on a phone fills the screen. @default 540 */
    width?: number | string;
    /** Style of the dialog. The sheet on a phone does not take it. */
    style?: CSSProperties;
    /** Lets content, for example a list, stick out of the dialog. */
    allowOverflow?: boolean;
    /** How long to wait before the dialog appears and before it leaves the page, in ms. */
    activeRenderDelay?: number;
    /** `false` keeps the dialog on a phone as well. @default true */
    drawer?: boolean;
    /** Height of the sheet on a phone: pixels, `expand` for nearly all of the screen, `max` for all of it. */
    drawerHeight?: number | 'expand' | 'max';
    /** `false` cuts off what does not fit in the sheet. @default true */
    drawerVerticalScroll?: boolean;
    /** Class for the sheet on a phone, next to `className`. */
    drawerClassname?: string;
    /** On a phone, a press beside the sheet leaves it open. */
    enableSkip?: boolean;
    /** Class for the layer that holds the dialog in the middle of the screen. */
    overlayClassname?: string;
    /** Class for the tint over the page. */
    overlayBackdropClassname?: string;
    /** Element to render the Modal into, instead of `<body>` or the modal Sheet around it. */
    containerRef?: RefObject<HTMLElement | null>;
    /** Element in which a press beside the dialog closes it, instead of the whole page. */
    root?: HTMLElement;
    children?: ReactNode;
}

/** Fades in once the dialog is in the page, and stays there until it has faded out. */
function usePresence(active: boolean, delay: number | undefined, onGone: (() => void) | undefined) {
    const [mounted, setMounted] = useState(active);
    const [visible, setVisible] = useState(false);
    const openedAt = useRef<number | null>(null);
    const latest = useRef({ delay, onGone });
    useEffect(() => {
        latest.current = { delay, onGone };
    });

    useEffect(() => {
        const { delay: wait } = latest.current;
        if (active) {
            openedAt.current = Date.now();
            setMounted(true);
            const show = () => setVisible(true);
            if (!wait && 'requestIdleCallback' in window) {
                const idle = window.requestIdleCallback(show, { timeout: 100 });
                return () => window.cancelIdleCallback(idle);
            }
            const timer = setTimeout(show, wait || 1);
            return () => clearTimeout(timer);
        }
        if (openedAt.current === null) return undefined;
        setVisible(false);
        // Closed on its way in, it needs no longer to go than it had to come.
        const wasOpen = Date.now() - openedAt.current;
        const timer = setTimeout(
            () => {
                openedAt.current = null;
                setMounted(false);
                latest.current.onGone?.();
            },
            wait && wasOpen < wait ? 0 : Math.min(wasOpen, wait || 350),
        );
        return () => clearTimeout(timer);
    }, [active]);

    return { mounted, visible };
}

/** What has the focus when the Modal is asked to open. A field with `autoFocus` takes it before any effect runs. */
function useOpener(active: boolean) {
    const opener = useRef<Element | null>(null);
    const wasActive = useRef(false);
    if (active !== wasActive.current && typeof document !== 'undefined') {
        wasActive.current = active;
        if (active) opener.current = document.activeElement;
    }
    return opener;
}

/** Something that opens over the dialog and closes by itself: a press on it is not one beside the dialog. */
const NOT_BESIDE = '[role="menu"], [role="listbox"], [role="dialog"], [data-oxobz-toast]';
/**
 * Production takes every expanded element, and beside an open Collapse Escape does nothing. The field of cmdk
 * calls itself expanded at all times: there the state of the popover around it tells.
 */
const OPEN_TRIGGER = '[aria-expanded="true"]:is([aria-haspopup], [role="combobox"]):not([data-state="closed"])';

/**
 * A dialog that keeps the visitor until it is answered or dismissed. On a phone it is a sheet
 * that comes up from the bottom and can be swiped away.
 */
const ModalRoot = forwardRef<HTMLDivElement, ModalProps>(
    (
        {
            active,
            onClickOutside,
            onAnimationDone,
            onEnterKeyPress,
            sticky = false,
            initialFocusRef,
            disableFocusTrap = false,
            width = 540,
            allowOverflow = false,
            activeRenderDelay,
            drawer = true,
            drawerHeight,
            drawerVerticalScroll = true,
            drawerClassname,
            enableSkip,
            overlayClassname,
            overlayBackdropClassname,
            containerRef,
            root,
            className,
            style,
            children,
            ...rest
        },
        ref,
    ) => {
        const isSheet = useIsMobile() && drawer;
        const isHydrating = useHydrating();
        const container = useDialogContainer(active);
        const dialogRef = useRef<HTMLDivElement | null>(null);
        const opener = useOpener(active);
        const setDialogRef = useMemo(
            () =>
                mergeRefs<HTMLDivElement>(ref, dialogRef, (element) => {
                    if (element) rememberOpener(element, opener.current);
                }),
            [ref, opener],
        );
        const overlayRef = useRef<HTMLDivElement>(null);
        const [titleId, setTitleId] = useState<string>();
        const { mounted, visible } = usePresence(active, activeRenderDelay, isSheet ? undefined : onAnimationDone);

        // Escape gives the focus back at once, everything else once the dialog has faded out.
        const [isEscaping, setIsEscaping] = useState(false);
        useEffect(() => {
            if (active) setIsEscaping(false);
        }, [active, isEscaping]);

        useScrollLock(isSheet ? active : mounted, false);

        useLayoutEffect(() => (active ? pushModal(dialogRef) : undefined), [active]);

        /*
         * Looked up on the way down of a key: whatever is open in the dialog closes before the key
         * comes back up, and would take the dialog with it. A Sheet around the dialog has already
         * prevented the default by then, to stay open itself.
         */
        const before = useRef({ hasOpenLayer: false, isPrevented: false });
        const isUsed = (event: Event) => event.defaultPrevented && !before.current.isPrevented;

        /** `isOwn` is false for a key in something that was opened from the dialog. */
        const handleKey = (event: KeyboardEvent | ReactKeyboardEvent, isOwn = true) => {
            const native = 'nativeEvent' in event ? event.nativeEvent : event;
            // 229: the key belongs to a word that is being put together, in Japanese for example.
            if (!visible || native.keyCode === 229 || isUnderModal(dialogRef)) return;
            const isAnswered = isUsed(native);
            if (event.key === 'Enter' && isOwn && !isAnswered) onEnterKeyPress?.(native);
            if (event.key !== 'Escape' || (!isAnswered && (!isOwn || before.current.hasOpenLayer))) return;
            // A Drawer below would close as well, and take the dialog with it.
            event.stopPropagation();
            if (isAnswered) return;
            setIsEscaping(true);
            onClickOutside?.(native);
        };

        const latest = useRef({ onClickOutside, handleKey });
        useEffect(() => {
            latest.current = { onClickOutside, handleKey };
        });

        useEffect(() => {
            if (!visible) return undefined;
            const onPointerDown = (event: PointerEvent) => {
                const dialog = dialogRef.current;
                const target = event.target;
                if (!dialog || !(target instanceof Element) || dialog.contains(target) || isUnderModal(dialogRef)) return;
                // The tint of a Drawer or a Sheet over the dialog belongs to that one, which has the focus.
                const isOther = target.closest(NOT_BESIDE) || isOverModal(document.activeElement, dialog);
                if (isOther && !overlayRef.current?.contains(target)) return;
                // Something else may lie over the dialog, such as the list of a password manager.
                const box = dialog.getBoundingClientRect();
                const isOver =
                    box.width > 0 &&
                    event.clientX >= box.left &&
                    event.clientX <= box.right &&
                    event.clientY >= box.top &&
                    event.clientY <= box.bottom;
                if (!isOver) latest.current.onClickOutside?.(event);
            };

            const onKeyDown = (event: KeyboardEvent) => {
                const dialog = dialogRef.current;
                const target = event.target;
                if (!dialog || !(target instanceof Element)) return;
                before.current = {
                    hasOpenLayer: dialog.querySelector(OPEN_TRIGGER) !== null,
                    isPrevented: event.defaultPrevented,
                };
                // From the page, where the focus lands when a button in the dialog goes away.
                const isLost = !overlayRef.current?.contains(target) && !isOverModal(target, dialog);
                if (isLost && !isSheet) latest.current.handleKey(event);
            };

            const area = root ?? document;
            if (!isSheet) area.addEventListener('pointerdown', onPointerDown as EventListener);
            document.addEventListener('keydown', onKeyDown, true);
            return () => {
                area.removeEventListener('pointerdown', onPointerDown as EventListener);
                document.removeEventListener('keydown', onKeyDown, true);
            };
        }, [visible, isSheet, root]);

        // Again, for an element that came later or a dialog without the trap.
        useEffect(() => {
            if (visible && !isSheet) initialFocusRef?.current?.focus();
        }, [visible, isSheet, initialFocusRef]);

        const context = useMemo(() => ({ isSheet, setTitleId }), [isSheet]);
        const content = (
            <InModalContext.Provider value={true}>
                <ModalContext.Provider value={context}>{children}</ModalContext.Provider>
            </InModalContext.Provider>
        );

        if (isSheet) {
            return (
                <BaseDrawer.Root
                    disablePointerDismissal={enableSkip}
                    modal="trap-focus"
                    onOpenChange={(open, { event, reason }) => {
                        if (!open && !(reason === 'escape-key' && isUsed(event))) onClickOutside?.(event);
                    }}
                    onOpenChangeComplete={(open) => {
                        if (!open) onAnimationDone?.();
                    }}
                    open={active}
                >
                    <BaseDrawer.Portal container={containerRef?.current ?? container}>
                        {/* In another one Base UI leaves it out, and a tap beside this sheet closes both. */}
                        <BaseDrawer.Backdrop
                            className={cn(styles.sheetBackdrop, overlayBackdropClassname)}
                            forceRender
                        />
                        <BaseDrawer.Viewport className={cn(styles.sheetViewport, overlayClassname)}>
                            <BaseDrawer.Popup
                                {...rest}
                                ref={setDialogRef}
                                className={cn(
                                    styles.sheet,
                                    !drawerVerticalScroll && styles.noScroll,
                                    sticky && styles.sticky,
                                    className,
                                    drawerClassname,
                                )}
                                data-oxobz-modal=""
                                finalFocus={() =>
                                    findWayBack(dialogRef.current) ??
                                    dialogRef.current?.contains(document.activeElement)
                                }
                                initialFocus={initialFocusRef ?? true}
                                style={
                                    drawerHeight === 'max'
                                        ? { height: '100dvh', maxHeight: '100dvh' }
                                        : { height: drawerHeight === 'expand' ? '90dvh' : drawerHeight }
                                }
                            >
                                <div style={{ position: 'sticky', top: 0, zIndex: 10 }}>
                                    <div className={sticky ? styles.hidden : styles.fade} />
                                </div>
                                {content}
                            </BaseDrawer.Popup>
                        </BaseDrawer.Viewport>
                    </BaseDrawer.Portal>
                </BaseDrawer.Root>
            );
        }

        if (!mounted) return null;

        const dialog = (
            <div
                /* Production leaves the dialog without a name. */
                aria-labelledby={titleId}
                {...rest}
                ref={setDialogRef}
                aria-modal="true"
                className={cn(
                    styles.modal,
                    sticky && styles.sticky,
                    allowOverflow && styles.allowOverflow,
                    className,
                )}
                data-oxobz-modal=""
                role="dialog"
                style={{
                    width,
                    opacity: visible ? 1 : 0,
                    transform: visible ? 'scale(1)' : 'scale(var(--ds-motion-overlay-scale))',
                    ...style,
                }}
            >
                {content}
            </div>
        );

        return (
            /* Naming <body> puts an open Modal into the page at once, but a page from the server has no portal yet. */
            <Portal container={containerRef?.current ?? container ?? (isHydrating ? undefined : document.body)}>
                <div className={cn(styles.backdrop, visible && styles.active, overlayBackdropClassname)} />
                <div
                    ref={overlayRef}
                    className={cn(styles.overlay, overlayClassname)}
                    onKeyDown={(event) => handleKey(event, event.currentTarget.contains(event.target as Node))}
                >
                    {disableFocusTrap ? (
                        dialog
                    ) : (
                        <FocusTrap
                            dialogRef={dialogRef}
                            initialFocusRef={initialFocusRef}
                            isActive={active || !isEscaping}
                        >
                            {dialog}
                        </FocusTrap>
                    )}
                </div>
            </Portal>
        );
    },
);
ModalRoot.displayName = 'Modal';

/* ------------------------------------------------------------------ */
/*  Body and inset                                                     */
/* ------------------------------------------------------------------ */

export interface ModalBodyProps extends HTMLAttributes<HTMLDivElement> {
    /** Space around the content. A number is pixels; at the top it is always 20px, or none with `0`. @default 20 */
    padding?: number | string;
    children?: ReactNode;
}

/** The content of the dialog, which scrolls when it is long. */
const ModalBody = forwardRef<HTMLDivElement, ModalBodyProps>(
    ({ padding = 20, className, style, children, ...rest }, ref) => {
        const topRef = useRef<HTMLDivElement>(null);
        const bottomRef = useRef<HTMLDivElement>(null);
        const { phase: top } = useSight({ ref: topRef });
        const { phase: bottom } = useSight({ ref: bottomRef });
        // Not in the first frame, before anything has been measured.
        const [isReady, setIsReady] = useState(false);
        useEffect(() => setIsReady(true), []);

        return (
            <div
                {...rest}
                ref={ref}
                className={cn(
                    'text-copy-14',
                    styles.body,
                    padding && styles.padded,
                    isReady && bottom !== 'visible' && styles.hasMoreBelow,
                    isReady && top !== 'visible' && styles.hasMoreAbove,
                    className,
                )}
                data-oxobz-modal-body=""
                style={
                    {
                        '--modal-padding': typeof padding === 'number' ? `${padding}px` : padding,
                        ...style,
                    } as CSSProperties
                }
            >
                <div>{children}</div>
                <div ref={topRef} aria-hidden="true" className={styles.topEdge} />
                <div ref={bottomRef} aria-hidden="true" className={styles.bottomEdge} />
            </div>
        );
    },
);
ModalBody.displayName = 'ModalBody';

export interface ModalInsetProps extends HTMLAttributes<HTMLDivElement> {
    /** For an inset that ends the body: it reaches down to the actions. */
    last?: boolean;
    children?: ReactNode;
}

/** A grey band in the body, from edge to edge. */
const ModalInset = forwardRef<HTMLDivElement, ModalInsetProps>(({ last, className, children, ...rest }, ref) => (
    <div {...rest} ref={ref} className={cn(styles.inset, last && styles.last, className)} data-oxobz-modal-inset="">
        {children}
    </div>
));
ModalInset.displayName = 'ModalInset';

/* ------------------------------------------------------------------ */
/*  Header                                                             */
/* ------------------------------------------------------------------ */

export interface ModalHeaderProps extends HTMLAttributes<HTMLElement> {
    children?: ReactNode;
}

/** Holds the title and the subtitle. */
const ModalHeader = forwardRef<HTMLElement, ModalHeaderProps>(({ className, children, ...rest }, ref) => (
    <header {...rest} ref={ref} className={cn(styles.header, className)} data-oxobz-modal-header="">
        {children}
    </header>
));
ModalHeader.displayName = 'ModalHeader';

export interface ModalTitleProps extends HTMLAttributes<HTMLHeadingElement> {
    /** Centers the text. */
    center?: boolean;
    children?: ReactNode;
}

/** Names the action, for example "Create Token". */
const ModalTitle = forwardRef<HTMLHeadingElement, ModalTitleProps>(
    ({ center = false, id, className, children, ...rest }, ref) => {
        const { isSheet, setTitleId } = useContext(ModalContext) ?? {};
        const reactId = useId();
        const titleId = id ?? reactId;
        useEffect(() => {
            setTitleId?.(titleId);
            return () => setTitleId?.(undefined);
        }, [setTitleId, titleId]);

        const heading = (
            <h3
                {...rest}
                ref={ref}
                className={cn('text-heading-20', styles.title, center && styles.center, className)}
                data-oxobz-modal-title=""
                id={titleId}
            >
                {children}
            </h3>
        );
        return isSheet ? <BaseDrawer.Title id={titleId} render={heading} /> : heading;
    },
);
ModalTitle.displayName = 'ModalTitle';

export interface ModalSubtitleProps extends HTMLAttributes<HTMLDivElement> {
    children?: ReactNode;
}

/** One sentence below the title that says what happens next. */
const ModalSubtitle = forwardRef<HTMLDivElement, ModalSubtitleProps>(({ className, children, ...rest }, ref) => {
    const isSheet = useContext(ModalContext)?.isSheet;
    const text = (
        <div
            {...rest}
            ref={ref}
            className={cn('text-copy-14', styles.subtitle, className)}
            data-oxobz-modal-subtitle=""
        >
            {children}
        </div>
    );
    return isSheet ? <BaseDrawer.Description id={rest.id} render={text} /> : text;
});
ModalSubtitle.displayName = 'ModalSubtitle';

/* ------------------------------------------------------------------ */
/*  Actions                                                            */
/* ------------------------------------------------------------------ */

export interface ModalActionsProps extends HTMLAttributes<HTMLElement> {
    /** @default 'footer' */
    as?: ElementType;
    children?: ReactNode;
}

/** The row of buttons at the bottom. Put two of them in a `<div>` to keep them together. */
const ModalActions = forwardRef<HTMLElement, ModalActionsProps>(
    ({ as: Tag = 'footer', className, children, ...rest }, ref) => (
        <Tag {...rest} ref={ref} className={cn(styles.actions, className)} data-oxobz-modal-actions="">
            {children}
        </Tag>
    ),
);
ModalActions.displayName = 'ModalActions';

export interface ModalActionProps extends Omit<ButtonProps, 'typeName'> {
    /** Fills the row, for a Modal with a single button. */
    fullWidth?: boolean;
    /** `submit` sends the form around it. @default 'button' */
    buttonType?: ButtonProps['typeName'];
}

/** A `Button` at the bottom of a Modal. */
const ModalAction = forwardRef<HTMLButtonElement, ModalActionProps>(
    (
        {
            fullWidth = false,
            variant = fullWidth ? 'secondary' : 'default',
            buttonType = 'button',
            size = 'small',
            className,
            ...rest
        },
        ref,
    ) => (
        <Button
            {...rest}
            ref={ref}
            className={cn(fullWidth && styles.fullWidth, className)}
            data-oxobz-modal-action=""
            size={size}
            typeName={buttonType}
            variant={variant}
        />
    ),
);
ModalAction.displayName = 'ModalAction';

const Modal = Object.assign(ModalRoot, {
    Body: ModalBody,
    Header: ModalHeader,
    Title: ModalTitle,
    Subtitle: ModalSubtitle,
    Inset: ModalInset,
    Actions: ModalActions,
    Action: ModalAction,
});

export { Modal, ModalBody, ModalHeader, ModalTitle, ModalSubtitle, ModalInset, ModalActions, ModalAction };
