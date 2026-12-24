import { DateTime } from 'luxon';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

/** A single date value. Production works on native dates throughout. */
export type DateValue = Date;

/** Inclusive `{ start, end }` range, mirroring `RangeValue<DateValue>` from Geist. */
export interface RangeValue<T> {
    start: T;
    end: T;
}

/** A length of time such as `{ days: 30 }`, in the form of date-fns's `Duration`. */
export type CalendarDuration = Partial<
    Record<'years' | 'months' | 'weeks' | 'days' | 'hours' | 'minutes' | 'seconds', number>
>;

/** Not luxon's own type: its types are not installed along with this package. */
type Unit = 'year' | 'quarter' | 'month' | 'week' | 'day' | 'minute' | 'second';

/** 0 = Sunday … 6 = Saturday. */
export type WeekDayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/* ------------------------------------------------------------------ */
/*  Date maths                                                         */
/* ------------------------------------------------------------------ */

export const startOf = (date: Date, unit: Unit): Date =>
    DateTime.fromJSDate(date).startOf(unit).toJSDate();

export const endOf = (date: Date, unit: Unit): Date =>
    DateTime.fromJSDate(date).endOf(unit).toJSDate();

export const add = (date: Date, amount: CalendarDuration): Date =>
    DateTime.fromJSDate(date).plus(amount).toJSDate();

export const isSameDay = (a: Date, b: Date): boolean => a.toDateString() === b.toDateString();

/**
 * The clock, for what only an open calendar shows. The server never draws that, so there it stands
 * still: Next.js stops the build of a page that looks at the time.
 */
export const now = (): Date => new Date(typeof window === 'undefined' ? 0 : Date.now());

/**
 * Whole days between two dates, in either order. An end that falls on the day
 * of `min` or `max` takes that limit's time of day instead of midnight.
 */
export function makeRange(a: Date, b: Date, min?: Date, max?: Date): RangeValue<Date> {
    const [first, last] = a <= b ? [a, b] : [b, a];
    return {
        start: min && isSameDay(first, min) ? startOf(min, 'second') : startOf(first, 'day'),
        end: max && isSameDay(last, max) ? startOf(max, 'second') : endOf(last, 'day'),
    };
}

/** Milliseconds in a duration, counted the way date-fns does. */
export function lengthOf(duration: CalendarDuration): number {
    const { years = 0, months = 0, weeks = 0, days = 0 } = duration;
    const { hours = 0, minutes = 0, seconds = 0 } = duration;
    const allDays = years * 365.2425 + months * (365.2425 / 12) + weeks * 7 + days;
    return Math.trunc((allDays * 24 * 60 * 60 + hours * 60 * 60 + minutes * 60 + seconds) * 1000);
}

/**
 * The range, cut to `max` milliseconds. It loses its end, unless it still
 * starts where the previous one did: then the start follows the moved end.
 */
export function limitRange(
    range: RangeValue<Date>,
    max: number,
    previousStart?: Date,
): RangeValue<Date> {
    const { start, end } = range;
    if (+end - +start <= max) return range;
    return +start === previousStart?.getTime()
        ? { start: new Date(+end - max), end }
        : { start, end: new Date(+start + max) };
}

/**
 * The `[` and `]` keys: the same span one step earlier or later. A full week,
 * month or year moves to its neighbour, part of a day moves by its own length
 * and anything else by its number of days. `null` when nothing of the result
 * lies between `min` and `max`.
 */
export function shiftRange(
    { start, end }: RangeValue<Date>,
    direction: 1 | -1,
    weekStart: WeekDayIndex,
    min?: Date,
    max?: Date,
): RangeValue<Date> | null {
    const days = DateTime.fromJSDate(startOf(end, 'day')).diff(
        DateTime.fromJSDate(startOf(start, 'day')),
        'days',
    ).days;
    const wholeDays = +start === +startOf(start, 'day') && +end === +endOf(end, 'day');
    const unit = (['month', 'year'] as const).find(
        (u) => isSameDay(start, startOf(start, u)) && isSameDay(end, endOf(start, u)),
    );

    let from: Date;
    let to: Date;
    if (days === 0 && !wholeDays) {
        const length = (+end - +start) * direction;
        from = new Date(+start + length);
        to = new Date(+end + length);
    } else if (days === 6 && start.getDay() === weekStart) {
        from = startOf(add(start, { days: 7 * direction }), 'day');
        to = endOf(add(end, { days: 7 * direction }), 'day');
    } else if (unit) {
        const next = add(start, { [unit]: direction });
        from = startOf(next, unit);
        to = endOf(next, unit);
    } else {
        from = add(start, { days: (days || 1) * direction });
        to = add(end, { days: (days || 1) * direction });
    }

    if ((min && to < min) || (max && from > max)) return null;
    return { start: min && from < min ? min : from, end: max && to > max ? max : to };
}

/** Regions whose week does not start on Sunday. */
const WEEK_START: ReadonlyArray<[WeekDayIndex, string]> = [
    [
        1,
        '001 AD AI AL AM AN AT AX AZ BA BE BG BM BN BY CH CL CM CR CY CZ DE DK EC EE ES FI FJ FO FR GB GE GF GP GR HR HU IE IS IT KG KZ LB LI LK LT LU LV MC MD ME MK MN MQ MY NL NO NZ PL RE RO RS RU SE SI SK SM TJ TM TR UA UY UZ VA VN XK',
    ],
    [5, 'MV'],
    [6, 'AE AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY'],
];

/**
 * First day of the week in the region of a locale. Production carries this
 * table itself; the one inside `@internationalized/date` differs (Australia).
 */
export function weekStartOf(locale: string): WeekDayIndex {
    const region = new Intl.Locale(locale).maximize().region ?? '';
    return WEEK_START.find(([, regions]) => regions.split(' ').includes(region))?.[0] ?? 0;
}

/* ------------------------------------------------------------------ */
/*  Trigger label                                                      */
/* ------------------------------------------------------------------ */

/**
 * The range as the trigger writes it, read in `zone` when one is pinned:
 * `2026`, `Q3 2026`, `August 2026`, `Aug - Sep 2026`, `Thu, Dec 24`,
 * `9:45am - 11:59pm`, `Dec 10 - 24`, `Dec 10, 9am - Dec 24`,
 * `Dec 24 '25 - Dec 24 '26`. Times appear only where the range does not run
 * from midnight to midnight, the year only when it is not the current one.
 */
export function formatRangeLabel({ start, end }: RangeValue<Date>, zone?: string): string {
    const a = DateTime.fromJSDate(start, { zone });
    const b = DateTime.fromJSDate(end, { zone });
    const today = DateTime.now().setZone(zone);

    const covers = (unit: Unit) =>
        a.hasSame(a.startOf(unit), 'minute') && b.hasSame(b.endOf(unit), 'minute');
    if (covers('year')) return a.toFormat('yyyy');
    if (covers('quarter') && a.quarter === b.quarter) return a.toFormat("'Q'q yyyy");
    if (covers('month')) {
        return a.hasSame(b, 'month')
            ? a.toFormat('LLLL yyyy')
            : `${a.toFormat('LLL')} - ${b.toFormat('LLL yyyy')}`;
    }

    const time = (date: DateTime) => {
        const text = date
            .toLocaleString(
                { hour: '2-digit', minute: '2-digit' },
                { locale: navigator.language },
            )
            .replace(/\sAM/g, 'am')
            .replace(/\sPM/g, 'pm');
        return (text.includes('m') ? text.replace(/:00/g, '') : text).replace(/^0/, '');
    };
    const from = a.hasSame(a.startOf('day'), 'minute') ? '' : `, ${time(a)}`;
    const until = b.hasSame(b.endOf('day'), 'minute') ? '' : `, ${time(b)}`;

    if (!a.hasSame(b, 'year')) {
        const day = (date: DateTime) => `${date.toFormat('LLL d')} '${date.toFormat('yy')}`;
        return `${day(a)}${from} - ${day(b)}${until}`;
    }
    const year = a.hasSame(today, 'year') ? '' : b.toFormat(', yyyy');
    if (a.hasSame(b, 'day')) {
        if (!from && !until) return a.toFormat('ccc, LLL d') + year;
        if (a.hasSame(today, 'day')) return `${time(a)} - ${time(b)}`;
        return `${a.toFormat('LLL d')}${from} - ${time(b)}${year}`;
    }
    if (a.hasSame(b, 'month') && !from && !until) {
        return `${a.toFormat('LLL d')} - ${b.toFormat('d')}${year}`;
    }
    return `${a.toFormat('LLL d')}${from} - ${b.toFormat('LLL d')}${until}${year}`;
}
