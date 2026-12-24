'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { readParams, withValue, type FilterParamBase } from './filter-params';

/** Tells the other bars and hooks of the page, also in browsers without `window.navigation`. */
const CHANGE = 'oxobz-filter-params-change';

function subscribe(notify: () => void) {
    // Hears the links of a router too, which Geist's bar misses. Next.js changes the address while
    // React puts the page together, and no state may be set just then.
    const navigation = 'navigation' in window && window.navigation instanceof EventTarget ? window.navigation : null;
    const notifySoon = () => queueMicrotask(notify);

    window.addEventListener('popstate', notify);
    window.addEventListener(CHANGE, notify);
    navigation?.addEventListener('currententrychange', notifySoon);
    return () => {
        window.removeEventListener('popstate', notify);
        window.removeEventListener(CHANGE, notify);
        navigation?.removeEventListener('currententrychange', notifySoon);
    };
}

const getSearch = () => window.location.search;
const getServerSearch = () => '';

let retry: ReturnType<typeof setTimeout> | undefined;

/** Puts another query into the address of the page. */
export function replaceSearch(next: URLSearchParams, triesLeft = 10) {
    const { href, pathname, search, hash } = window.location;
    const { state } = window.history;
    const text = next.toString() && `?${next}`;
    clearTimeout(retry);
    if (text === search) return;
    // Production drops the hash, and with it the page of an app that keeps its route there.
    const address = `${pathname}${text}${hash}`;
    // The App Router of Next.js only follows a change that does not carry its own state. The Pages
    // Router comes back to the address in its state, and other routers need theirs as it was.
    const kept = state?.__N ? { ...state, url: address, as: address } : state;
    try {
        window.history.replaceState(state?.__NA ? null : kept, '', address);
        window.dispatchEvent(new Event(CHANGE));
    } catch (error) {
        if (triesLeft === 0) throw error;
        // Safari takes 100 changes in 10 seconds, less than a key that is held down makes.
        retry = setTimeout(() => {
            if (window.location.href === href) replaceSearch(next, triesLeft - 1);
        }, 1000);
    }
}

/**
 * The query of the page's address, and a function that replaces it. Every bar and hook on
 * the page follows a change, also that of the browser's back button. On the server and in
 * the first render of a page from there the query is empty.
 */
export function useSearchParamState(): [URLSearchParams, (next: URLSearchParams) => void] {
    const search = useSyncExternalStore(subscribe, getSearch, getServerSearch);
    return [useMemo(() => new URLSearchParams(search), [search]), replaceSearch];
}

const readValue = <Value>(param: FilterParamBase<Value>, search: URLSearchParams): Value | undefined =>
    param.decode(readParams(search)) ?? param.default;

/**
 * Sets one filter in the address as it is now: several can be set between two renders, and a
 * browser without `window.navigation` does not tell a bar what a router has changed.
 */
export function setParam(param: FilterParamBase<unknown>, next: unknown) {
    const search = new URLSearchParams(window.location.search);
    replaceSearch(withValue(search, param, readValue(param, search), next));
}

/** The value of one filter, and a function that sets it. `undefined` takes the filter out of the URL. */
export function useFilterParam<Value>(
    param: FilterParamBase<Value>,
): [Value | undefined, (value: Value | undefined) => void] {
    const [search] = useSearchParamState();
    return [
        useMemo(() => readValue(param, search), [param, search]),
        useCallback((next: Value | undefined) => setParam(param, next), [param]),
    ];
}
