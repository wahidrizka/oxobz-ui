import type { RefObject } from 'react';

type DialogRef = RefObject<HTMLElement | null>;

/** The Modals that are open, the last one on top. In production one Escape closes all of them. */
const stack: DialogRef[] = [];

/** Lays a Modal over the others, until the returned function is called. */
export function pushModal(dialog: DialogRef) {
    stack.push(dialog);
    return () => {
        stack.splice(stack.indexOf(dialog), 1);
    };
}

export const isUnderModal = (dialog: DialogRef) => stack.length > 0 && stack[stack.length - 1] !== dialog;

export const isOpenModal = (element: Element | null | undefined) => stack.some((modal) => modal.current === element);

/** What opens over a dialog. The portal of Base UI also holds the backdrop, and the guards that keep the Tab key in. */
const LAYER = '[role="menu"], [role="listbox"], [role="dialog"], [data-base-ui-portal]';

/**
 * Whether `element` lies over the topmost Modal, where it has the keys and the focus to itself, and
 * not below it or, like a Sheet, around it. Production takes both away: the arrow keys never reach a menu.
 */
export function isOverModal(element: Element | null, dialog: Element): boolean {
    const layer = element?.closest(LAYER);
    return Boolean(layer) && !layer?.contains(dialog) && !isOpenModal(layer);
}
