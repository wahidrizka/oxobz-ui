import type { ReactNode } from 'react';
import {
    canBeEmpty,
    labelOf,
    valueIn,
    type AnyFilterParam,
    type BooleanFilterParam,
    type DateRangeFilterParam,
    type FilterRouteParams,
    type MultiSelectFilterParam,
    type SelectFilterParam,
    type TextInputFilterParam,
} from './filter-params';
import { parseRange } from './parse-range';

type ListParam = SelectFilterParam<unknown> | MultiSelectFilterParam<unknown>;

export const isList = (param: AnyFilterParam): param is ListParam =>
    param.type === 'select' || param.type === 'multi-select';

/* ------------------------------------------------------------------ */
/*  Looking options up                                                 */
/* ------------------------------------------------------------------ */

interface OptionCache {
    /** Every option that came along so far. Typing looks through these. */
    seen: Map<unknown, unknown>;
    answers: Map<string, readonly unknown[]>;
    requests: Map<string, Promise<void>>;
}

/** The answer of a request that failed. */
const FAILED: readonly unknown[] = [];

/** By filter and, within one, by the parameters of the route. */
const caches = new WeakMap<ListParam, Map<string, OptionCache>>();

function cacheOf(param: ListParam, routeParams: FilterRouteParams): OptionCache {
    const scope = JSON.stringify(
        Object.entries(routeParams)
            .filter(([, value]) => value !== undefined)
            .sort(([a], [b]) => a.localeCompare(b)),
    );
    const scopes = caches.get(param) ?? new Map<string, OptionCache>();
    caches.set(param, scopes);
    const cache = scopes.get(scope) ?? { seen: new Map(), answers: new Map(), requests: new Map() };
    scopes.set(scope, cache);
    return cache;
}

function remember({ seen }: OptionCache, options: readonly unknown[]) {
    for (const option of options) {
        if (option !== undefined) seen.set(typeof option === 'object' ? JSON.stringify(option) : option, option);
    }
}

/** The options for a query, or the request that is getting them. No request is made twice. */
export function lookUp(
    param: ListParam,
    query: string,
    routeParams: FilterRouteParams,
): readonly unknown[] | Promise<void> {
    const cache = cacheOf(param, routeParams);
    const known = cache.answers.get(query) ?? cache.requests.get(query);
    if (known) return known;

    const { options } = param;
    const answer = typeof options === 'function' ? options({ query, params: routeParams }) : options;
    if (!('then' in answer)) {
        remember(cache, answer);
        return answer;
    }
    const request = answer.then(
        (found) => {
            cache.answers.set(query, found);
            remember(cache, found);
        },
        (error: unknown) => {
            console.error(`The options of the filter "${param.key}" could not be loaded.`, error);
            cache.answers.set(query, FAILED);
        },
    );
    cache.requests.set(query, request);
    return request;
}

/** Forgets the requests that failed, so that the next menu makes them again. On Geist the page has to be loaded again. */
export function forgetFailures(param: ListParam, routeParams: FilterRouteParams) {
    const { answers, requests } = cacheOf(param, routeParams);
    for (const [query, answer] of answers) {
        if (answer !== FAILED) continue;
        answers.delete(query);
        requests.delete(query);
    }
}

/** All options, as far as they are known. */
export const allOptions = (param: ListParam, routeParams: FilterRouteParams): readonly unknown[] =>
    typeof param.options === 'function' ? [...cacheOf(param, routeParams).seen.values()] : param.options;

/* ------------------------------------------------------------------ */
/*  Lines of the menu                                                  */
/* ------------------------------------------------------------------ */

/** `value` of the line that opens the calendar. */
export const CUSTOM_RANGE = Symbol('custom-date-range');
/** `value` of the line that hands the typed text to the AI. */
export const AI_QUERY = Symbol('ai-filter-query');

/** One line of the menu. */
export interface FilterOption {
    /** Unique within the menu. */
    key: string;
    /** The filter that gets the value. A line that opens a filter has none, its `value` is that filter. */
    param?: AnyFilterParam;
    label: string;
    description?: ReactNode;
    value: unknown;
    isSelected: boolean;
    prefix?: ReactNode;
}

/** Values out of a list or typed by the visitor. `isInside`: the menu shows this one filter. */
function valueLines(
    param: ListParam | TextInputFilterParam,
    values: readonly unknown[],
    current: unknown,
    isInside: boolean,
): FilterOption[] {
    const options = values.filter((value) => value !== undefined);
    const hasEmpty = param.type === 'text-input' || values.includes(undefined);
    const lines = !canBeEmpty(param) ? options : hasEmpty ? values : [undefined, ...values];

    const isMulti = param.type === 'multi-select';
    const isSelected = (value: unknown) => {
        if (!isMulti || !Array.isArray(current)) return value === current || (isMulti && isInside && current === undefined);
        if (value !== undefined) return current.includes(value);
        return options.length > 0 && options.every((option) => current.includes(option));
    };
    return lines.map((value) => ({
        param,
        key: `${param.key}:${JSON.stringify(value ?? null)}`,
        label: !isMulti ? labelOf(param, value) : value === undefined ? `Any ${param.key}` : param.optionLabel(value),
        description: value === undefined || !isList(param) ? undefined : param.optionDescription?.(value),
        value,
        isSelected: isSelected(value),
    }));
}

function dateLines(param: DateRangeFilterParam, search: URLSearchParams): FilterOption[] {
    const current = valueIn(param, search);
    const empty = { param, key: `${param.key}:$any`, label: param.label(undefined), value: undefined };
    return [
        ...(canBeEmpty(param) ? [{ ...empty, isSelected: current === undefined }] : []),
        ...(param.presets ?? []).map((preset) => ({
            param,
            key: `${param.key}:${preset.label}`,
            label: preset.label,
            value: { kind: 'preset', preset },
            isSelected: current?.kind === 'preset' && current.preset.label === preset.label,
        })),
        {
            param,
            key: `${param.key}:$custom`,
            label: 'Custom Date Range',
            value: CUSTOM_RANGE,
            isSelected: current?.kind === 'custom',
        },
    ];
}

const MINUTE = 60_000;

/** What has been typed, as a range, when it can be read as one. */
function typedDateLine(
    param: DateRangeFilterParam,
    { query, search, routeParams }: OptionQuery,
): FilterOption[] {
    const range = parseRange(query, param.options?.({ params: routeParams }), true);
    if (!range) return [];
    const value = { kind: 'custom' as const, ...range };
    const current = valueIn(param, search);
    const isSelected =
        current?.kind === 'custom' &&
        Math.abs(+current.from - +range.from) < MINUTE &&
        Math.abs(+current.to - +range.to) < MINUTE;
    return [{ param, key: `${param.key}:$parsed`, label: param.label(value), value, isSelected }];
}

const booleanLine = (param: BooleanFilterParam, search: URLSearchParams): FilterOption => ({
    param,
    key: `${param.key}:true`,
    label: param.key,
    description: param.description,
    value: true,
    isSelected: valueIn(param, search) !== undefined,
});

function matching(query: string, lines: FilterOption[]): FilterOption[] {
    const text = query.trim().toLocaleLowerCase();
    return lines.filter(({ label, value }) =>
        [label, typeof value === 'string' ? value : ''].some((part) => part.toLocaleLowerCase().includes(text)),
    );
}

export interface OptionQuery {
    query: string;
    search: URLSearchParams;
    routeParams: FilterRouteParams;
}

/** The lines inside one filter, and the request that will bring more of them. */
export function optionsOf(
    param: AnyFilterParam,
    context: OptionQuery,
): { lines: FilterOption[]; request?: Promise<void> } {
    const { query, search, routeParams } = context;
    switch (param.type) {
        case 'text-input':
            return { lines: valueLines(param, [query || undefined], valueIn(param, search), true) };
        case 'boolean':
            return { lines: matching(query, [booleanLine(param, search)]) };
        case 'date-range': {
            const lines = dateLines(param, search);
            return { lines: query ? [...typedDateLine(param, context), ...matching(query, lines)] : lines };
        }
        case 'select':
        case 'multi-select': {
            const answer = lookUp(param, query, routeParams);
            const request = 'then' in answer ? answer : undefined;
            const linesFor = (options: readonly unknown[]) =>
                valueLines(param, options, valueIn<unknown>(param, search), true);
            if (!query) return { lines: 'then' in answer ? [] : linesFor(answer), request };
            // What came for this query is among them. The rest helps until it is here.
            const seen = [...cacheOf(param, routeParams).seen.values()];
            return { lines: matching(query, linesFor(seen)), request };
        }
        default:
            return { lines: [] };
    }
}

/** The filters by name. Typing also finds the values inside them. */
export function optionsOfAll(params: readonly AnyFilterParam[], context: OptionQuery): FilterOption[] {
    const { query, search, routeParams } = context;
    const lines = params.map((param): FilterOption =>
        param.type === 'boolean'
            ? booleanLine(param, search)
            : { key: param.key, label: param.key, value: param, isSelected: false },
    );
    if (!query) return lines;

    const typed: FilterOption[] = [];
    for (const param of params) {
        if (param.type === 'date-range') {
            lines.push(...dateLines(param, search).filter(({ value }) => value !== undefined));
            typed.push(...typedDateLine(param, context));
        } else if (isList(param)) {
            const seen = [...cacheOf(param, routeParams).seen.values()];
            const values = valueLines(param, seen, valueIn<unknown>(param, search), false);
            lines.push(...values.filter(({ value }) => value !== undefined));
        }
    }
    return [...typed, ...matching(query, lines)];
}
