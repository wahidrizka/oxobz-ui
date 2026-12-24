'use client';

import { forwardRef, useEffect, useState } from 'react';
import { ContextCardTrigger, type ContextCardTriggerProps } from '../ContextCard';
import styles from './RelativeTimeCard.module.css';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const UNITS = [
    { unit: 'year', ms: 365 * DAY },
    { unit: 'month', ms: 2_628_000_000 },
    { unit: 'day', ms: DAY },
    { unit: 'hour', ms: HOUR },
    { unit: 'minute', ms: MINUTE },
    { unit: 'second', ms: 1000 },
];

const count = (amount: number, unit: string) => `${amount} ${unit}${amount === 1 ? '' : 's'}`;
const fromNow = (span: string, passed: number) => {
    if (!span) return 'Just now';
    return passed < 0 ? `in ${span}` : `${span} ago`;
};

/** The largest unit alone: "3 days ago". */
function briefly(passed: number) {
    const size = Math.abs(passed);
    const largest = UNITS.find(({ unit, ms }) => ['day', 'hour', 'minute'].includes(unit) && size >= ms);
    return fromNow(largest ? count(Math.floor(size / largest.ms), largest.unit) : '', passed);
}

/** The largest unit and the two below it: "1 day, 0 hours, 5 minutes ago". */
function exactly(passed: number) {
    let rest = Math.abs(passed);
    const parts: string[] = [];
    for (const { unit, ms } of UNITS) {
        const amount = Math.floor(rest / ms);
        if (amount > 0 || parts.length > 0) {
            parts.push(count(amount, unit));
            rest %= ms;
        }
        if (parts.length === 3) break;
    }
    return fromNow(parts.join(', '), passed);
}

/** A text about the time that has passed, kept up to date. Empty until the browser runs it. */
function usePassedTime(date: number, write: (passed: number) => string, every: number) {
    const [text, setText] = useState('');
    useEffect(() => {
        const update = () => setText(write(Date.now() - date));
        update();
        const timer = setInterval(update, every);
        return () => clearInterval(timer);
    }, [date, write, every]);
    return text;
}

function BriefTime({ date }: { date: number }) {
    const text = usePassedTime(date, briefly, MINUTE);
    return <span className={`text-label-14 ${styles.brief}`}>{date ? text : ''}</span>;
}

function TimeInZone({ date, zone }: { date: number; zone: string }) {
    const moment = new Date(date);
    const zoneName = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'short' })
        .formatToParts(moment)
        .find(({ type }) => type === 'timeZoneName')?.value;
    return (
        <div className={styles.row}>
            <div className={styles.day}>
                <div className={styles.zone}>
                    <span>{zoneName || zone}</span>
                </div>
                <span>
                    {moment.toLocaleString('en-US', { timeZone: zone, year: 'numeric', month: 'long', day: 'numeric' })}
                </span>
            </div>
            <span className={styles.time}>
                {moment.toLocaleTimeString('en-US', {
                    timeZone: zone,
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                })}
            </span>
        </div>
    );
}

function Times({ date }: { date: number }) {
    return (
        <div className={styles.times}>
            <div className={styles.passed}>
                <span>{usePassedTime(date, exactly, 1000)}</span>
            </div>
            <div className={styles.zones}>
                <TimeInZone date={date} zone="UTC" />
                <TimeInZone date={date} zone={Intl.DateTimeFormat().resolvedOptions().timeZone} />
            </div>
        </div>
    );
}

export interface RelativeTimeCardProps extends Omit<ContextCardTriggerProps, 'content'> {
    /** The moment, in milliseconds since 1970. */
    date: number;
}

/**
 * How long ago something was, with the exact time in UTC and in the visitor's
 * zone in a card. Children replace the text. With `tabIndex={0}` the keyboard
 * opens the card as well. Needs a `ContextCardProvider`.
 */
export const RelativeTimeCard = forwardRef<HTMLElement, RelativeTimeCardProps>(
    ({ date, children = <BriefTime date={date} />, ...props }, ref) => {
        if (!date) return <>{children}</>;
        return (
            <ContextCardTrigger ref={ref} {...props} content={<Times date={date} />}>
                {children}
            </ContextCardTrigger>
        );
    },
);

RelativeTimeCard.displayName = 'RelativeTimeCard';
