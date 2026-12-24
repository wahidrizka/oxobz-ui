'use client';

import { useId, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { DateTime } from 'luxon';
import { ChevronDown } from '@oxobz/icons';
import { Button } from '../Button';
import { Input } from '../Input';
import { Label } from '../Label';
import { startOf, type RangeValue } from './calendar-dates';
import styles from './Calendar.module.css';

/* ------------------------------------------------------------------ */
/*  Reading and writing the fields                                     */
/* ------------------------------------------------------------------ */

/** `"Aug 18, 2026"`, and `"August 18, 2026"` when typed. Production accepts just these two. */
const DATE_FORMATS = ['LLL d, yyyy', 'LLLL d, yyyy'] as const;

/** The typed date as midnight UTC of that day, or `null` when it fits no format. */
function parseDateInput(text: string): DateTime | null {
    for (const format of DATE_FORMATS) {
        const parsed = DateTime.fromFormat(text, format, { zone: 'UTC' });
        if (parsed.isValid) return parsed;
    }
    return null;
}

/*
 * Production matches the `:` separator only, while the value it renders comes
 * from `Intl` and therefore uses `.` in locales such as id-ID ("23.59").
 * Accepting both on purpose, so that Apply also works there.
 */
const TIME_12H = /^(?<hours>0?[0-9]|1[0-2])[:.](?<minutes>[0-5][0-9])(?<period>am|pm)$/;
const TIME_24H = /^(?<hours>0?[0-9]|1[0-9]|2[0-3])[:.](?<minutes>[0-5][0-9])$/;

/** `"1:00PM"`, `"12:00 AM"` or `"13:00"` as a time of day, or `null`. */
function parseTimeInput(value: string): { hour: number; minute: number } | null {
    const text = value.replace(/\s+/g, '').toLowerCase();
    const groups = (/am|pm/.test(text) ? TIME_12H : TIME_24H).exec(text)?.groups;
    if (!groups) return null;
    const hour = groups.period
        ? (Number(groups.hours) % 12) + (groups.period === 'pm' ? 12 : 0)
        : Number(groups.hours);
    return { hour, minute: Number(groups.minutes) };
}

/** Whether the reader's locale counts to 12, seen from how it writes 13:00. */
function prefersTwelveHourClock(): boolean {
    return new Intl.DateTimeFormat(navigator.language, { hour: 'numeric' })
        .format(new Date(2020, 0, 1, 13))
        .toLowerCase()
        .includes('pm');
}

const formatDate = (date: Date, timeZone: string): string =>
    DateTime.fromJSDate(date).setZone(timeZone).toFormat(DATE_FORMATS[0]);

const formatTime = (date: Date, timeZone: string): string =>
    new Intl.DateTimeFormat(navigator.language, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: prefersTwelveHourClock(),
        timeZone,
        numberingSystem: 'latn',
    }).format(date);

/** `"Western Indonesia Time"` for Asia/Jakarta, `"Pacific Time"` for America/Los_Angeles. */
function timezoneName(timeZone: string): string {
    if (timeZone === 'UTC') return 'UTC';
    return (
        new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longGeneric' })
            .formatToParts()
            .find((part) => part.type === 'timeZoneName')?.value ?? timeZone.replace(/_/g, ' ')
    );
}

const localTimezone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

type Side = 'start' | 'end';
type Part = 'Date' | 'Time';
type Errors = Partial<Record<`${Side}${Part | 'OutOfRange'}`, string>>;

export interface CalendarInputsProps {
    /** Shown on opening. Later changes are ignored, except when the zone is switched. */
    startValue: Date;
    endValue: Date;
    onChange: (value: RangeValue<Date>) => void;
    minValue?: Date;
    maxValue?: Date;
    horizontal: boolean;
    showTimeInput: boolean;
    pinnedTimezone?: string;
}

/**
 * The Start / End fields, the Apply button and the timezone, above or below the
 * grid. What is typed stays here until Apply or Enter, and is only passed on
 * once it is a valid range.
 */
export function CalendarInputs({
    startValue,
    endValue,
    onChange,
    minValue,
    maxValue,
    horizontal,
    showTimeInput,
    pinnedTimezone,
}: CalendarInputsProps) {
    const selectId = useId();
    const [timezone, setTimezone] = useState(() => pinnedTimezone ?? localTimezone());
    const read = (zone: string): Record<`${Side}${Part}`, string> => ({
        startDate: formatDate(startValue, zone),
        startTime: formatTime(startValue, zone),
        endDate: formatDate(endValue, zone),
        endTime: formatTime(endValue, zone),
    });
    const [fields, setFields] = useState(() => read(timezone));
    const [errors, setErrors] = useState<Errors>({});

    const edit = (side: Side, part: Part, text: string) => {
        setFields((previous) => ({ ...previous, [`${side}${part}`]: text }));
        setErrors((previous) => ({
            ...previous,
            [`${side}${part}`]: undefined,
            [`${side}OutOfRange`]: undefined,
        }));
    };

    const apply = () => {
        const found: Errors = {};
        const check = (side: Side) => {
            const day = parseDateInput(fields[`${side}Date`]);
            const time = parseTimeInput(fields[`${side}Time`]);
            if (!day) found[`${side}Date`] = 'Invalid date format';
            if (!time) found[`${side}Time`] = 'Invalid time format';
            const instant =
                day && time
                    ? day.setZone(timezone, { keepLocalTime: true }).set(time).toJSDate()
                    : null;
            return { day, instant };
        };
        const start = check('start');
        const end = check('end');

        if (start.instant && minValue && start.instant < startOf(minValue, 'minute')) {
            found.startOutOfRange = 'Outside of allowed range';
        }
        if (end.instant && maxValue && end.instant > startOf(maxValue, 'minute')) {
            found.endOutOfRange = 'Outside of allowed range';
        }
        if (start.day && end.day && start.day > end.day) {
            found.startDate = 'Start date cannot be after end date';
        }
        if (
            start.instant &&
            end.instant &&
            start.instant >= end.instant &&
            start.day?.toISODate() === end.day?.toISODate()
        ) {
            found.endTime = 'End time must be after start time';
        }
        setErrors(found);
        if (Object.keys(found).length > 0 || !start.instant || !end.instant) return;

        setFields({
            ...fields,
            startDate: formatDate(start.instant, timezone),
            endDate: formatDate(end.instant, timezone),
        });
        onChange({ start: start.instant, end: end.instant });
    };

    // Production names the fields after ids that are nowhere in the page. Not copied.
    const field = (side: Side, part: Part, failed: boolean) => ({
        'aria-describedby': failed ? `${selectId}-${side}` : undefined,
        'aria-label': `${side === 'start' ? 'Start' : 'End'} ${part.toLowerCase()}`,
        size: 'small' as const,
        value: fields[`${side}${part}`],
        error: failed ? ' ' : undefined,
        showErrorMessage: false,
        onChange: (event: ChangeEvent<HTMLInputElement>) => edit(side, part, event.target.value),
        onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
            if (event.key === 'Enter') apply();
        },
    });

    const errorId = (side: Side) => `${selectId}-${side}`;
    const header = (side: Side, label: string) => {
        const error =
            errors[`${side}OutOfRange`] ?? errors[`${side}Date`] ?? errors[`${side}Time`];
        return (
            <div className={styles.inputGroupHeader}>
                <Label value={label} />
                {error ? (
                    <div className={styles.inputError} id={errorId(side)} role="alert">
                        {error}
                    </div>
                ) : null}
            </div>
        );
    };

    const row = (side: Side) => (
        <div className={styles.inputRow}>
            <Input
                {...field(side, 'Date', Boolean(errors[`${side}Date`] ?? errors[`${side}OutOfRange`]))}
                innerWrapperClassName={styles.dateField}
                placeholder="Jan 01, 2025"
            />
            {showTimeInput ? (
                <Input
                    {...field(side, 'Time', Boolean(errors[`${side}Time`]))}
                    innerWrapperClassName={styles.timeField}
                    placeholder={prefersTwelveHourClock() ? '1:00PM' : '13:00'}
                />
            ) : null}
        </div>
    );

    const applyButton = (
        <Button className={styles.applyButton} onClick={apply} size="small" variant="secondary">
            Apply
            <span className={styles.applyHint}>↵</span>
        </Button>
    );

    const zone = (
        <div className={styles.timezoneRow}>
            {pinnedTimezone ? (
                <span className={styles.pinnedTimezone}>{timezoneName(pinnedTimezone)}</span>
            ) : (
                /* Production's Select in its `ghost` type, which our Select does not have. */
                <label data-version="v1" htmlFor={selectId} style={{ width: '100%' }}>
                    <div className={styles.timezone} data-oxobz-select="" data-version="v1">
                        <select
                            aria-invalid="false"
                            aria-label="Timezone"
                            className={styles.timezoneSelect}
                            id={selectId}
                            onChange={(event) => {
                                setTimezone(event.target.value);
                                setFields(read(event.target.value));
                            }}
                            value={timezone}
                        >
                            <option className={styles.timezoneOption} value="UTC">
                                UTC
                            </option>
                            <option className={styles.timezoneOption} value={localTimezone()}>
                                {`Local (${timezoneName(localTimezone())})`}
                            </option>
                        </select>
                        <span className={styles.timezoneChevron}>
                            <ChevronDown className={styles.icon} />
                        </span>
                    </div>
                </label>
            )}
        </div>
    );

    // Side by side with the grid, the fields stay at the top and the rest at the
    // bottom, and the End row is not wrapped in a block of its own.
    return horizontal ? (
        <div className={styles.inputColumns}>
            <div className={styles.inputGroups}>
                <div>
                    {header('start', 'Start')}
                    {row('start')}
                </div>
                {header('end', 'End')}
                {row('end')}
            </div>
            <div>
                <div className={styles.applyRow}>
                    <div className={styles.applyCell}>{applyButton}</div>
                </div>
                {zone}
            </div>
        </div>
    ) : (
        <div className={styles.inputGroups}>
            <div>
                {header('start', 'Start')}
                {row('start')}
            </div>
            <div>
                {header('end', 'End')}
                {row('end')}
            </div>
            <div>{applyButton}</div>
            {zone}
        </div>
    );
}
