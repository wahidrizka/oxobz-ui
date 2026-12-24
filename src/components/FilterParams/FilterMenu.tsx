'use client';

import {
    useEffect,
    useId,
    useMemo,
    useRef,
    useState,
    type PointerEvent,
    type ReactNode,
    type SyntheticEvent,
} from 'react';
import { Check, ChevronDownSmall, ChevronRight, Cross, InformationFillSmall, VercelAgent } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { useLayoutEffect } from '../../utils/use-layout-effect';
import { Checkbox } from '../Checkbox';
import { Skeleton } from '../Skeleton';
import { Tooltip } from '../Tooltip';
import { FilterCalendar } from './FilterCalendar';
import {
    AI_QUERY,
    CUSTOM_RANGE,
    allOptions,
    forgetFailures,
    isList,
    lookUp,
    optionsOf,
    optionsOfAll,
    type FilterOption,
} from './filter-options';
import {
    canBeEmpty,
    valueIn,
    type AnyFilterParam,
    type DateRangeValue,
    type FilterRouteParams,
} from './filter-params';
import { allowRange, parseRange, type DateRange } from './parse-range';
import { setParam } from './search-params';
import styles from './FilterMenu.module.css';

/** What a bar hands to each of its menus. */
export interface FilterMenuSettings {
    routeParams: FilterRouteParams;
    /** Content before the text of a line. Without any the menu shows its own, if there is one. */
    renderOptionPrefix?: (option: FilterOption) => ReactNode;
    /** Content at the end of a line, in place of the check or the arrow. */
    renderOptionSuffix?: (option: FilterOption) => ReactNode;
}

export interface FilterMenuProps extends FilterMenuSettings {
    /** The query of the page. */
    search: URLSearchParams;
    /** The filters to choose from. */
    params?: readonly AnyFilterParam[];
    /** The one filter whose pill was opened. */
    param?: AnyFilterParam;
    onAiQuery?: (query: string) => void;
    onClose: () => void;
}

/** After the answer of a server the current line stays where it is, with the same content. */
function keepInPlace(lines: FilterOption[], line: FilterOption | undefined, index: number): FilterOption[] {
    const from = lines.findIndex(({ key }) => key === line?.key);
    if (from === -1 || from === index || index >= lines.length) return lines;
    const kept = [...lines];
    [kept[index], kept[from]] = [kept[from], kept[index]];
    return kept;
}

const rangeOf = (value: DateRangeValue): DateRange => (value.kind === 'preset' ? value.preset.range() : value);

/** Id of the text of a line. */
const lineId = (key: string) =>
    `filter-option-${key.replace(/[^a-zA-Z0-9-]/g, (char) => `_${char.codePointAt(0)?.toString(16)}_`)}`;

/** The list of filters, or the values of one of them, with a field to search in it. */
export function FilterMenu({
    search,
    params,
    param: ownParam,
    onAiQuery,
    onClose,
    routeParams,
    renderOptionPrefix,
    renderOptionSuffix,
}: FilterMenuProps) {
    const [query, setQuery] = useState('');
    const [chosenParam, setChosenParam] = useState<AnyFilterParam | null>(null);
    const [isPickingDates, setIsPickingDates] = useState(false);
    const [active, setActive] = useState(0);
    /** The line whose checkbox is under the pointer. */
    const [overCheckbox, setOverCheckbox] = useState<string | null>(null);
    /** Goes up when a server has answered. */
    const [answers, setAnswers] = useState(0);

    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const listId = useId();
    // A line that comes under a resting pointer, because the list has changed, waits for the pointer to move.
    const pointer = useRef<{ hasMoved: boolean; line: number | null }>({ hasMoved: false, line: null });
    const restPointer = () => {
        pointer.current = { hasMoved: false, line: null };
    };
    const usesKeyboard = useRef(false);
    const param = chosenParam ?? ownParam;

    // Gets all options once, so that typing finds them too.
    useEffect(() => {
        let isOpen = true;
        for (const item of params ?? []) {
            const answer = isList(item) ? lookUp(item, '', routeParams) : [];
            if ('then' in answer) answer.then(() => isOpen && setAnswers((count) => count + 1));
        }
        return () => {
            isOpen = false;
        };
    }, [params, routeParams]);
    useEffect(
        () => () => {
            for (const item of params ?? (ownParam ? [ownParam] : [])) {
                if (isList(item)) forgetFailures(item, routeParams);
            }
        },
        [params, ownParam, routeParams],
    );

    const hasAi = Boolean(onAiQuery);
    const { lines, request } = useMemo(() => {
        const context = { query, search, routeParams };
        if (param) return optionsOf(param, context);
        const all = optionsOfAll(params ?? [], context);
        const label = query.trim();
        if (label && hasAi) {
            const prefix = <VercelAgent color="gray-900" />;
            all.push({ key: '$ai', prefix, label, value: AI_QUERY, isSelected: false });
        }
        return { lines: all, request: undefined };
        // An answer changes what the lookups give.
    }, [param, params, query, search, routeParams, hasAi, answers]);

    useEffect(() => {
        let isOpen = true;
        request?.then(() => isOpen && setAnswers((count) => count + 1));
        return () => {
            isOpen = false;
        };
    }, [request]);

    const [shown, setShown] = useState({ lines, options: lines, answers });
    if (shown.lines !== lines) {
        const isAnswer = shown.answers !== answers;
        const options = isAnswer ? keepInPlace(lines, shown.options[active], active) : lines;
        setShown({ lines, options, answers });
    }
    const { options } = shown;
    useLayoutEffect(restPointer, [options]);

    const dates = param?.type === 'date-range' ? param : undefined;
    const dateOptions = useMemo(() => dates?.options?.({ params: routeParams }), [dates, routeParams]);
    const dateValue = dates && valueIn(dates, search);
    const typedRange = useMemo(
        () => (isPickingDates && query ? parseRange(query, dateOptions) : null),
        [isPickingDates, query, dateOptions],
    );

    const total = param && isList(param) ? allOptions(param, routeParams).length : 0;
    const values = param?.type === 'multi-select' ? valueIn(param, search) : undefined;
    const count = values?.length ?? total;

    const restart = () => {
        setQuery('');
        setActive(0);
        inputRef.current?.focus();
    };

    const apply = (target: AnyFilterParam, value: unknown) => {
        setParam(target, value);
        if (target.type === 'multi-select') {
            inputRef.current?.focus();
            setQuery('');
        } else onClose();
    };

    const choose = ({ param: target, value, isSelected }: FilterOption) => {
        if (value === AI_QUERY) {
            onAiQuery?.(query.trim());
            onClose();
        } else if (value === CUSTOM_RANGE) {
            if (target && target !== param) setChosenParam(target);
            setIsPickingDates(true);
            restart();
        } else if (!target) {
            setChosenParam(params?.find((item) => item === value) ?? null);
            restart();
        } else if (target.type !== 'multi-select') {
            apply(target, isSelected && canBeEmpty(target) ? undefined : value);
        } else if (value === undefined) {
            apply(target, isSelected ? [] : target.default && allOptions(target, routeParams));
        } else if (!param) {
            apply(target, [value]);
        } else {
            const current = valueIn(target, search) ?? allOptions(target, routeParams);
            apply(target, isSelected ? current.filter((option) => option !== value) : [...current, value]);
        }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
        usesKeyboard.current = true;
        // Enter that ends the writing of a Chinese or Japanese word is not meant for the list.
        if (event.isComposing) return;
        if (event.key === 'Backspace' && !query) {
            if (isPickingDates && event.target === inputRef.current) setIsPickingDates(false);
            else if (chosenParam && !isPickingDates) {
                setChosenParam(null);
                setActive(0);
            }
            return;
        }
        if (isPickingDates) return;
        if (event.key === 'Enter') {
            // On Geist it takes the current line here too, instead of closing the menu.
            if (event.target instanceof Element && event.target.closest('[data-filter-popover-control]')) return;
            event.preventDefault();
            if (options[active]) choose(options[active]);
            return;
        }
        const step = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
        if (!step) return;
        event.preventDefault();
        const next = Math.max(0, Math.min(active + step, options.length - 1));
        setActive(next);
        restPointer();
        listRef.current
            ?.querySelector(`[data-index="${next}"]`)
            ?.scrollIntoView({ behavior: 'instant', block: 'nearest' });
    };
    // Of the whole page: the keys work wherever the focus is while the menu is open.
    useEffect(() => {
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    });

    const handlePointerMove = () => {
        const { line } = pointer.current;
        pointer.current = { hasMoved: true, line: null };
        usesKeyboard.current = false;
        if (line !== null) setActive(line);
    };
    const handlePointerOver = ({ target }: PointerEvent) => {
        const row = target instanceof Element ? target.closest<HTMLElement>('[data-index]') : null;
        const line = Number(row?.dataset.index);
        if (!row || line === active) return;
        // The lines of a multi-select do not wait. On Geist not even for someone who types, and Enter takes the wrong one.
        const isFree = param?.type === 'multi-select' ? !usesKeyboard.current : pointer.current.hasMoved;
        pointer.current = { hasMoved: false, line: isFree ? null : line };
        if (isFree) setActive(line);
    };

    const renderLine = (option: FilterOption, index: number) => {
        const prefix = renderOptionPrefix?.(option) ?? option.prefix;
        const descriptionId = `filter-option-description-${option.key.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
        const row = {
            description: option.description ? (
                <Description id={descriptionId}>{option.description}</Description>
            ) : null,
            describedBy: option.description ? descriptionId : undefined,
            index,
            isActive: index === active,
            option,
            prefix,
        };
        if (param?.type !== 'multi-select') {
            return (
                <Line
                    key={option.key}
                    {...row}
                    isInside={Boolean(param)}
                    onClick={() => choose(option)}
                    suffix={renderOptionSuffix?.(option)}
                />
            );
        }
        const isAny = option.value === undefined;
        const toggle = () => choose(option);
        // The checkbox checks and unchecks. The text leaves this value as the only one, or takes all of them.
        let action = { hint: 'Only', run: () => apply(param, [option.value]) };
        if (isAny || count === 0) action = { hint: 'Check', run: toggle };
        else if (option.isSelected && count < total) {
            action = { hint: 'Check All', run: () => apply(param, [...allOptions(param, routeParams)]) };
        }
        if (overCheckbox === option.key) action.hint = option.isSelected ? 'Uncheck' : 'Check';
        return (
            <CheckLine
                key={option.key}
                {...row}
                hint={isAny ? undefined : action.hint}
                isIndeterminate={isAny && !option.isSelected && count > 0}
                onCheck={toggle}
                onClick={action.run}
                onOverCheckbox={(isOver) => setOverCheckbox(isOver ? option.key : null)}
            />
        );
    };

    const activeLine = isPickingDates ? undefined : options[active];
    const activeId = activeLine && lineId(activeLine.key);
    const isLoading = options.length === 0 && (Boolean(request) || (!query && param?.type !== 'text-input'));
    const prompt = `Filter ${param ? 'to' : 'by'}…`;
    return (
        <div className={cn(styles.menu, isPickingDates && styles.hasCalendar)}>
            <div className={styles.top}>
                {chosenParam ? (
                    <button
                        className={styles.back}
                        onClick={() => {
                            setActive(0);
                            setChosenParam(null);
                            setIsPickingDates(false);
                            inputRef.current?.focus();
                        }}
                        tabIndex={-1}
                        type="button"
                    >
                        <span className={styles.backLabel}>{chosenParam.key}</span>
                        <span className={styles.icon}>
                            <ChevronDownSmall />
                        </span>
                    </button>
                ) : null}
                <label className={styles.field}>
                    <input
                        ref={inputRef}
                        /* On Geist a screen reader is silent while the arrow keys go through the list. */
                        aria-activedescendant={
                            param?.type === 'multi-select' ? activeId && `${activeId}-checkbox` : activeId
                        }
                        aria-controls={isPickingDates ? undefined : listId}
                        /* The label around it is empty, and that hides the placeholder from screen readers. */
                        aria-label={isPickingDates ? 'Date range' : prompt}
                        className={styles.input}
                        onBlur={({ target, relatedTarget }) => {
                            // The arrow keys need the focus here, wherever a click went.
                            if (!relatedTarget?.closest('[data-calendar-footer], [data-filter-popover-control]')) {
                                target.focus();
                            }
                        }}
                        onChange={(event) => {
                            setActive(0);
                            setQuery(event.target.value);
                        }}
                        placeholder={isPickingDates ? 'Jan 1 - Jan 12…' : prompt}
                        value={query}
                    />
                </label>
                <button
                    aria-label="Close"
                    className={styles.close}
                    data-filter-popover-control
                    onClick={onClose}
                    type="button"
                >
                    <Cross />
                </button>
            </div>
            <hr className={styles.line} />
            {dates && isPickingDates ? (
                <div className={styles.calendar}>
                    <FilterCalendar
                        onSelect={(range) => {
                            const allowed = allowRange(range, dateOptions);
                            if (allowed) apply(dates, { kind: 'custom', ...allowed });
                        }}
                        options={dateOptions}
                        preview={typedRange}
                        value={dateValue && rangeOf(dateValue)}
                    />
                </div>
            ) : (
                <div
                    ref={listRef}
                    className={styles.list}
                    id={listId}
                    onPointerMove={handlePointerMove}
                    onPointerOver={handlePointerOver}
                >
                    {options.map(renderLine)}
                    {isLoading ? (
                        <>
                            <span aria-label="Loading" />
                            {[100, 160, 120].map((width) => (
                                <div key={width} aria-hidden="true" className={styles.loading}>
                                    <Skeleton height={16} width={width} />
                                </div>
                            ))}
                        </>
                    ) : null}
                    {options.length === 0 && !isLoading && query ? (
                        <div className={styles.empty} role="status">
                            No matches found.
                        </div>
                    ) : null}
                </div>
            )}
        </div>
    );
}

const keepFromLine = (event: SyntheticEvent) => {
    event.preventDefault();
    event.stopPropagation();
};

/**
 * A dot with more about a line. A click on it does not choose the line, nor does one on the
 * tooltip: on Geist the tooltip lets it through, and a finger on the dot sets the filter.
 */
function Description({ id, children }: { id: string; children: ReactNode }) {
    return (
        <>
            <Tooltip
                maxWidth="280px"
                onClick={keepFromLine}
                onPointerDown={keepFromLine}
                tabIndex={null}
                text={children}
            >
                <span aria-hidden="true" className={styles.description} data-filter-description="">
                    <InformationFillSmall className={styles.descriptionIcon} />
                </span>
            </Tooltip>
            {/* Not part of the name of the line. On Geist it is read twice. */}
            <span hidden id={id}>
                {children}
            </span>
        </>
    );
}

interface LineProps {
    option: FilterOption;
    index: number;
    isActive: boolean;
    prefix: ReactNode;
    description: ReactNode;
    describedBy: string | undefined;
    onClick: () => void;
}

const Highlight = () => <span aria-hidden="true" className={styles.highlight} />;

/** A line that opens a filter or picks a value. */
function Line({
    option,
    index,
    isActive,
    prefix,
    suffix,
    description,
    describedBy,
    isInside,
    onClick,
}: LineProps & { suffix: ReactNode; isInside: boolean }) {
    const { param, value } = option;
    const isFilter = !param && value !== AI_QUERY;
    return (
        <button
            aria-describedby={describedBy}
            /* The check beside the text has no name. */
            aria-pressed={option.isSelected || undefined}
            className={cn(styles.option, Boolean(prefix) && styles.hasPrefix)}
            data-index={index}
            id={lineId(option.key)}
            onClick={onClick}
            tabIndex={-1}
            type="button"
        >
            {isActive ? <Highlight /> : null}
            {prefix ? <span className={styles.prefix}>{prefix}</span> : null}
            {!isInside && param && param.type !== 'boolean' ? (
                <span className={styles.filterName}>{param.key} </span>
            ) : null}
            <span className={styles.text}>
                <span className={styles.label}>{option.label}</span>
                {description}
            </span>
            {suffix ? (
                <span className={styles.suffix}>{suffix}</span>
            ) : option.isSelected ? (
                <span className={styles.check}>
                    <Check />
                </span>
            ) : isFilter || value === CUSTOM_RANGE ? (
                <span className={styles.arrow}>
                    <ChevronRight />
                </span>
            ) : null}
        </button>
    );
}

/** A line of a multi-select. */
function CheckLine({
    option,
    index,
    isActive,
    prefix,
    description,
    describedBy,
    hint,
    isIndeterminate,
    onCheck,
    onClick,
    onOverCheckbox,
}: LineProps & {
    /** What a click does, shown on hover. */
    hint: string | undefined;
    isIndeterminate: boolean;
    onCheck: () => void;
    onOverCheckbox: (isOver: boolean) => void;
}) {
    const id = lineId(option.key);
    const isAny = option.value === undefined;
    return (
        <div className={styles.checkOption} data-index={index}>
            {isActive ? <Highlight /> : null}
            <div
                className={styles.checkbox}
                onMouseEnter={() => onOverCheckbox(true)}
                onMouseLeave={() => onOverCheckbox(false)}
            >
                <Checkbox
                    aria-describedby={describedBy}
                    aria-labelledby={id}
                    checked={option.isSelected}
                    className={styles.checkboxLabel}
                    id={`${id}-checkbox`}
                    indeterminate={isIndeterminate}
                    onChange={onCheck}
                    tabIndex={-1}
                />
            </div>
            <button
                aria-describedby={describedBy}
                aria-label={hint ? `${option.label}. ${hint}` : undefined}
                className={cn(styles.checkText, isAny && styles.isAny)}
                data-index={index}
                onClick={onClick}
                tabIndex={-1}
                type="button"
            >
                {prefix ? <span className={styles.checkPrefix}>{prefix}</span> : null}
                {isAny ? (
                    <span className={cn(styles.checkLabel, styles.label)} id={id}>
                        {option.label}
                    </span>
                ) : (
                    <span className={cn(styles.checkLabel, styles.text)}>
                        {/* Names the checkbox. On Geist the hint is in that name, and the box does something else. */}
                        <span className={styles.label} id={id}>
                            {option.label}
                        </span>
                        {description}
                    </span>
                )}
                {hint ? (
                    <span aria-hidden="true" className={styles.hint}>
                        {hint}
                    </span>
                ) : null}
            </button>
        </div>
    );
}
