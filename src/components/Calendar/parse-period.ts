import { casual, type Component, type Parser, type Refiner } from 'chrono-node';
import { DateTime } from 'luxon';
import { add, endOf, startOf, type RangeValue } from './calendar-dates';

type Components = { [c in Component]?: number };

const dayOf = (date: Date): Components => ({
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
});
const momentOf = (date: Date): Components => ({
    ...dayOf(date),
    hour: date.getHours(),
    minute: date.getMinutes(),
    second: date.getSeconds(),
    millisecond: date.getMilliseconds(),
});

const START_OF_DAY = { hour: 0, minute: 0, second: 0, millisecond: 0 };
const END_OF_DAY = { hour: 23, minute: 59, second: 59, millisecond: 999 };

const UNIX_TIME = /\b(?:\d{13}|\d{10})\b/;

/** Seconds or milliseconds since 1970. */
const unixTime: Parser = {
    pattern: () => UNIX_TIME,
    extract(_, match) {
        const date = new Date(Number(match[0].padEnd(13, '0')));
        return { ...momentOf(date), timezoneOffset: -date.getTimezoneOffset() };
    },
};

const UNITS: Record<string, string> = {
    s: 'seconds',
    m: 'minutes',
    h: 'hours',
    d: 'days',
    w: 'weeks',
};

/** `45m` and `12 hours`: that long ago. */
const shorthand: Parser = {
    pattern: () => /^\d{1,2}[mdsh]$|\d+\s(?:hour|minute|second|day|week)s?/,
    extract({ refDate }, { 0: text }) {
        const unit = UNITS[text.replace(/[\d\s]/g, '')[0]];
        return momentOf(add(refDate, { [unit]: -parseInt(text, 10) }));
    },
};

/** These run up to the end of today, `yesterday` to its own end. */
const UP_TO_NOW =
    /\b(?:this|past|today|yesterday|month|year|week)|^\d{1,2}\s*[mdsh]|\d+\s(?:hour|minute|second|day|week)s?\b/i;

/** Gives every period an end, and whole days where no time was named. */
const wholeDays: Refiner = {
    refine(context, results) {
        for (const result of results) {
            const { start, text } = result;
            const isUpToNow = UP_TO_NOW.test(text);
            if (result.end && !isUpToNow) continue;

            let end: Components;
            if (isUpToNow) {
                end = dayOf(/\byesterday\b/i.test(text) ? start.date() : context.refDate);
            } else if (start.isCertain('timezoneOffset') && !UNIX_TIME.test(text)) {
                end = {};
                for (const part of ['year', 'month', 'day', 'timezoneOffset'] as const) {
                    end[part] = start.get(part) ?? undefined;
                }
            } else {
                end = dayOf(start.date());
            }
            result.end = context.createParsingComponents(end);
            for (const part of ['hour', 'minute', 'second', 'millisecond'] as const) {
                start.imply(part, START_OF_DAY[part]);
                result.end.imply(part, END_OF_DAY[part]);
            }
        }
        return results;
    },
};

const parser = casual.clone();
parser.parsers.push(unixTime, shorthand);
parser.refiners.push(wholeDays);

export interface ReadPeriodOptions {
    /** The text must hold nothing else. */
    isAll?: boolean;
    now?: Date;
    /** For a clock other than the visitor's own: the moment at which that one shows the same. */
    toMoment?: (date: Date) => Date;
}

/**
 * Typed period text as two moments, or `null` when it cannot be read. Ported from
 * the live bundle, with one exception: "1/1 - 1/2" is one of the examples under
 * the field, but chrono takes its middle for the hours 1 to 1. With names of
 * months it reads well.
 */
export function readPeriod(
    text: string,
    { isAll = false, now, toMoment = (date) => date }: ReadPeriodOptions = {},
): RangeValue<Date> | null {
    const named = text.replace(/^(\d+\/\d+) ?- ?(\d+\/\d+)$/, (_, from: string, to: string) =>
        [from, to].map((day) => DateTime.fromFormat(day, 'M/d').toFormat('LLL d')).join(' - '),
    );
    const results = parser.parse(named, now);
    // Of two readings production takes the last, more than two are too many.
    const result = results[results.length - 1];
    if (!result?.end || results.length > 2 || (isAll && result.text !== named)) return null;
    const [start, end] = [result.start, result.end].map((part) =>
        part.isCertain('timezoneOffset') ? part.date() : toMoment(part.date()),
    );
    return { start, end };
}

/** A typed period as the Calendar takes it: in whole days, unless it is one of hours or minutes. */
export function parsePeriod(text: string): RangeValue<Date> | null {
    const range = readPeriod(text);
    return range && /\d+[dw]|\d+\s*(?:day|week|month)/i.test(text)
        ? { start: startOf(range.start, 'day'), end: endOf(range.end, 'day') }
        : range;
}
