'use client';

import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { useDateFormatter, useHover, useLocale, usePress } from 'react-aria';
import { ChevronLeft, ChevronRight } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { Button } from '../Button';
import { add, endOf, isSameDay, startOf, type WeekDayIndex } from './calendar-dates';
import { FULL_DATE, type RangeCalendar } from './use-range-calendar';
import styles from './CalendarGrid.module.css';

/**
 * The visible texts are English in every locale, in the reader's own variant
 * when that is an English one. The labels for screen readers do follow the locale.
 */
function formatText(date: Date, options: Intl.DateTimeFormatOptions): string {
    const language = navigator.languages[0] ?? '';
    return new Intl.DateTimeFormat(/^en\b/.test(language) ? language : 'en-US', options).format(
        date,
    );
}

function Cell({ state, date }: { state: RangeCalendar; date: Date }) {
    const ref = useRef<HTMLSpanElement>(null);
    const range = state.highlightedRange;
    const isDisabled = state.isOutside(date);
    const isTooFar = state.isTooFar(date);
    const isFocused = state.isFocused && isSameDay(date, state.focusedDate);
    const isToday = isSameDay(date, new Date());
    const isSelected = range !== null && date >= range.start && date <= range.end;
    const isStart = range !== null && isSameDay(date, range.start);
    const isEnd = range !== null && isSameDay(date, range.end);

    let label = useDateFormatter(FULL_DATE).format(date);
    if (isToday) label = `Today, ${label}`;
    if (isSelected) label += ' selected';
    if (isFocused && !state.isSingle) {
        label += ` (Click to ${state.anchorDate ? 'finish' : 'start'} selecting date range)`;
    }

    const { pressProps } = usePress({
        onPress() {
            if (isDisabled) return;
            state.selectDate(date);
            state.setFocusedDate(date);
        },
    });

    // A finger tap leaves `:hover` behind; React Aria tells it from the mouse.
    const { hoverProps, isHovered } = useHover({});

    useEffect(() => {
        if (isFocused) ref.current?.focus();
    }, [isFocused]);

    return (
        <td
            role="gridcell"
            aria-disabled={isDisabled || undefined}
            aria-selected={isSelected}
            className={cn(styles.cell, isStart && styles.rangeStart, isEnd && styles.rangeEnd)}
            onMouseEnter={isDisabled ? undefined : () => state.highlightDate(date)}
        >
            <span
                {...pressProps}
                {...hoverProps}
                ref={ref}
                role="button"
                tabIndex={isDisabled ? undefined : isSameDay(date, state.focusedDate) ? 0 : -1}
                aria-disabled={isDisabled || undefined}
                aria-label={label}
                data-testid={`calendar/cell/date-${date.getDate()}`}
                onFocus={() => {
                    if (!isDisabled) state.setFocusedDate(date);
                }}
                className={cn(
                    styles.day,
                    date.getMonth() !== state.currentMonth.getMonth() && styles.outsideMonth,
                    isDisabled && styles.disabled,
                    date.getDay() % 6 === 0 && styles.weekend,
                    isToday && styles.today,
                    (isStart || isEnd) && styles.endpoint,
                    isTooFar && (isToday ? styles.todayTooFar : styles.tooFar),
                    isFocused && styles.focused,
                    isHovered && styles.hovered,
                )}
            >
                {date.getDate()}
            </span>
        </td>
    );
}

export interface CalendarGridProps {
    state: RangeCalendar;
    weekStart: WeekDayIndex;
    /** Tighter rows, used by the compact calendar. */
    compact: boolean;
}

/** Month title, the two arrows and the grid of days. */
export function CalendarGrid({ state, weekStart, compact }: CalendarGridProps) {
    const titleId = useId();
    const captionId = useId();
    const { direction } = useLocale();

    const first = startOf(state.currentMonth, 'month');
    const lead = (first.getDay() - weekStart + 7) % 7;
    const weeks = Math.ceil((lead + endOf(first, 'month').getDate()) / 7);
    const week = (index: number) =>
        Array.from(
            { length: 7 },
            (_, day) =>
                new Date(first.getFullYear(), first.getMonth(), 1 - lead + index * 7 + day),
        );
    const row = cn(styles.row, compact && styles.rowCompact);

    // Enter and space are not here: the press handler of the day takes them.
    const onKeyDown = (event: KeyboardEvent) => {
        const { focusedDate, focusCell } = state;
        const forward = direction === 'rtl' ? -1 : 1;
        const keys: Partial<Record<string, () => void>> = {
            Home: () => focusCell(startOf(focusedDate, 'month')),
            End: () => focusCell(endOf(focusedDate, 'month')),
            PageUp: () =>
                focusCell(event.shiftKey ? add(focusedDate, { months: -12 }) : state.previousMonth),
            PageDown: () =>
                focusCell(event.shiftKey ? add(focusedDate, { months: 12 }) : state.nextMonth),
            ArrowLeft: () => focusCell(add(focusedDate, { days: -forward })),
            ArrowRight: () => focusCell(add(focusedDate, { days: forward })),
            ArrowUp: () => focusCell(add(focusedDate, { days: -7 })),
            ArrowDown: () => focusCell(add(focusedDate, { days: 7 })),
        };
        // Escape drops a half-made range; the popover hears the same key and closes.
        if (event.key === 'Escape') state.setAnchorDate(null);
        const move = keys[event.key];
        if (!move) return;
        event.preventDefault();
        move();
    };

    return (
        <div>
            <div className={styles.header} style={{ margin: '-3px 0' }}>
                <div style={{ overflow: 'hidden', marginLeft: -16, paddingLeft: 16, flex: 1 }}>
                    <h2 id={titleId} className={styles.title} style={{ whiteSpace: 'nowrap' }}>
                        {formatText(state.currentMonth, { month: 'long', year: 'numeric' })}
                    </h2>
                </div>
                {/* The arrows differ in size on purpose: 14px left, 16px and 1px over right. */}
                <Button
                    aria-label="Previous"
                    className={styles.caret}
                    disabled={!state.canGoBack}
                    onClick={() => state.focusCell(state.previousMonth)}
                    shape="circle"
                    style={{ marginLeft: 'auto' }}
                    svgOnly
                    variant="unstyled"
                >
                    <ChevronLeft
                        className={styles.caretIconPrevious}
                        style={{ transform: 'translateX(0px)' }}
                    />
                </Button>
                <Button
                    aria-label="Next"
                    className={styles.caret}
                    disabled={!state.canGoForward}
                    onClick={() => state.focusCell(state.nextMonth)}
                    shape="circle"
                    svgOnly
                    variant="unstyled"
                >
                    <ChevronRight
                        className={styles.caretIconNext}
                        style={{ transform: 'translateX(1px)' }}
                    />
                </Button>
            </div>

            <span aria-hidden="true" className={styles.headerSpacer} />

            <table
                role="grid"
                aria-describedby={state.description ? captionId : undefined}
                aria-labelledby={titleId}
                aria-multiselectable="true"
                className={styles.table}
                onBlur={() => state.setFocused(false)}
                onFocus={() => state.setFocused(true)}
                onKeyDown={onKeyDown}
            >
                <caption id={captionId} className="oxobz-sr-only">
                    {state.description}
                </caption>
                <thead className={styles.thead}>
                    <tr className={row}>
                        {week(0).map((date) => (
                            <th
                                key={date.getDay()}
                                abbr={formatText(date, { weekday: 'long' })}
                                className={styles.weekday}
                            >
                                {formatText(date, { weekday: 'narrow' })}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className={cn(styles.tbody, compact && styles.tbodyCompact)}>
                    {Array.from({ length: weeks }, (_, index) => week(index)).map((days) => (
                        <tr key={+days[0]} className={row}>
                            {days.map((date) => (
                                <Cell key={+date} date={date} state={state} />
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
