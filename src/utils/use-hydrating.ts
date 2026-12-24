import { useSyncExternalStore } from 'react';

const neverChanges = () => () => {};

/**
 * True on the server, and in the browser while React takes over a page that came from there.
 * What the server cannot know (the clock, the language, the time zone) or has not got (a portal)
 * waits for `false`, so that both start out with the same page.
 */
export const useHydrating = (): boolean =>
    useSyncExternalStore(
        neverChanges,
        () => false,
        () => true,
    );
