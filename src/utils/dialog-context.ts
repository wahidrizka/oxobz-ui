import { createContext, useContext, useRef, useSyncExternalStore, type RefObject } from 'react';

/**
 * Set by a modal Sheet. Whatever opens from inside it (a menu, the list of a
 * combobox) has to be put into `portalContainer`: a modal Radix dialog takes
 * neither clicks nor focus anywhere else in the page.
 */
export const DialogContext = createContext<{ portalContainer: RefObject<HTMLElement | null> } | undefined>(undefined);
DialogContext.displayName = 'DialogContext';

/** What had the focus before a ContextMenu, which has no button that names it: a dialog opened from it gives it back there. */
export const menuOrigins = new WeakMap<Element, Element>();

const NONE: HTMLElement[] = [];
/** The containers of the modal Sheets that are open, the last one on top. */
let open = NONE;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};
const change = (next: HTMLElement[]) => {
    open = next;
    listeners.forEach((listener) => listener());
};

/** For a modal Sheet, while it is open: takes in the dialogs that the page renders beside it. */
export function takeInDialogs(container: HTMLElement): () => void {
    change([...open, container]);
    return () => change(open.filter((other) => other !== container));
}

/**
 * For a dialog: the container of the modal Sheet around it or, when the page renders it beside the
 * Sheet, of the one that is open. It stays there until that Sheet closes, and does not move into
 * one that opens later, which may have been opened from this very dialog. Not for a Radix dialog:
 * it takes the page over by itself, and never ends its exit in a container that is gone.
 */
export function useDialogContainer(isOpen: boolean): HTMLElement | undefined {
    const around = useContext(DialogContext)?.portalContainer;
    const containers = useSyncExternalStore(
        subscribe,
        () => open,
        () => NONE,
    );
    const chosen = useRef<HTMLElement>(undefined);
    const wasOpen = useRef(false);
    if (isOpen && !wasOpen.current) chosen.current = containers[containers.length - 1];
    else if (isOpen && chosen.current && !containers.includes(chosen.current)) chosen.current = undefined;
    wasOpen.current = isOpen;
    return around?.current ?? chosen.current;
}
