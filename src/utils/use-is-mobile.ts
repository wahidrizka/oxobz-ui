import { useSyncExternalStore } from 'react';

/* Measured on live: a drawer at 600px, a dialog or popover at 601px. */
const QUERY = '(max-width: 600px)';

const supported = () => typeof window.matchMedia === 'function';

const subscribe = (notify: () => void) => {
    if (!supported()) return () => {};
    const list = window.matchMedia(QUERY);
    list.addEventListener('change', notify);
    return () => list.removeEventListener('change', notify);
};

/** Production's phone switch: surfaces become a bottom drawer up to 600px. */
export function useIsMobile(): boolean {
    return useSyncExternalStore(
        subscribe,
        () => supported() && window.matchMedia(QUERY).matches,
        () => false,
    );
}
