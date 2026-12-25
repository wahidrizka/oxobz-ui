'use client';

import { createFocusTrap } from 'focus-trap';
import { useRef, type ReactNode, type RefObject } from 'react';
import { isFocusable, tabbable, type CheckOptions } from 'tabbable';
import { openerOf } from '../../utils/opener';
import { useLayoutEffect } from '../../utils/use-layout-effect';
import { isOpenModal, isOverModal, isUnderModal } from './layers';
import styles from './Modal.module.css';

/** In a test with jsdom nothing has a size, and every element would count as hidden. */
const getChecks = (): CheckOptions => ({
    displayCheck: document.documentElement.getClientRects().length > 0 ? 'full' : 'none',
});

const canFocus = (element: Element | null | undefined): element is HTMLElement =>
    element instanceof HTMLElement && isFocusable(element, getChecks());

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
        if (canFocus(opener) && !isGoing) return opener;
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

/**
 * Keeps the focus in the dialog, and gives it back to the element that opened it. The trap is the one of
 * production's Modal (module 43074), which knows nothing of what lies over the dialog.
 */
export function FocusTrap({ dialogRef, isActive, initialFocusRef, children }: FocusTrapProps) {
    const areaRef = useRef<HTMLDivElement>(null);
    const isOpen = useRef(false);

    useLayoutEffect(() => {
        const area = areaRef.current;
        const dialog = dialogRef.current;
        if (!area || !dialog || !isActive) return undefined;
        isOpen.current = true;
        const isAction = (element: Element) => element.hasAttribute('data-oxobz-modal-action');
        let hasStarted = false;
        let last: HTMLElement = area;

        const trap = createFocusTrap(area, {
            allowOutsideClick: true,
            escapeDeactivates: false,
            fallbackFocus: area,
            preventScroll: true,
            tabbableOptions: getChecks(),
            initialFocus: () => {
                // On top again: what was over it gives the focus back itself.
                if (hasStarted) return false;
                hasStarted = true;
                const wanted = initialFocusRef?.current;
                const active = document.activeElement;
                const first = tabbable(area, getChecks()).find((stop) => !isAction(stop));
                last = first instanceof HTMLElement ? first : area;
                // The area itself has it when something else, such as the button of a menu, asked for it meanwhile.
                if (canFocus(active) && area.contains(active) && active !== area && !isAction(active)) last = active;
                if (canFocus(wanted)) last = wanted;
                // Tells a Combobox that nobody has asked for its list yet.
                last.dataset.dialog = 'true';
                return last;
            },
            // Strict Mode closes the trap once right after it was opened.
            setReturnFocus: () => !isOpen.current && (findWayBack(dialog, area) ?? false),
        });
        trap.activate();

        /** Whether the trap is in charge. It rests while the focus is in something that lies over the dialog. */
        const isInCharge = (focused: Element | null) => {
            const isResting = isUnderModal(dialogRef) || isOverModal(focused, dialog);
            if (isResting) trap.pause();
            else trap.unpause();
            return !isResting;
        };
        // Both on the window, to be there before the trap.
        const onFocusIn = (event: FocusEvent) => {
            const target = event.target;
            if (!(target instanceof HTMLElement) || !isInCharge(target)) return;
            if (area.contains(target)) {
                last = target;
                return;
            }
            event.stopImmediatePropagation();
            // The trap would select the text of a field as well, and the next letter replaces it.
            (last.isConnected ? last : area).focus({ preventScroll: true });
        };
        // What lay over the dialog may have gone with the focus, and nothing tells.
        const onKeyDown = () => isInCharge(document.activeElement);
        window.addEventListener('focusin', onFocusIn, true);
        window.addEventListener('keydown', onKeyDown, true);
        return () => {
            isOpen.current = false;
            window.removeEventListener('focusin', onFocusIn, true);
            window.removeEventListener('keydown', onKeyDown, true);
            trap.deactivate();
        };
        // The refs keep their meaning from opening to closing.
    }, [isActive]);

    return (
        <div ref={areaRef} className={styles.trap} tabIndex={-1}>
            {children}
        </div>
    );
}
