'use client';

import { useEffect, useState } from 'react';
import { DateTime } from 'luxon';
import { ChevronLeft, ChevronRight } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { add, endOf, isSameDay, makeRange, startOf } from '../Calendar/calendar-dates';
import { CalendarInputs } from '../Calendar/CalendarInputs';
import type { DateRangeOptions } from './filter-params';
import type { DateRange } from './parse-range';
import styles from './FilterCalendar.module.css';

const isSameMonth = (a: Date, b: Date) => +startOf(a, 'month') === +startOf(b, 'month');

/** The moment at which clocks in `to` show what those in `from` show at `date`. No zone means the visitor's own. */
const moveClock = (date: Date, from?: string, to?: string) =>
    DateTime.fromJSDate(date, { zone: from }).setZone(to, { keepLocalTime: true }).toJSDate();

const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

export interface FilterCalendarProps {
    options?: DateRangeOptions;
    /** The range of the filter now. */
    value?: DateRange;
    /** What is being typed above the calendar. It is shown instead of the value, and Enter takes it. */
    preview: DateRange | null;
    onSelect: (range: DateRange) => void;
}

/** One month to pick two days in, and the fields and the Apply button of the Calendar below it. */
export function FilterCalendar({ options = {}, value, preview, onSelect }: FilterCalendarProps) {
    const { minValue, maxValue, pinnedTimezone, showTimeInput = true } = options;

    // The days are drawn in the visitor's own time zone, with the clock of a pinned one.
    const toView = (date: Date) => moveClock(date, pinnedTimezone);
    const fromView = (date: Date) => moveClock(date, undefined, pinnedTimezone);

    const today = toView(new Date());
    const min = minValue && toView(minValue);
    const max = maxValue && toView(maxValue);
    const typedFrom = preview && +toView(preview.from);
    // A day that can be picked. On Geist the arrow keys are stuck when the limits leave today out.
    const [first] = useState(() => {
        const day = toView(preview?.from ?? value?.from ?? new Date());
        return min && day < min ? min : max && day > max ? max : day;
    });
    const [month, setMonth] = useState(() => startOf(first, 'month'));
    const [current, setCurrent] = useState(first);
    /** The first of the two days, until the second one is picked. */
    const [anchor, setAnchor] = useState<Date | null>(null);
    const [picked, setPicked] = useState<DateRange | null>(null);
    const [hasArrowKeys, setHasArrowKeys] = useState(false);
    /** What the keys have done, for screen readers. The focus stays in the field, and nothing else says it. */
    const [spoken, setSpoken] = useState('');

    const [lastTyped, setLastTyped] = useState(typedFrom);
    if (typedFrom !== lastTyped) {
        setLastTyped(typedFrom);
        if (typedFrom) {
            setMonth(startOf(new Date(typedFrom), 'month'));
            setCurrent(new Date(typedFrom));
        }
    }

    const typed = preview && { from: toView(preview.from), to: toView(preview.to) };
    const selected = value && { from: toView(value.from), to: toView(value.to) };
    const wholeDays = (a: Date, b: Date): DateRange => {
        const { start, end } = makeRange(a, b, min, max);
        return { from: start, to: end };
    };
    const shown = anchor ? wholeDays(anchor, current) : (typed ?? picked ?? selected);
    const written = typed ?? picked ?? selected ?? wholeDays(first, first);

    const isDisabled = (day: Date) =>
        Boolean((min && endOf(day, 'day') < min) || (max && startOf(day, 'day') > max));

    const { format: nameOf } = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' });

    const pick = (day: Date) => {
        if (isDisabled(day)) return;
        const range = anchor && wholeDays(anchor, day);
        if (range) setPicked(range);
        setSpoken(range ? `${nameOf(range.from)} to ${nameOf(range.to)}` : `From ${nameOf(day)}`);
        setAnchor(anchor ? null : day);
        setCurrent(day);
    };

    // The focus stays in the field above, which is outside this component.
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            const { target } = event;
            const isIn = (selector: string) => target instanceof Element && target.closest(selector) !== null;
            if (isIn('[data-calendar-footer]') || event.isComposing) return;
            if (event.key === 'Enter' && !isIn('[data-filter-popover-control]')) {
                event.preventDefault();
                if (preview) onSelect(preview);
                else pick(current);
            }
            const step = STEPS[event.key];
            // In a text these two move the caret. On Geist it cannot be corrected with them.
            const isInText = target instanceof HTMLInputElement && target.value !== '' && Math.abs(step) === 1;
            if (!step || isInText) return;
            event.preventDefault();
            const day = add(current, { days: step });
            if (isDisabled(day)) return;
            setCurrent(day);
            setHasArrowKeys(true);
            setSpoken(nameOf(day));
            if (!isSameMonth(day, month)) setMonth(startOf(day, 'month'));
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    });

    const firstDay = add(month, { days: -month.getDay() });
    const lastDate = endOf(month, 'month');
    const weeks: Date[][] = [];
    for (let week = firstDay; week <= lastDate; week = add(week, { days: 7 })) {
        weeks.push(Array.from({ length: 7 }, (_, index) => add(week, { days: index })));
    }

    return (
        <div className={styles.calendar} onPointerMove={() => setHasArrowKeys(false)}>
            <div className={styles.header}>
                <h2 className={styles.month}>
                    {new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(month)}
                </h2>
                <div className={styles.steps}>
                    <button
                        aria-label="Previous month"
                        className={styles.step}
                        disabled={Boolean(min && endOf(add(month, { months: -1 }), 'month') < min)}
                        onClick={() => setMonth(add(month, { months: -1 }))}
                        tabIndex={-1}
                        type="button"
                    >
                        <ChevronLeft size={16} />
                    </button>
                    <button
                        aria-label="Next month"
                        className={styles.step}
                        disabled={Boolean(max && add(month, { months: 1 }) > max)}
                        onClick={() => setMonth(add(month, { months: 1 }))}
                        tabIndex={-1}
                        type="button"
                    >
                        <ChevronRight size={16} />
                    </button>
                </div>
            </div>
            <div className={styles.weekdays}>
                {weeks[0].map((day) => (
                    <span key={day.getDay()} className={styles.weekday}>
                        {new Intl.DateTimeFormat(undefined, { weekday: 'narrow' }).format(day)}
                    </span>
                ))}
            </div>
            {weeks.map((week) => (
                <div key={+week[0]} className={styles.week}>
                    {week.map((day) => {
                        const isStart = Boolean(shown && isSameDay(day, shown.from));
                        const isEnd = Boolean(shown && isSameDay(day, shown.to));
                        const isInRange = Boolean(shown && day >= startOf(shown.from, 'day') && day <= shown.to);
                        const isToday = isSameDay(day, today);
                        return (
                            <div
                                key={+day}
                                className={cn(
                                    styles.cell,
                                    isInRange && styles.inRange,
                                    isStart && styles.start,
                                    isEnd && styles.end,
                                )}
                            >
                                <button
                                    aria-current={isToday ? 'date' : undefined}
                                    aria-label={nameOf(day)}
                                    className={cn(
                                        styles.day,
                                        [0, 6].includes(day.getDay()) && styles.weekend,
                                        !isSameMonth(day, month) && styles.outside,
                                        isToday && styles.today,
                                        (isStart || isEnd) && styles.edge,
                                        hasArrowKeys && isSameDay(day, current) && styles.current,
                                    )}
                                    disabled={isDisabled(day)}
                                    onClick={() => pick(day)}
                                    onPointerEnter={() => {
                                        if (anchor) setCurrent(day);
                                    }}
                                    tabIndex={-1}
                                    type="button"
                                >
                                    {day.getDate()}
                                </button>
                            </div>
                        );
                    })}
                </div>
            ))}
            <div className={styles.footer} data-calendar-footer>
                <CalendarInputs
                    key={`${+written.from}-${+written.to}`}
                    endValue={fromView(written.to)}
                    horizontal={false}
                    maxValue={maxValue}
                    minValue={minValue}
                    onChange={({ start, end }) => onSelect({ from: start, to: end })}
                    pinnedTimezone={pinnedTimezone}
                    showTimeInput={showTimeInput}
                    startValue={fromView(written.from)}
                />
            </div>
            <span aria-live="polite" className="oxobz-sr-only">
                {spoken}
            </span>
        </div>
    );
}
