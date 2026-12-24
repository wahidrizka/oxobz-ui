'use client';

import * as React from 'react';
import {
    Suspense,
    forwardRef,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type FocusEvent,
    type ForwardedRef,
    type HTMLAttributes,
    type RefObject,
} from 'react';
import { mergeProps, useObjectRef } from 'react-aria';
import { CrossSmall, MagnifyingGlass } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { useLayoutEffect } from '../../utils/use-layout-effect';
import { Scroller } from '../Scroller';
import { useToasts } from '../Toast';
import type { FilterMenuSettings } from './FilterMenu';
import { AddFilter, FilterPill, ReadonlyPill } from './FilterPill';
import type {
    AnyFilterParam,
    FilterRouteParams,
    ReadonlyFilterParam,
    TextSearchFilterParam,
} from './filter-params';
import { useFilterParam, useSearchParamState } from './search-params';
import { pillsIn, usePills } from './use-pills';
import styles from './FilterParams.module.css';

// React 18 has no use(). It is taken from a copy, because webpack stops at an import of a name that
// the installed react does not have.
const { use }: Partial<typeof React> = { ...React };

export interface FilterParamsAi {
    /**
     * Gets what has been typed and applies the filters that it asks for, with the setter of
     * `useSearchParamState`. The number of filters it gives back is read out to screen readers.
     * For 0 and for a failure there is a toast, which needs `Toasts` on the page.
     */
    onQuery: (query: string) => number | void | Promise<number | void>;
    /** Shows "Filtering…" in place of "Add Filter". */
    isThinking?: boolean;
    /** A click on "Filtering…". */
    onAbort?: () => void;
}

export interface FilterParamsBarProps
    extends Omit<HTMLAttributes<HTMLDivElement>, 'children'>,
        Partial<FilterMenuSettings> {
    /** The filters, in the order of the menu. Keep the list outside the component, or memoize it. */
    params: readonly AnyFilterParam[];
    /** Offers what has been typed in the menu as a question in the visitor's own words. */
    ai?: FilterParamsAi;
    /**
     * Parameters of the route, for `options` and `suggestion`. Options are kept for each set of
     * them. Keep the object the same between renders.
     */
    routeParams?: FilterRouteParams;
    /** Values of the readonly filters by `key`. A pill whose value is a promise waits for it. */
    readonlyValues?: Readonly<Record<string, unknown>>;
    /** `/` and Ctrl+F (or ⌘F) open "Add Filter". @default true */
    openOnPageSearchShortcut?: boolean;
}

const NO_ROUTE: FilterRouteParams = {};

/* ------------------------------------------------------------------ */
/*  Search field and readonly values                                   */
/* ------------------------------------------------------------------ */

function SearchField({ param }: { param: TextSearchFilterParam }) {
    const [value = '', setValue] = useFilterParam(param);
    const inputRef = useRef<HTMLInputElement>(null);
    const lastValue = useRef(value);
    /** What has been typed and is not back from the URL yet. */
    const pending = useRef<string[]>([]);
    const label = param.label(undefined) || 'Search';

    // The field has a text of its own, so that a URL that lags behind does not undo any typing.
    useEffect(() => {
        if (value === lastValue.current) return;
        lastValue.current = value;
        const index = pending.current.indexOf(value);
        pending.current = index === -1 ? [] : pending.current.slice(index + 1);
        if (index === -1 && inputRef.current && inputRef.current.value !== value) inputRef.current.value = value;
    }, [value]);

    return (
        <label className={styles.search}>
            <span className={styles.searchIcon}>
                <MagnifyingGlass size={14} />
            </span>
            <input
                ref={inputRef}
                /* Without it the field would go by the name of the button in its label. */
                aria-label={label}
                className={styles.searchInput}
                data-filter-search-input={param.key}
                defaultValue={value}
                onChange={(event) => {
                    pending.current.push(event.target.value);
                    setValue(event.target.value);
                }}
                placeholder={label.endsWith('…') ? label : `${label}…`}
                type="text"
            />
            {value ? (
                <button
                    aria-label="Clear search"
                    className={styles.searchClear}
                    onClick={() => {
                        setValue('');
                        inputRef.current?.focus();
                    }}
                    type="button"
                >
                    <CrossSmall />
                </button>
            ) : null}
        </label>
    );
}

const isPromise = (value: unknown): value is PromiseLike<unknown> =>
    typeof value === 'object' && value !== null && 'then' in value && typeof value.then === 'function';

/** What has become of the promises that were read. `null` is one that is not settled. */
const outcomes = new WeakMap<PromiseLike<unknown>, { value: unknown } | { error: unknown } | null>();

/** What use() does, also in React 18: a component that throws a promise is drawn again once it is settled. */
function read(promise: PromiseLike<unknown>): unknown {
    if (use) return use(promise);
    const outcome = outcomes.get(promise);
    if (outcome === undefined) {
        outcomes.set(promise, null);
        promise.then(
            (value) => outcomes.set(promise, { value }),
            (error: unknown) => outcomes.set(promise, { error }),
        );
    }
    if (!outcome) throw promise;
    if ('error' in outcome) throw outcome.error;
    return outcome.value;
}

function ReadonlyValue({ param, value }: { param: ReadonlyFilterParam<unknown>; value: unknown }) {
    const settled = isPromise(value) ? read(value) : value;
    return settled === undefined && !param.persistent ? null : <ReadonlyPill param={param} value={settled} />;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

const MENU = '$menu';

/**
 * Keeps the focus of the keyboard in the bar when the pill that has it moves, changes or
 * goes. On Geist it is lost then, and the next Tab starts somewhere else on the page.
 */
function useKeptFocus(barRef: RefObject<HTMLElement | null>, lastOpened: RefObject<string | undefined>) {
    const usesKeyboard = useRef(false);
    useEffect(() => {
        const handleKeyDown = () => {
            usesKeyboard.current = true;
        };
        const handlePointerDown = () => {
            usesKeyboard.current = false;
        };
        document.addEventListener('keydown', handleKeyDown, true);
        document.addEventListener('pointerdown', handlePointerDown, true);
        return () => {
            document.removeEventListener('keydown', handleKeyDown, true);
            document.removeEventListener('pointerdown', handlePointerDown, true);
        };
    }, []);

    /** Key of the pill that has the focus, or `MENU` for the one whose menu has it. */
    const focused = useRef<string>(undefined);
    useLayoutEffect(() => {
        if (!usesKeyboard.current || !focused.current || document.activeElement !== document.body) return;
        const key = focused.current === MENU ? lastOpened.current : focused.current;
        const pills = pillsIn(barRef.current);
        const pill = pills.find(({ dataset }) => dataset.animationKey === key) ?? pills[0];
        pill?.querySelector('button')?.focus();
    });
    return {
        onBlur: () => {
            focused.current = undefined;
        },
        onFocus: ({ target }: FocusEvent<HTMLElement>) => {
            const pill = target.closest<HTMLElement>('[data-animation-key]');
            focused.current = barRef.current?.contains(target) ? pill?.dataset.animationKey : MENU;
        },
    };
}

interface BarProps extends FilterParamsBarProps {
    barRef: ForwardedRef<HTMLDivElement>;
    urlSearch: URLSearchParams;
}

function Bar({
    params,
    ai,
    routeParams = NO_ROUTE,
    readonlyValues,
    openOnPageSearchShortcut = true,
    renderOptionPrefix,
    renderOptionSuffix,
    className,
    barRef,
    urlSearch,
    ...props
}: BarProps) {
    const rootRef = useObjectRef(barRef);
    const toasts = useToasts();

    const { searchField, choices, readonly, persistent } = useMemo(() => {
        const pills = params.filter(({ type }) => type !== 'text-search');
        return {
            searchField: params.find((param): param is TextSearchFilterParam => param.type === 'text-search'),
            choices: pills.filter(({ type }) => type !== 'readonly'),
            readonly: pills.filter(
                (param): param is ReadonlyFilterParam<unknown> => param.type === 'readonly' && !param.persistent,
            ),
            persistent: pills.filter((param) => param.persistent),
        };
    }, [params]);
    const { active, offered, takeSuggestion, handleOpenChange, handlePointer, handlePointerOut } = usePills({
        choices,
        urlSearch,
        routeParams,
        barRef: rootRef,
    });

    const lastOpened = useRef<string>(undefined);
    const focusHandlers = useKeptFocus(rootRef, lastOpened);
    const settings = {
        routeParams,
        renderOptionPrefix,
        renderOptionSuffix,
        onOpenChange: useCallback(
            (key: string, isOpen: boolean) => {
                if (isOpen) lastOpened.current = key;
                handleOpenChange(key, isOpen);
            },
            [handleOpenChange],
        ),
    };

    const [announcement, setAnnouncement] = useState('');
    const askAi = async (query: string) => {
        setAnnouncement('');
        try {
            const count = await ai?.onQuery(query);
            if (count === 0) toasts.error('No filters matched your request');
            if (typeof count === 'number' && count > 0) {
                setAnnouncement(`Applied ${count} ${count === 1 ? 'filter' : 'filters'}`);
            }
        } catch (error) {
            console.error('Failed to generate filters', error);
            toasts.error('Failed to generate filters. Try again.');
        }
    };

    const hasNothingToAdd =
        choices.length === 0 ? Boolean(searchField) : choices.length === 1 && Boolean(choices[0].persistent);
    const renderReadonly = (param: ReadonlyFilterParam<unknown>) => (
        <Suspense key={param.key} fallback={null}>
            <ReadonlyValue param={param} value={readonlyValues?.[param.key]} />
        </Suspense>
    );
    return (
        <div
            {...mergeProps(props, focusHandlers, {
                onPointerMove: handlePointer,
                onPointerOut: handlePointerOut,
                onPointerOver: handlePointer,
            })}
            ref={rootRef}
            className={cn(styles.bar, className)}
        >
            <span aria-live="polite" className="oxobz-sr-only">
                {announcement}
            </span>
            <Scroller
                childrenContainerClassName={styles.pills}
                className={styles.scroller}
                height="auto"
                overflow="x"
                overlayClassName={styles.scrollerEdges}
                scrollerClassName={styles.scrollerContent}
                width="auto"
            >
                {searchField ? <SearchField param={searchField} /> : null}
                {hasNothingToAdd ? null : (
                    <AddFilter
                        {...settings}
                        hasShortcut={openOnPageSearchShortcut}
                        isThinking={ai?.isThinking}
                        onAbort={ai?.onAbort}
                        onAiQuery={ai && askAi}
                        params={choices}
                    />
                )}
                {persistent.map((param) =>
                    param.type === 'readonly' ? (
                        renderReadonly(param)
                    ) : (
                        <FilterPill key={param.key} {...settings} param={param} />
                    ),
                )}
                {readonly.map(renderReadonly)}
                {active.map((param) => (
                    <FilterPill key={param.key} {...settings} param={param} />
                ))}
                {offered.map(({ param, value }) => (
                    <FilterPill
                        key={param.key}
                        {...settings}
                        onTakeSuggestion={takeSuggestion}
                        param={param}
                        suggestion={value}
                    />
                ))}
            </Scroller>
        </div>
    );
}

/**
 * A bar of filters that keeps their values in the query of the page's address, where
 * `useFilterParam` reads them.
 *
 * ```html
 * <div>
 *   <span aria-live="polite"></span>
 *   <div data-oxobz-scroller>…
 *     <div data-animation-key="$add"><button>Add Filter</button></div>
 *     <div data-animation-key="Branch">
 *       <button>Branch <span>main</span></button>
 *       <button aria-label="Remove Branch filter" tabindex="-1"></button>
 *     </div>
 *     <div data-animation-key="Status" data-is-suggestion="true">
 *       <button aria-pressed="false">Status Error</button>
 *     </div>
 *   …</div>
 * </div>
 * ```
 */
export const FilterParamsBar = forwardRef<HTMLDivElement, FilterParamsBarProps>((props, ref) => {
    // Not in the bar itself: React 18 misses changes of the URL in a component that sets states while it renders.
    const [urlSearch] = useSearchParamState();
    return <Bar {...props} barRef={ref} urlSearch={urlSearch} />;
});

FilterParamsBar.displayName = 'FilterParamsBar';
