'use client';

import { useRef, type ReactNode, type RefObject } from 'react';
import { openerOf } from '../../utils/opener';
import { useLayoutEffect } from '../../utils/use-layout-effect';
import { isOpenModal, isOverModal, isUnderModal } from './layers';
import styles from './Modal.module.css';

/*
 * What production's Modal gets out of focus-trap and tabbable (module 43074), written out for
 * this one use instead of two more dependencies.
 */

const FOCUSABLE = [
    'input',
    'select',
    'textarea',
    'button',
    'a[href]',
    '[tabindex]',
    'audio[controls]',
    'video[controls]',
    '[contenteditable]:not([contenteditable="false"])',
    'summary:first-of-type',
].join(', ');

const isFocusable = (element: Element | null | undefined): element is HTMLElement =>
    element instanceof HTMLElement &&
    element.matches(FOCUSABLE) &&
    !element.matches(':disabled, [inert], [inert] *, [type="hidden"]') &&
    (element.checkVisibility?.({ visibilityProperty: true }) ?? element.isConnected);

const isRadio = (element: Element): element is HTMLInputElement =>
    element instanceof HTMLInputElement && element.type === 'radio' && element.name !== '';

/** Where the Tab key stops. */
function getStops(trap: HTMLElement): HTMLElement[] {
    const elements = Array.from(trap.querySelectorAll(FOCUSABLE)).filter(isFocusable);
    return elements.filter(
        (element) =>
            (element.tabIndex >= 0 || !element.hasAttribute('tabindex')) &&
            // Of radio buttons that belong together only the checked one is a stop.
            (!isRadio(element) ||
                element.checked ||
                !elements.some(
                    (other) =>
                        isRadio(other) && other.checked && other.name === element.name && other.form === element.form,
                )),
    );
}

/* ---- The way back ---- */

/** What each dialog was opened from. */
const openers = new WeakMap<Element, Element | null>();

/** Keeps what a dialog was opened from. */
export function rememberOpener(dialog: Element, opener: Element | null) {
    // Two dialogs that take turns would otherwise lead to each other, and back again.
    if (openers.has(dialog)) return;
    openers.set(dialog, openerOf(opener));
}

/** What the dialog was opened from or, when that goes with a dialog of its own, what that one was opened from. */
function findOpener(dialog: Element | null): HTMLElement | null {
    for (let from = dialog; from; ) {
        const opener = openers.get(from);
        const modal = opener?.closest('[data-oxobz-modal]') ?? null;
        const isGoing = modal !== null && openers.has(modal) && !isOpenModal(modal);
        if (isFocusable(opener) && !isGoing) return opener;
        from = modal;
    }
    return null;
}

/**
 * What gets the focus once a dialog has gone: nothing, when the focus has left `area` for a place of
 * its own. Production takes it from there, for example from a dialog that came in the place of this one.
 */
export function findWayBack(dialog: Element | null, area = dialog): HTMLElement | null {
    const opener = findOpener(dialog);
    const active = document.activeElement;
    return !active || area?.contains(active) || active.contains(opener) ? opener : null;
}

/* ---- The trap ---- */

export interface FocusTrapProps {
    dialogRef: RefObject<HTMLElement | null>;
    /** `false` gives the focus back while the dialog is still in the page. */
    isActive: boolean;
    initialFocusRef?: RefObject<HTMLElement | null>;
    children: ReactNode;
}

/** Keeps the focus in the dialog, and gives it back to the element that opened it. */
export function FocusTrap({ dialogRef, isActive, initialFocusRef, children }: FocusTrapProps) {
    const trapRef = useRef<HTMLDivElement>(null);
    const wayBack = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    useLayoutEffect(() => {
        const trap = trapRef.current;
        const dialog = dialogRef.current;
        if (!trap || !dialog || !isActive) return undefined;
        // Strict Mode closes the trap once right after it was opened.
        clearTimeout(wayBack.current);
        let last: HTMLElement = trap;

        const focus = (element: HTMLElement) => {
            last = element;
            element.focus({ preventScroll: true });
            if (element instanceof HTMLInputElement) element.select();
        };

        // Only after the click that opened the dialog, which still moves the focus itself.
        const timer = setTimeout(() => {
            const wanted = initialFocusRef?.current;
            const active = document.activeElement;
            const isAction = (element: Element) => element.hasAttribute('data-oxobz-modal-action');
            let start = getStops(trap).find((stop) => !isAction(stop)) ?? trap;
            // The trap itself has it when something else, such as the button of a menu, asked for it meanwhile.
            if (isFocusable(active) && trap.contains(active) && active !== trap && !isAction(active)) start = active;
            if (isFocusable(wanted)) start = wanted;
            // Tells a Combobox that nobody has asked for its list yet.
            start.dataset.dialog = 'true';
            focus(start);
        }, 0);

        const onFocusIn = (event: FocusEvent) => {
            const target = event.target;
            if (!(target instanceof HTMLElement) || isUnderModal(dialogRef)) return;
            if (trap.contains(target)) {
                last = target;
            } else if (!isOverModal(target, dialog)) {
                event.stopImmediatePropagation();
                // Production selects the text of a field as well, and the next letter replaces it.
                (last.isConnected ? last : trap).focus({ preventScroll: true });
            }
        };

        const onKeyDown = (event: KeyboardEvent) => {
            const active = document.activeElement;
            if (event.key !== 'Tab' || !active || isUnderModal(dialogRef)) return;
            const isInside = trap.contains(active);
            if (!isInside && isOverModal(active, dialog)) return;
            const stops = getStops(trap);
            const direction = event.shiftKey ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING;
            // From the trap itself Chrome would first stop at a body that scrolls.
            const isUnderway = isInside && active !== trap;
            if (isUnderway && stops.some((stop) => active.compareDocumentPosition(stop) & direction)) return;
            event.preventDefault();
            focus((event.shiftKey ? stops[stops.length - 1] : stops[0]) ?? trap);
        };

        document.addEventListener('focusin', onFocusIn, true);
        document.addEventListener('keydown', onKeyDown, true);
        return () => {
            clearTimeout(timer);
            document.removeEventListener('focusin', onFocusIn, true);
            document.removeEventListener('keydown', onKeyDown, true);
            wayBack.current = setTimeout(() => {
                const opener = findWayBack(dialog, trap);
                if (opener) focus(opener);
            }, 0);
        };
        // The refs keep their meaning from opening to closing.
    }, [isActive]);

    return (
        <div ref={trapRef} className={styles.trap} tabIndex={-1}>
            {children}
        </div>
    );
}
