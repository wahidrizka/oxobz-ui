'use client';

import {
    createContext,
    forwardRef,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ComponentPropsWithoutRef,
    type HTMLAttributes,
    type RefObject,
} from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { cn } from '../../utils/cn';
import { DialogContext, takeInDialogs } from '../../utils/dialog-context';
import { openerOf } from '../../utils/opener';
import { useLayoutEffect } from '../../utils/use-layout-effect';
import { InModalContext } from '../Modal/in-modal-context';
import { isOpenModal } from '../Modal/layers';
import styles from './Sheet.module.css';

export type SheetSide = 'top' | 'right' | 'bottom' | 'left';
export type SheetVariant = 'inset' | 'edge';

const SheetContext = createContext<{
    isModal: boolean;
    isOpen: boolean;
    /** Opened while a Modal was open, which the page renders beside it. */
    isOverModal: boolean;
    /** What had the focus when the sheet was opened. */
    openerRef: RefObject<HTMLElement | null> | null;
}>({ isModal: false, isOpen: false, isOverModal: false, openerRef: null });

/** What has the focus or, for an item of a menu, which goes at once, what had it before that menu. */
function getOpener(): HTMLElement | null {
    const opener = openerOf(document.activeElement);
    return opener instanceof HTMLElement && opener !== document.body ? opener : null;
}

export interface SheetProps extends Dialog.DialogProps {
    /**
     * Takes the page over: a backdrop, no clicks or focus outside, and a click there
     * closes the sheet. Without it the page stays in use beside the sheet.
     * @default false
     */
    modal?: boolean;
}

/** A panel that comes in from an edge of the screen, for details beside the page. */
export function Sheet({ modal = false, open, defaultOpen = false, onOpenChange, ...props }: SheetProps) {
    const [isOpenByItself, setIsOpenByItself] = useState(defaultOpen);
    const isOpen = open ?? isOpenByItself;
    // While rendering: a field with `autoFocus` has the focus before any effect runs.
    const openerRef = useRef<HTMLElement | null>(null);
    const modalsRef = useRef<Element[]>([]);
    const wasOpen = useRef(false);
    if (isOpen && !wasOpen.current && typeof document !== 'undefined') {
        openerRef.current = getOpener();
        modalsRef.current = Array.from(document.querySelectorAll('[data-oxobz-modal]'));
    }
    wasOpen.current = isOpen;
    const [isOverModal, setIsOverModal] = useState(false);
    useEffect(() => {
        // Only now: the sheet may have come in the place of the Modal.
        if (isOpen) setIsOverModal(modalsRef.current.some(isOpenModal));
    }, [isOpen]);
    const context = useMemo(
        () => ({ isModal: modal, isOpen, isOverModal, openerRef }),
        [modal, isOpen, isOverModal],
    );
    return (
        <SheetContext.Provider value={context}>
            <Dialog.Root
                {...props}
                modal={modal}
                onOpenChange={(next) => {
                    setIsOpenByItself(next);
                    onOpenChange?.(next);
                }}
                open={isOpen}
            />
        </SheetContext.Provider>
    );
}

export interface SheetTriggerProps extends Dialog.DialogTriggerProps {}

/** Opens the sheet. With `asChild` its child is the button. */
export const SheetTrigger = forwardRef<HTMLButtonElement, SheetTriggerProps>((props, ref) => (
    <Dialog.Trigger ref={ref} data-slot="sheet-trigger" {...props} />
));
SheetTrigger.displayName = 'SheetTrigger';

export interface SheetCloseProps extends Dialog.DialogCloseProps {}

/** Closes the sheet. With `asChild` its child is the button. */
export const SheetClose = forwardRef<HTMLButtonElement, SheetCloseProps>((props, ref) => (
    <Dialog.Close ref={ref} data-slot="sheet-close" {...props} />
));
SheetClose.displayName = 'SheetClose';

/** Holds what opens over a modal sheet, also a dialog that the page renders beside it. */
function Nested({ containerRef }: { containerRef: RefObject<HTMLDivElement | null> }) {
    const { isModal, isOpen } = useContext(SheetContext);
    // Not while it closes: what is in it then goes with it.
    const takesIn = isModal && isOpen;
    useLayoutEffect(() => {
        if (takesIn && containerRef.current) return takeInDialogs(containerRef.current);
    }, [takesIn, containerRef]);
    return <div ref={containerRef} className={styles.nested} data-slot="sheet-nested-portal" />;
}

export interface SheetContentProps extends Dialog.DialogContentProps {
    /** Edge the sheet comes from. @default 'right' */
    side?: SheetSide;
    /** `inset` leaves 12px around rounded corners; `edge` touches the screen's edge. @default 'inset' */
    variant?: SheetVariant;
    /** Leaves out the backdrop of a modal sheet. */
    noOverlay?: boolean;
}

export const SheetContent = forwardRef<HTMLDivElement, SheetContentProps>(
    (
        {
            side = 'right',
            variant = 'inset',
            noOverlay,
            className,
            children,
            onInteractOutside,
            onEscapeKeyDown,
            onFocusOutside,
            onCloseAutoFocus,
            ...props
        },
        ref,
    ) => {
        const { isModal, isOpen, isOverModal, openerRef } = useContext(SheetContext);
        const isAboveModal = useContext(InModalContext) || isOverModal;
        const nestedRef = useRef<HTMLDivElement>(null);
        const hasLeft = useRef(false);
        const isOpening = useRef(false);
        useEffect(() => {
            isOpening.current = isOpen;
            const timer = setTimeout(() => {
                isOpening.current = false;
            }, 500);
            return () => clearTimeout(timer);
        }, [isOpen]);
        const dialog = useMemo(() => (isModal ? { portalContainer: nestedRef } : undefined), [isModal]);
        return (
            <Dialog.Portal>
                {noOverlay ? null : (
                    <Dialog.Overlay
                        className={cn(styles.overlay, isAboveModal && styles.overModal)}
                        data-slot="sheet-overlay"
                    />
                )}
                <Dialog.Content
                    ref={ref}
                    className={cn(
                        styles.content,
                        styles[side],
                        styles[variant],
                        isAboveModal && styles.overModal,
                        className,
                    )}
                    data-slot="sheet-content"
                    data-variant={variant}
                    onEscapeKeyDown={(event) => {
                        const target = event.target instanceof Element ? event.target : null;
                        const layer = target?.closest('[role="menu"], [role="dialog"]');
                        // What was opened over the sheet closes first, also a Modal that has lost the focus.
                        const place = isAboveModal ? nestedRef.current : document;
                        const isUnder = layer
                            ? layer !== nestedRef.current?.parentElement
                            : place?.querySelector('[data-oxobz-modal]');
                        if (isUnder) event.preventDefault();
                        else onEscapeKeyDown?.(event);
                    }}
                    onInteractOutside={(event) => {
                        if (event.target instanceof Element && event.target.closest('.toast-area')) event.preventDefault();
                        onInteractOutside?.(event);
                        // Beside a sheet that is not modal the visitor has gone on to something else.
                        hasLeft.current = !isModal && !event.defaultPrevented;
                    }}
                    onFocusOutside={(event) => {
                        onFocusOutside?.(event);
                        // The menu that the sheet was opened from goes, and gives the focus back to where it
                        // came from. In production that closes the sheet as soon as it is open.
                        const { target } = event;
                        const { relatedTarget } = event.detail.originalEvent;
                        if (!isOpening.current || !(target instanceof HTMLElement)) return;
                        isOpening.current = false;
                        event.preventDefault();
                        if (openerRef) openerRef.current = target;
                        if (relatedTarget instanceof HTMLElement) relatedTarget.focus();
                    }}
                    onCloseAutoFocus={(event) => {
                        onCloseAutoFocus?.(event);
                        const opener = openerRef?.current;
                        // A dialog that came in the place of this one, for example.
                        const isTaken = document.activeElement !== document.body;
                        // Radix, and with it production, gives it to the SheetTrigger or to nothing, whoever has it.
                        if (!event.defaultPrevented && !hasLeft.current && (isTaken || opener?.isConnected)) {
                            event.preventDefault();
                            if (!isTaken) opener?.focus();
                        }
                        hasLeft.current = false;
                    }}
                    {...props}
                >
                    <DialogContext.Provider value={dialog}>
                        {children}
                        <Nested containerRef={nestedRef} />
                    </DialogContext.Provider>
                </Dialog.Content>
            </Dialog.Portal>
        );
    },
);
SheetContent.displayName = 'SheetContent';

export interface SheetHeaderProps extends HTMLAttributes<HTMLDivElement> {}

export const SheetHeader = forwardRef<HTMLDivElement, SheetHeaderProps>(({ className, ...props }, ref) => (
    <div ref={ref} className={cn(styles.header, className)} data-slot="sheet-header" {...props} />
));
SheetHeader.displayName = 'SheetHeader';

export interface SheetTitleProps extends ComponentPropsWithoutRef<typeof Dialog.Title> {}

/** Names the sheet for screen readers, too. Every sheet needs one. */
export const SheetTitle = forwardRef<HTMLHeadingElement, SheetTitleProps>(({ className, ...props }, ref) => (
    <Dialog.Title ref={ref} className={cn(styles.title, className)} data-slot="sheet-title" {...props} />
));
SheetTitle.displayName = 'SheetTitle';

export interface SheetDescriptionProps extends ComponentPropsWithoutRef<typeof Dialog.Description> {}

export const SheetDescription = forwardRef<HTMLParagraphElement, SheetDescriptionProps>(
    ({ className, ...props }, ref) => (
        <Dialog.Description
            ref={ref}
            className={cn(styles.description, className)}
            data-slot="sheet-body"
            {...props}
        />
    ),
);
SheetDescription.displayName = 'SheetDescription';

export interface SheetFooterProps extends HTMLAttributes<HTMLDivElement> {}

export const SheetFooter = forwardRef<HTMLDivElement, SheetFooterProps>(({ className, ...props }, ref) => (
    <div ref={ref} className={cn(styles.footer, className)} data-slot="sheet-footer" {...props} />
));
SheetFooter.displayName = 'SheetFooter';
