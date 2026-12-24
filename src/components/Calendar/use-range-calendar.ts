import { useEffect, useRef, useState } from 'react';
import { useDateFormatter } from 'react-aria';
import { announce } from '@react-aria/live-announcer';
import { add, endOf, isSameDay, makeRange, now, startOf, type RangeValue } from './calendar-dates';

const LONG_DATE = { month: 'long', day: 'numeric', year: 'numeric' } as const;
export const FULL_DATE = { weekday: 'long', ...LONG_DATE } as const;

export interface RangeCalendarOptions {
    value: RangeValue<Date> | null;
    onChange: (value: RangeValue<Date> | null) => void;
    minValue?: Date;
    maxValue?: Date;
    /** One click picks one day. */
    isSingle: boolean;
    /** Longest range in milliseconds. */
    maxLength: number;
}

export type RangeCalendar = ReturnType<typeof useRangeCalendar>;

/**
 * State of the month grid, ported from the live bundle (24 Dec 2026).
 *
 * Production dropped `@react-stately/calendar` for a small hook of its own on
 * native dates. The two differ in which day a month change focuses and in
 * dragging, which selects nothing here. The hook lives outside the popover, so
 * the month and the focused day are still there the next time it opens.
 */
export function useRangeCalendar({
    value,
    onChange,
    minValue,
    maxValue,
    isSingle,
    maxLength,
}: RangeCalendarOptions) {
    const [anchorDate, setAnchorDate] = useState<Date | null>(null);
    // A day that can be picked, or no day of the grid would be in the Tab order.
    const [currentMonth, setCurrentMonth] = useState(() => {
        const date = value?.start ?? now();
        if (minValue && date < minValue) return minValue;
        return maxValue && date > maxValue ? maxValue : date;
    });
    const [focusedDate, setFocusedDate] = useState(currentMonth);
    const [isFocused, setFocused] = useState(true);
    const monthFormatter = useDateFormatter({ month: 'long', year: 'numeric' });
    const longFormatter = useDateFormatter(LONG_DATE);
    const fullFormatter = useDateFormatter(FULL_DATE);

    const min = minValue && startOf(minValue, 'day');
    const max = maxValue && endOf(maxValue, 'day');
    const isOutside = (date: Date) => Boolean((min && date < min) || (max && date > max));

    const focusCell = (date: Date) => {
        if (+startOf(date, 'month') !== +startOf(currentMonth, 'month')) {
            setCurrentMonth(startOf(date, 'month'));
        }
        if (!isOutside(date)) setFocusedDate(date);
    };
    const setValue = (next: RangeValue<Date> | null) => {
        setAnchorDate(null);
        onChange(next);
    };

    // Production never highlights a range past today, and turns one that starts later around
    // (Dec 28 to 31 shows as Dec 24 to 28). Not copied.
    const highlightedRange = anchorDate
        ? makeRange(anchorDate, focusedDate)
        : value && makeRange(value.start, value.end);

    let description = '';
    if (highlightedRange && !anchorDate) {
        const { start, end } = highlightedRange;
        description = isSameDay(start, end)
            ? `Selected Date: ${fullFormatter.format(start)}`
            : `Selected Range: ${longFormatter.format(start)} to ${longFormatter.format(end)}`;
    }

    // Screen readers hear a new selection, and a new month unless the focus moved with it.
    const announced = useRef({ currentMonth, description });
    useEffect(() => {
        const previous = announced.current;
        announced.current = { currentMonth, description };
        if (previous.currentMonth !== currentMonth && !isFocused) {
            announce(monthFormatter.format(currentMonth));
        }
        if (previous.description !== description && description) announce(description);
    });

    const previousMonth = add(currentMonth, { months: -1 });
    const nextMonth = add(currentMonth, { months: 1 });

    return {
        value,
        setValue,
        anchorDate,
        setAnchorDate,
        currentMonth,
        previousMonth,
        nextMonth,
        canGoBack: !(min && endOf(previousMonth, 'month') < min),
        canGoForward: !isOutside(startOf(nextMonth, 'month')),
        focusedDate,
        setFocusedDate,
        focusCell,
        isFocused,
        setFocused,
        highlightedRange,
        description,
        isOutside,
        /** Too many days from the first click. Such a day can still be picked: the range is cut. */
        isTooFar: (date: Date) =>
            anchorDate !== null && Math.abs(+date - +anchorDate) > maxLength,
        isSingle,
        selectDate(date: Date) {
            const first = isSingle ? date : anchorDate;
            if (first) setValue(makeRange(first, date, minValue, maxValue));
            else setAnchorDate(date);
        },
        highlightDate(date: Date) {
            if (anchorDate) setFocusedDate(date);
        },
    };
}
