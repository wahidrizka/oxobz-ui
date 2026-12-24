import { DateTime } from 'luxon';
import { readPeriod } from '../Calendar/parse-period';
import type { DateRangeOptions } from './filter-params';

export interface DateRange {
    from: Date;
    to: Date;
}

const UNITS: Record<string, string> = { s: 'seconds', m: 'minutes', h: 'hours', d: 'days', w: 'weeks' };

/** The range, in whole days where times are not asked for, or `null` when it is outside the limits. */
export function allowRange(range: DateRange, options: DateRangeOptions = {}): DateRange | null {
    const { minValue, maxValue, pinnedTimezone: zone, showTimeInput = true } = options;
    const at = (date: Date) => DateTime.fromJSDate(date, { zone });
    let from = showTimeInput ? range.from : at(range.from).startOf('day').toJSDate();
    let to = showTimeInput ? range.to : at(range.to).endOf('day').toJSDate();
    // The day of a limit counts as far as that, as in the Calendar. On Geist a limit of now shuts out all of today.
    if (minValue && from < minValue && at(from).hasSame(at(minValue), 'day')) from = minValue;
    if (maxValue && to > maxValue && at(to).hasSame(at(maxValue), 'day')) to = maxValue;
    if (!(from <= to) || (minValue && from < minValue) || (maxValue && to > maxValue)) return null;
    return { from, to };
}

/** A period in words, such as `last 2 weeks` or `Jan 1 - Jan 12`. `null` when it cannot be read or is not allowed. */
export function parseRange(
    text: string,
    options: DateRangeOptions = {},
    /** The text must hold nothing else. */
    isAll = false,
): DateRange | null {
    const { pinnedTimezone: zone } = options;
    const words = text.trim();
    const now = DateTime.now().setZone(zone);

    // The reader passes over a single number, also over the time that one stands for.
    if (/^(?:now|\d{10}|\d{13})$/i.test(words)) {
        const moment = /now/i.test(words) ? now : DateTime.fromMillis(Number(words.padEnd(13, '0')), { zone });
        return allowRange({ from: moment.toJSDate(), to: moment.endOf('day').toJSDate() }, options);
    }
    if (
        zone &&
        /^(?:(?:past|last)\s+)?(?:\d{1,2}[mdsh]|\d+\s+(?:hour|minute|second|day|week)s?)(?:\s+ago)?$/i.test(words)
    ) {
        const [, amount, unit] = /(\d+)\s*([a-z])/i.exec(words) ?? [];
        const from = now.minus({ [UNITS[unit.toLowerCase()]]: Number(amount) });
        return allowRange({ from: from.toJSDate(), to: now.toJSDate() }, options);
    }

    // The reader knows the visitor's time zone only: it gets the clock of `zone`, and its answer goes back there.
    const range = readPeriod(words, {
        isAll,
        now: now.setZone('system', { keepLocalTime: true }).toJSDate(),
        toMoment: (date) => DateTime.fromJSDate(date).setZone(zone, { keepLocalTime: true }).toJSDate(),
    });
    if (!range) return null;
    const [from, to] = range.start <= range.end ? [range.start, range.end] : [range.end, range.start];
    return allowRange({ from, to }, options);
}
