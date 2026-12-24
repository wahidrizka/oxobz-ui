import type { ReactNode } from 'react';

/** Query parameters by name. One that occurs more than once holds a list. */
export type FilterSearchParams = Record<string, string | string[] | undefined>;

/** Parameters of the route, as `useParams()` of Next.js gives them. */
export type FilterRouteParams = Readonly<Record<string, string | string[] | undefined>>;

/* ------------------------------------------------------------------ */
/*  The filters                                                        */
/* ------------------------------------------------------------------ */

/** What all filters have in common. */
export interface FilterParamBase<Value> {
    /** Name of the filter, as people see it. Names in one bar must differ. */
    key: string;
    /** Text for a value. Without a value it says so, for example "All Branches". */
    label(value: Value | undefined): string;
    /** Query parameters for a value. Name only those that belong to this filter. */
    encode(value: Value | undefined): FilterSearchParams;
    /** Value in the query parameters, or `undefined` when they hold no valid one. */
    decode(params: FilterSearchParams): Value | undefined;
    /** Value while the query holds none. */
    default?: Value;
    /** Always in the bar, ahead of the other filters, and without a remove button. */
    persistent?: boolean;
    /** A useful first value. It waits in the bar as a dashed pill until someone takes it. */
    suggestion?(context: { params: FilterRouteParams }): Value | undefined | Promise<Value | undefined>;
}

export interface FilterOptionsContext {
    /** What has been typed so far, `''` at first. */
    query: string;
    /** `routeParams` of the bar. */
    params: FilterRouteParams;
}

/** The choices, or a function that looks them up. A promise is asked for once for each `query` and `params`. */
export type FilterOptionSource<Value> =
    | readonly Value[]
    | ((context: FilterOptionsContext) => readonly Value[] | Promise<readonly Value[]>);

/** One value out of a list. */
export interface SelectFilterParam<Value> extends FilterParamBase<Value> {
    type: 'select';
    options: FilterOptionSource<Value>;
    /** Explains an option in a tooltip beside it. */
    optionDescription?(option: Value): ReactNode;
}

/** Any number of values out of a list. No value at all means all of them, an empty list none. */
export interface MultiSelectFilterParam<Option> extends FilterParamBase<Option[]> {
    type: 'multi-select';
    options: FilterOptionSource<Option>;
    /** Text of one option. */
    optionLabel(option: Option): string;
    /** Explains an option in a tooltip beside it. */
    optionDescription?(option: Option): ReactNode;
}

/** On or off, `true` or `undefined`. Its name says it all, so its pill leaves out the label. */
export interface BooleanFilterParam extends FilterParamBase<true> {
    type: 'boolean';
    /** Explains the filter in a tooltip beside its name in the menu. */
    description?: ReactNode;
}

/** A text of the visitor's own, typed in the menu. */
export interface TextInputFilterParam extends FilterParamBase<string> {
    type: 'text-input';
}

/** A search field at the start of the bar. Its placeholder is the label without a value. A bar has one at most. */
export interface TextSearchFilterParam extends FilterParamBase<string> {
    type: 'text-search';
}

/** Shows what holds for the page. Its value comes from `readonlyValues`, never from the URL. */
export interface ReadonlyFilterParam<Value> extends FilterParamBase<Value> {
    type: 'readonly';
    /** Explains the value in a card, on hover and on focus. Needs a `ContextCardProvider`. */
    note?: ReactNode;
}

export interface DateRangePreset {
    /** Text in the menu. In the URL it stands in lower case with dashes. */
    label: string;
    /** The range, worked out each time it is needed. */
    range: () => { from: Date; to: Date };
}

export type DateRangeValue =
    | { kind: 'preset'; preset: DateRangePreset }
    | { kind: 'custom'; from: Date; to: Date };

export interface DateRangeOptions {
    /** Earliest moment of a custom range. */
    minValue?: Date;
    /** Latest moment of a custom range. */
    maxValue?: Date;
    /** Reads and writes dates in this IANA time zone instead of the visitor's own. */
    pinnedTimezone?: string;
    /** `false`: whole days only. @default true */
    showTimeInput?: boolean;
}

/** One of the presets, or two dates out of a calendar or typed as text. */
export interface DateRangeFilterParam extends FilterParamBase<DateRangeValue> {
    type: 'date-range';
    presets?: readonly DateRangePreset[];
    /** Limits and time zone of custom ranges. */
    options?(context: { params: FilterRouteParams }): DateRangeOptions;
}

/** A filter with values of the type `Value`: `string[]` for a multi-select, `DateRangeValue` for dates, `true` for on/off. */
export type FilterParam<Value> =
    | SelectFilterParam<Value>
    | ReadonlyFilterParam<Value>
    | (Value extends readonly unknown[] ? MultiSelectFilterParam<Value[number]> : never)
    | (string extends Value ? TextInputFilterParam | TextSearchFilterParam : never)
    | (DateRangeValue extends Value ? DateRangeFilterParam : never)
    | (true extends Value ? BooleanFilterParam : never);

/** A filter whatever its values are. */
export type AnyFilterParam =
    | SelectFilterParam<unknown>
    | MultiSelectFilterParam<unknown>
    | BooleanFilterParam
    | TextInputFilterParam
    | TextSearchFilterParam
    | ReadonlyFilterParam<unknown>
    | DateRangeFilterParam;

// A union of all kinds does not say which value `label` and `encode` take.
export const labelOf = (param: FilterParamBase<unknown>, value: unknown) => param.label(value);
export const encodeOf = (param: FilterParamBase<unknown>, value: unknown) => param.encode(value);

/** A persistent filter with a default is never empty. */
export const canBeEmpty = (param: AnyFilterParam): boolean => !param.persistent || param.default === undefined;

/* ------------------------------------------------------------------ */
/*  Values in the query                                                */
/* ------------------------------------------------------------------ */

export function readParams(search: URLSearchParams): FilterSearchParams {
    const params: FilterSearchParams = {};
    for (const key of new Set(search.keys())) {
        const values = search.getAll(key);
        params[key] = values.length > 1 ? values : values[0];
    }
    return params;
}

/** The value that the bar shows. On Geist a persistent filter shows its default only when `decode` gives it. */
export const valueIn = <Value>(param: FilterParamBase<Value>, search: URLSearchParams): Value | undefined =>
    param.decode(readParams(search)) ?? (param.persistent ? param.default : undefined);

/** The query with another value for one filter. All else in it keeps its value and its place. */
export function withValue(
    search: URLSearchParams,
    param: FilterParamBase<unknown>,
    current: unknown,
    next: unknown,
): URLSearchParams {
    const lists = new Map<string, string[]>();
    for (const key of search.keys()) lists.set(key, search.getAll(key));
    for (const key of Object.keys(param.encode(current))) {
        if (lists.has(key)) lists.set(key, []);
    }
    for (const [key, value] of Object.entries(param.encode(next))) {
        if (value !== undefined) lists.set(key, Array.isArray(value) ? value : [value]);
    }
    const result = new URLSearchParams();
    lists.forEach((values, key) => values.forEach((value) => result.append(key, value)));
    return result;
}

const slugOf = (label: string) => label.toLowerCase().replace(/ /g, '-');

/** A date range as text for the URL: `last-7-days`, or two times in milliseconds. */
export function encodeDateRangeValue(value: DateRangeValue | undefined): string | undefined {
    if (!value) return undefined;
    return value.kind === 'preset'
        ? slugOf(value.preset.label)
        : `${value.from.getTime()}-${value.to.getTime()}`;
}

/** Reads what `encodeDateRangeValue` wrote. `presets` are those of the filter. */
export function decodeDateRangeValue(
    text: string | string[] | undefined,
    presets: readonly DateRangePreset[] = [],
): DateRangeValue | undefined {
    if (typeof text !== 'string') return undefined;
    const preset = presets.find(({ label }) => slugOf(label) === text);
    if (preset) return { kind: 'preset', preset };
    const match = /^(-?\d+)-(-?\d+)$/.exec(text);
    if (!match) return undefined;
    const [from, to] = [match[1], match[2]].map((time) => new Date(Number(time)));
    // Around the last day that a date can hold (8.64e15) the calendar has no month to draw. Production
    // lets every number through, and such a link takes its page down.
    return Math.max(Math.abs(+from), Math.abs(+to)) < 8e15 ? { kind: 'custom', from, to } : undefined;
}
