'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useLayoutEffect } from '../../utils/use-layout-effect';
import { encodeOf, readParams, withValue, type AnyFilterParam, type FilterRouteParams } from './filter-params';
import { replaceSearch, setParam } from './search-params';

export interface Suggestion {
    param: AnyFilterParam;
    value: unknown;
}

/* ------------------------------------------------------------------ */
/*  Which pills there are                                              */
/* ------------------------------------------------------------------ */

/** The filters that the query holds a value for, in the order in which it names them. */
function activeParams(params: readonly AnyFilterParam[], search: URLSearchParams): AnyFilterParam[] {
    const values = readParams(search);
    const names = [...search.keys()];
    return params
        .filter((param) => !param.persistent)
        .map((param) => {
            const value: unknown = param.decode(values);
            const own = value === undefined ? [] : Object.keys(encodeOf(param, value));
            return { param, place: names.findIndex((name) => own.includes(name)) };
        })
        .filter(({ place }) => place !== -1)
        .sort((a, b) => a.place - b.place)
        .map(({ param }) => param);
}

/** New suggestions in the order of the last ones. One that was taken stays as it was. */
function mergeSuggestions(
    last: readonly Suggestion[],
    found: readonly Suggestion[],
    taken: ReadonlySet<string>,
): Suggestion[] {
    const kept = last.flatMap((old) => {
        const now = found.find(({ param }) => param.key === old.param.key);
        if (taken.has(old.param.key)) return [old];
        return now ? [now] : [];
    });
    return [...kept, ...found.filter(({ param }) => !last.some((old) => old.param.key === param.key))];
}

/** The query with the values of taken suggestions behind all others, where their pills go. */
function moveToEnd(suggestions: readonly Suggestion[], taken: ReadonlySet<string>): URLSearchParams {
    let search = new URLSearchParams(window.location.search);
    for (const { param } of suggestions) {
        const value: unknown = taken.has(param.key) ? param.decode(readParams(search)) : undefined;
        if (value === undefined || activeParams([param], search).length === 0) continue;
        search = withValue(withValue(search, param, value, undefined), param, undefined, value);
    }
    return search;
}

/* ------------------------------------------------------------------ */
/*  Movement                                                           */
/* ------------------------------------------------------------------ */

const prefersReducedMotion = () =>
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** All pills in the bar, readonly ones and "Add Filter" included. */
export const pillsIn = (bar: HTMLElement | null) => [
    ...(bar?.querySelectorAll<HTMLElement>('[data-animation-key]') ?? []),
];

/** Slides a pill over from its last place, or lets it appear when it has none. */
function animatePill(pill: HTMLElement, before: DOMRect | undefined, after: DOMRect) {
    const timing = { duration: 300, easing: 'ease', fill: 'backwards' } as const;
    if (!before) {
        const hidden = { opacity: '0', transform: 'translateX(0.5rem) scale(0.96)' };
        pill.animate([hidden, { opacity: '1', transform: 'none' }], { ...timing, delay: 200 });
        return;
    }
    const start = `translateX(${before.left - after.left}px) translateY(${before.top - after.top}px)`;
    pill.animate([{ transform: start }, { transform: 'none' }], timing);
    if (Math.abs(after.width - before.width) <= 2) return;
    pill.querySelector('[data-pill-background]')?.animate(
        [{ width: `${before.width}px` }, { width: `${after.width}px` }],
        timing,
    );
    if (after.width < before.width) return;
    pill.querySelectorAll('[data-wide-only="true"]').forEach((part) => {
        const hidden = { opacity: '0', transform: 'scale(0.9)' };
        part.animate([hidden, { opacity: '1', transform: 'scale(1)' }], { ...timing, duration: 150, delay: 150 });
    });
}

/** How long the pointer has to rest, or to be gone, before taken suggestions move. */
const HOLD_TIME = 300;
const POINTER = '$pointer';

/** Whether the pills have to stay where they are: while a menu is open, and while the pointer moves over them. */
function useHold() {
    const [isHeld, setIsHeld] = useState(false);
    const holders = useRef(new Set<string>());
    const releaseTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
    const pointerTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

    const hold = useCallback((holder: string) => {
        clearTimeout(releaseTimer.current);
        if (prefersReducedMotion()) return;
        holders.current.add(holder);
        setIsHeld(true);
    }, []);
    const release = useCallback((holder: string, delay = HOLD_TIME) => {
        if (!holders.current.delete(holder) || holders.current.size > 0) return;
        clearTimeout(releaseTimer.current);
        releaseTimer.current = setTimeout(() => setIsHeld(false), delay);
    }, []);
    useEffect(
        () => () => {
            clearTimeout(releaseTimer.current);
            clearTimeout(pointerTimer.current);
        },
        [],
    );

    const handlePointer = () => {
        hold(POINTER);
        clearTimeout(pointerTimer.current);
        pointerTimer.current = setTimeout(() => release(POINTER, 0), HOLD_TIME);
    };
    const handlePointerOut = () => {
        clearTimeout(pointerTimer.current);
        release(POINTER);
    };
    return { isHeld, hold, release, handlePointer, handlePointerOut };
}

/* ------------------------------------------------------------------ */
/*  Hook                                                               */
/* ------------------------------------------------------------------ */

const NONE: ReadonlySet<string> = new Set();

export interface PillsOptions {
    /** The filters that a visitor can set. */
    choices: readonly AnyFilterParam[];
    /** The query of the page. */
    urlSearch: URLSearchParams;
    routeParams: FilterRouteParams;
    barRef: RefObject<HTMLElement | null>;
}

/**
 * The pills of a bar: the filters that are set, and the suggestions behind them. A suggestion
 * that is taken stays under the pointer first. When the pointer rests or leaves it slides over
 * to the other filters.
 */
export function usePills({ choices, urlSearch, routeParams, barRef }: PillsOptions) {
    const { isHeld, hold, release, handlePointer, handlePointerOut } = useHold();
    /** The query with taken suggestions at the end, until the URL has it. */
    const [nextSearch, setNextSearch] = useState<URLSearchParams | null>(null);
    const search = nextSearch ?? urlSearch;

    /** Filters whose menu is open. Their pills stay, even without a value. */
    const [openKeys, setOpenKeys] = useState<readonly string[]>([]);
    const handleOpenChange = useCallback(
        (key: string, isOpen: boolean) => {
            if (isOpen) hold(key);
            else release(key);
            setOpenKeys((keys) => (isOpen ? [...keys, key] : keys.filter((other) => other !== key)));
        },
        [hold, release],
    );

    const lastKeys = useRef<string[]>([]);
    const active = useMemo(() => {
        const found = activeParams(choices, search);
        for (const key of openKeys) {
            const param = choices.find((choice) => choice.key === key);
            if (!param || param.persistent || found.includes(param)) continue;
            const place = lastKeys.current.indexOf(key);
            found.splice(place === -1 ? found.length : place, 0, param);
        }
        return found;
    }, [choices, search, openKeys]);
    lastKeys.current = active.map(({ key }) => key);

    /* ---- Suggestions ---- */

    const [suggestions, setSuggestions] = useState<readonly Suggestion[]>([]);
    /** Keys of those that were taken and have not moved yet. */
    const [taken, setTaken] = useState(NONE);
    const latestTaken = useRef(taken);
    latestTaken.current = taken;

    useEffect(() => {
        const show = (found: Suggestion[]) =>
            setSuggestions((last) =>
                last.length + found.length > 0 ? mergeSuggestions(last, found, latestTaken.current) : last,
            );
        const asked = choices.filter((param) => param.suggestion && !param.persistent);
        if (asked.length === 0) {
            show([]);
            return;
        }
        let isCurrent = true;
        const values = asked.map(
            async (param): Promise<Suggestion> => ({
                param,
                value: await param.suggestion?.({ params: routeParams }),
            }),
        );
        Promise.allSettled(values).then((results) => {
            const found = results.flatMap((result) =>
                result.status === 'fulfilled' && result.value.value !== undefined ? [result.value] : [],
            );
            if (isCurrent) show(found);
        });
        return () => {
            isCurrent = false;
        };
    }, [choices, routeParams]);

    const offered = useMemo(
        () => suggestions.filter(({ param }) => taken.has(param.key) || !active.some(({ key }) => key === param.key)),
        [active, suggestions, taken],
    );
    const takeSuggestion = (param: AnyFilterParam, value: unknown) => {
        setTaken((keys) => new Set(keys).add(param.key));
        setParam(param, value);
    };

    /* ---- Movement. The old places are measured while rendering, before React changes the page. ---- */

    const places = useRef(new Map<string, DOMRect>());
    const measure = (isMoving: (key: string, isSuggestion: boolean) => boolean) => {
        for (const pill of pillsIn(barRef.current)) {
            const { animationKey: key = '', isSuggestion } = pill.dataset;
            if (!isMoving(key, isSuggestion === 'true')) places.current.delete(key);
            else if (!places.current.has(key)) places.current.set(key, pill.getBoundingClientRect());
        }
    };

    const entering = useRef(new Set<string>());
    const lastOffered = useRef<string[]>([]);
    const offeredKeys = offered.map(({ param }) => param.key);
    for (const key of offeredKeys) if (!lastOffered.current.includes(key)) entering.current.add(key);
    for (const key of entering.current) if (!offeredKeys.includes(key)) entering.current.delete(key);
    lastOffered.current = offeredKeys;

    const lastActive = useRef(active);
    if (lastActive.current !== active) {
        const removed = lastActive.current.filter((old) => !active.some(({ key }) => key === old.key));
        lastActive.current = active;
        if (removed.length > 0) {
            const isRemoved = (key: string) => removed.some((param) => param.key === key);
            measure((key) => !isRemoved(key));
            // The suggestion of a filter that goes comes back as the last one.
            setSuggestions((list) => [
                ...list.filter(({ param }) => !isRemoved(param.key)),
                ...list.filter(({ param }) => isRemoved(param.key)),
            ]);
        }
    }

    const isMoving = taken.size > 0 && !isHeld;
    const wasMoving = useRef(isMoving);
    if (wasMoving.current !== isMoving) {
        wasMoving.current = isMoving;
        if (isMoving) {
            measure((key, isSuggestion) => !isSuggestion || taken.has(key));
            setNextSearch(moveToEnd(suggestions, taken));
            setTaken(NONE);
        }
    }

    useLayoutEffect(() => {
        const from = places.current;
        const added = entering.current;
        places.current = new Map();
        entering.current = new Set();
        const canMove = 'animate' in Element.prototype && !prefersReducedMotion();
        if (!canMove || (from.size === 0 && added.size === 0)) return;
        const moves = pillsIn(barRef.current)
            .map((pill) => ({ pill, before: from.get(pill.dataset.animationKey ?? '') }))
            // When others move, the suggestions behind them appear anew.
            .filter(
                ({ pill: { dataset }, before }) =>
                    before ||
                    added.has(dataset.animationKey ?? '') ||
                    (from.size > 0 && dataset.isSuggestion === 'true'),
            )
            .map((move) => ({ ...move, after: move.pill.getBoundingClientRect() }));
        for (const { pill, before, after } of moves) animatePill(pill, before, after);
    }, [active, barRef, offered]);

    useLayoutEffect(() => {
        if (!nextSearch) return;
        replaceSearch(nextSearch);
        setNextSearch(null);
    }, [nextSearch]);

    return {
        /** The filters that are set, without the taken suggestions that still stand among `offered`. */
        active: active.filter(({ key }) => !taken.has(key)),
        offered,
        takeSuggestion,
        handleOpenChange,
        handlePointer,
        handlePointerOut,
    };
}
