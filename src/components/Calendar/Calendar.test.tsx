import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef, useState } from 'react';
import { I18nProvider } from 'react-aria';
import { DialogContext } from '../../utils/dialog-context';
import { DisabledContext } from '../../utils/disabled-context';
import { Drawer } from '../Drawer';
import { Calendar, type CalendarProps } from './Calendar';
import {
    formatRangeLabel,
    lengthOf,
    limitRange,
    makeRange,
    shiftRange,
    weekStartOf,
    type DateValue,
    type RangeValue,
} from './calendar-dates';
import { parsePeriod } from './parse-period';
import type { CalendarPresets } from './PresetCombobox';

/*
 * The clock stands still on the moment at which the live page was measured, so
 * the expected texts below are the ones production wrote. Only `Date` is faked:
 * Radix, Base UI and cmdk need their timers.
 */
const NOW = new Date(2026, 11, 24, 10, 30, 15);

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

/** A moment in December 2026, which starts on a Tuesday. */
const december = (day: number, hour = 0, minute = 0) => new Date(2026, 11, day, hour, minute);
/** Whole days, both included. */
const days = (from: Date, to = from) => makeRange(from, to);

const PRESETS: CalendarPresets = {
    'last-3-days': { text: 'Last 3 Days', ...days(december(21), december(24)) },
    'last-7-days': { text: 'Last 7 Days', ...days(december(17), december(24)) },
    'last-14-days': { text: 'Last 14 Days', ...days(december(10), december(24)) },
};

/** The calendar is controlled, so its value is held here the way a page does it. */
function Page({ onChange, ...props }: CalendarProps) {
    const [value, setValue] = useState(props.value ?? undefined);
    return (
        <Calendar
            {...props}
            onChange={(next) => {
                onChange?.(next);
                setValue(next);
            }}
            value={value}
        />
    );
}

const find = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;
const trigger = () => screen.getByTestId('calendar/trigger/button');
const combobox = () => screen.getByTestId<HTMLInputElement>('calendar/combobox-input');
const dialog = () => screen.queryByRole('dialog');
const cell = (day: number) => screen.getByTestId(`calendar/cell/date-${day}`);
const title = () => find('h2').textContent;
const options = () => screen.getAllByRole('option').map((option) => option.textContent);
const FIELDS: Record<string, string[]> = {
    'start-date': ['Start date'],
    'end-date': ['End date'],
    time: ['Start time', 'End time'],
};
const field = (label: string, index = 0) =>
    document.querySelectorAll<HTMLInputElement>(`input[aria-label="${FIELDS[label][index]}"]`)[0];
const type = (input: HTMLInputElement, value: string) =>
    fireEvent.change(input, { target: { value } });
const enter = (element: Element) => fireEvent.keyDown(element, { key: 'Enter' });
/** Down and up on the focused element: react-aria finishes a press on key up. */
const press = (key: string, shiftKey = false) => {
    const target = document.activeElement!;
    fireEvent.keyDown(target, { key, shiftKey });
    fireEvent.keyUp(target, { key, shiftKey });
};
/** Real focus: react-aria ignores an event without it. */
const focus = () => act(() => combobox().focus());
const blur = () => act(() => combobox().blur());

/** Mounts a calendar with its popover open and returns the `onChange` spy. */
function open(props: CalendarProps = {}) {
    const onChange = vi.fn<(value: RangeValue<DateValue> | undefined) => void>();
    render(<Page {...props} onChange={onChange} />);
    fireEvent.click(trigger());
    return onChange;
}

/** Radix starts to listen for clicks outside one tick after opening. */
async function clickOutside() {
    await act(async () => {
        await new Promise((resolve) => setTimeout(resolve));
    });
    fireEvent.pointerDown(document.body);
    fireEvent.click(document.body);
}

/* ================================================================== */
/*  Dates                                                              */
/* ================================================================== */

describe('calendar-dates', () => {
    it.each([
        ['2026', days(new Date(2026, 0, 1), december(31))],
        ['Q3 2026', days(new Date(2026, 6, 1), new Date(2026, 8, 30))],
        ['August 2026', days(new Date(2026, 7, 1), new Date(2026, 7, 31))],
        ['Aug - Sep 2026', days(new Date(2026, 7, 1), new Date(2026, 8, 30))],
        ['Thu, Dec 24', days(december(24))],
        ['Dec 10 - 24', days(december(10), december(24))],
        ['Nov 24 - Dec 24', days(new Date(2026, 10, 24), december(24))],
        ['Jul 4 - 18, 2025', days(new Date(2025, 6, 4), new Date(2025, 6, 18))],
        ["Dec 24 '25 - Dec 24 '26", days(new Date(2025, 11, 24), december(24))],
        ['9:45am - 11:59pm', { start: december(24, 9, 45), end: december(24, 23, 59) }],
        ['Dec 20, 9am - 5pm', { start: december(20, 9), end: december(20, 17) }],
        ['Dec 10, 9am - Dec 24', { start: december(10, 9), end: december(24, 23, 59) }],
    ])('writes a range as "%s"', (label, range) => {
        expect(formatRangeLabel(range)).toBe(label);
    });

    it('writes a range in the pinned zone', () => {
        const start = new Date(Date.UTC(2026, 11, 10));
        const end = new Date(Date.UTC(2026, 11, 12, 23, 59));
        expect(formatRangeLabel({ start, end }, 'UTC')).toBe('Dec 10 - 12');
        expect(formatRangeLabel({ start, end }, 'America/Los_Angeles')).toBe(
            'Dec 9, 4pm - Dec 12, 3:59pm',
        );
    });

    it.each([
        ['45m', '9:45am - 11:59pm'],
        ['12 hours', 'Dec 23, 10:30pm - Dec 24'],
        ['10d', 'Dec 14 - 24'],
        ['2 weeks', 'Dec 10 - 24'],
        ['last month', 'Nov 24 - Dec 24'],
        ['Last 30 days', 'Nov 24 - Dec 24'],
        ['last year', "Dec 24 '25 - Dec 24 '26"],
        ['this week', 'Dec 20 - 24'],
        ['this month', 'Dec 1 - 24'],
        ['this year', 'Jan 1 - Dec 24'],
        ['yesterday', 'Wed, Dec 23'],
        ['today', 'Thu, Dec 24'],
        ['now', '10:30am - 11:59pm'],
        // Without a year: the occurrence closest to today.
        ['1/1', 'Fri, Jan 1, 2027'],
        ['Jan 1 - Jan 2', 'Jan 1, 12pm - Jan 2, 12pm, 2027'],
        ['monday', 'Mon, Dec 21'],
        ['5pm', '5pm - 11:59pm'],
        ['Dec 1-10', 'Dec 1, 12pm - Dec 10, 12pm'],
        ['last friday', 'Fri, Dec 18'],
        ['past 3 days', 'Dec 21 - 24'],
        // Not as on Geist, which reads this example of its own as "1am - 1am".
        ['1/1 - 1/2', 'Jan 1, 12pm - Jan 2, 12pm, 2027'],
        ['aug 2025', 'Fri, Aug 1, 2025'],
    ])('reads the period "%s" as %s', (text, label) => {
        const range = parsePeriod(text);
        expect(range && formatRangeLabel(range)).toBe(label);
    });

    it.each(['3 months', '100m', '15', '10D', '2 Weeks', 'Dec', 'last weekend', 'zzz', ''])(
        'does not read "%s" as a period',
        (text) => {
            expect(parsePeriod(text)).toBeNull();
        },
    );

    it.each([
        ['its number of days', days(december(10), december(14)), days(december(6), december(10))],
        ['one day', days(december(10)), days(december(9))],
        ['a week', days(december(13), december(19)), days(december(6), december(12))],
        [
            'a month, whatever its length',
            days(december(1), december(31)),
            days(new Date(2026, 10, 1), new Date(2026, 10, 30)),
        ],
        [
            'its own length within a day',
            { start: december(24, 9), end: december(24, 10) },
            { start: december(24, 8), end: december(24, 9) },
        ],
    ])('shifts a range by %s', (_, range, expected) => {
        expect(shiftRange(range, -1, 0)).toEqual(expected);
        expect(shiftRange(expected, 1, 0)).toEqual(range);
    });

    it('keeps a shifted range between the limits', () => {
        const range = days(december(10), december(14));
        expect(shiftRange(range, -1, 0, december(8))?.start).toEqual(december(8));
        expect(shiftRange(range, 1, 0, undefined, december(16))?.end).toEqual(december(16));
        expect(shiftRange(range, 1, 0, undefined, december(12))).toBeNull();
    });

    it('ends a range on the time of day of the limits', () => {
        const [min, max] = [december(10, 9), december(12, 17)];
        expect(makeRange(december(12), december(10), min, max)).toEqual({ start: min, end: max });
    });

    it('measures a duration, with a year of 365.2425 days', () => {
        expect(lengthOf({ weeks: 1, days: 1, hours: 2, minutes: 3, seconds: 4 })).toBe(698_584_000);
        expect(lengthOf({ years: 1, months: 1 })).toBe(34_186_698_000);
    });

    it('cuts a range that is too long at the side that was moved', () => {
        const day = lengthOf({ days: 1 });
        const range = { start: december(10), end: december(14) };
        expect(limitRange(range, 4 * day)).toBe(range);
        expect(limitRange(range, day)).toEqual({ start: december(10), end: december(11) });
        expect(limitRange(range, day, december(10))).toEqual({
            start: december(13),
            end: december(14),
        });
    });

    it.each([
        ['en-US', 0],
        ['id-ID', 0],
        ['en-GB', 1],
        ['de', 1],
        ['ar-EG', 6],
    ])('starts the week of %s on day %i', (locale, day) => {
        expect(weekStartOf(locale)).toBe(day);
    });
});

/* ================================================================== */
/*  Trigger and popover                                                */
/* ================================================================== */

describe('Calendar', () => {
    it('has the correct displayName', () => {
        expect(Calendar.displayName).toBe('Calendar');
    });

    it('marks its root, forwards the ref and passes the rest on', () => {
        const ref = createRef<HTMLDivElement>();
        render(<Calendar ref={ref} className="custom" id="when" style={{ margin: 1 }} />);
        expect(ref.current).toHaveAttribute('data-oxobz-calendar', '');
        expect(ref.current).toHaveAttribute('data-version', 'v1');
        expect(ref.current).toHaveAttribute('id', 'when');
        expect(ref.current?.className).toMatch(/^calendar .*custom$/);
        expect(ref.current?.style.margin).toBe('1px');
        expect(ref.current?.style.getPropertyValue('--calendar-width')).toBe('250px');
    });

    it('announces the popover on the trigger, open or not', () => {
        render(<Calendar />);
        expect(trigger()).toHaveTextContent('Select Date Range');
        expect(trigger()).toHaveAttribute('title', 'Select Date Range');
        expect(trigger()).toHaveAttribute('aria-haspopup', 'dialog');
        expect(trigger()).toHaveAttribute('aria-expanded', 'false');
        const id = trigger().getAttribute('aria-controls');
        fireEvent.click(trigger());
        expect(trigger()).toHaveAttribute('aria-expanded', 'true');
        expect(dialog()).toHaveAttribute('id', id);
    });

    it('writes the range on the trigger, read in the pinned zone', () => {
        const value = {
            start: new Date(Date.UTC(2026, 11, 10)),
            end: new Date(Date.UTC(2026, 11, 12, 23, 59)),
        };
        render(<Calendar pinnedTimezone="UTC" value={value} />);
        expect(trigger()).toHaveTextContent('Dec 10 - 12');
        expect(trigger().className).toContain('triggerFilled');
    });

    it('does not keep a range that the page does not pass back', () => {
        const onChange = vi.fn();
        render(<Calendar onChange={onChange} />);
        fireEvent.click(trigger());
        fireEvent.click(cell(10));
        fireEvent.click(cell(14));
        expect(onChange).toHaveBeenCalledOnce();
        expect(trigger()).toHaveTextContent('Select Date Range');
    });

    it('closes on a second click, on Escape, on a click outside and on scroll', async () => {
        open();
        fireEvent.click(trigger());
        expect(dialog()).toBeNull();

        fireEvent.click(trigger());
        press('Escape');
        expect(dialog()).toBeNull();

        fireEvent.click(trigger());
        await clickOutside();
        expect(dialog()).toBeNull();

        fireEvent.click(trigger());
        expect(dialog()).not.toBeNull();
        fireEvent.scroll(window);
        expect(dialog()).toBeNull();
    });

    it('closes when the mouse goes down outside, and with a finger on the tap', async () => {
        open();
        const outside = document.body.appendChild(document.createElement('input'));
        const down = async (pointerType: string) => {
            // Radix starts to listen one tick after opening.
            await act(() => new Promise((resolve) => setTimeout(resolve)));
            fireEvent.pointerDown(outside, { pointerType });
        };
        await down('mouse');
        expect(dialog()).toBeNull();
        // What was pressed takes the focus, not the trigger.
        act(() => outside.focus());
        await act(() => new Promise((resolve) => setTimeout(resolve)));
        expect(document.activeElement).toBe(outside);

        fireEvent.click(trigger());
        await down('touch');
        expect(dialog()).not.toBeNull();
        fireEvent.click(outside);
        expect(dialog()).toBeNull();
        outside.remove();
    });

    it('starts open with defaultOpen', () => {
        render(<Calendar defaultOpen />);
        expect(dialog()).not.toBeNull();
        expect(document.activeElement).toBe(cell(24));
    });

    it('hands the focus to the popover only with autoFocus, when no day takes it', () => {
        const { rerender } = render(<Calendar />);
        const reopen = () => {
            fireEvent.click(trigger());
            act(() => field('start-date').focus());
            press('Escape');
            act(() => trigger().focus());
            fireEvent.click(trigger());
        };
        reopen();
        expect(document.activeElement).toBe(trigger());
        press('Escape');
        rerender(<Calendar autoFocus />);
        reopen();
        expect(dialog()).toContainElement(document.activeElement as HTMLElement);
    });

    it('gives the button its own props, and onClick to nothing but the button', () => {
        const onClick = vi.fn();
        const { container } = render(
            <Calendar
                buttonClassName="mine"
                buttonSuffix={<i>x</i>}
                buttonTypeName="button"
                onClick={onClick}
            />,
        );
        expect(trigger()).toHaveClass('trigger', 'mine');
        expect(trigger()).toHaveAttribute('type', 'button');
        expect(trigger().querySelector('i')).toBeInTheDocument();
        fireEvent.click(container.firstElementChild!);
        expect(onClick).not.toHaveBeenCalled();
        fireEvent.click(trigger());
        expect(onClick).toHaveBeenCalledOnce();
        expect(dialog()).not.toBeNull();
    });

    it.each([
        [300, '300px', false],
        ['12rem', '12rem', false],
        ['100%', '100%', true],
    ])('is as wide as width={%j} says', (width, expected, fills) => {
        render(<Calendar compact presets={PRESETS} width={width} />);
        const root = find<HTMLElement>('[data-oxobz-calendar]');
        expect(root.style.getPropertyValue('--calendar-width')).toBe(expected);
        expect(root.classList.contains('fullWidth')).toBe(fills);
        // The wide one of the two takes what the other leaves.
        expect(find('[data-oxobz-skeleton]').classList.contains('fill')).toBe(fills);
        expect(find('[cmdk-root]').classList.contains('rigid')).toBe(fills);
    });

    it.each(['start', 'center'] as const)('aligns the popover to the %s', (align) => {
        open({ popoverAlignment: align });
        expect(dialog()).toHaveAttribute('data-align', align);
        expect(dialog()).toHaveAttribute('data-side', 'bottom');
    });

    it('opens in the modal Sheet around it, which takes the focus back from anywhere else', () => {
        const portalContainer = { current: document.body.appendChild(document.createElement('div')) };
        render(
            <DialogContext.Provider value={{ portalContainer }}>
                <Page presets={PRESETS} />
            </DialogContext.Provider>,
        );
        fireEvent.click(trigger());
        expect(portalContainer.current).toContainElement(dialog());
        fireEvent.click(trigger());
        fireEvent.click(combobox());
        expect(portalContainer.current).toContainElement(screen.getByRole('listbox'));
        portalContainer.current.remove();
    });

    it('takes a size and a placeholder state', () => {
        const { rerender } = render(<Calendar />);
        const root = find('[data-oxobz-calendar]');
        const skeleton = find('[data-oxobz-skeleton]');
        expect(root.className).not.toContain('small');
        expect(skeleton.className).not.toContain('show');
        rerender(<Calendar size="small" skeleton />);
        expect(root.className).toContain('small');
        expect(skeleton.className).toContain('show');
    });

    it('is out of use altogether when disabled, by itself or by the fieldset around it', () => {
        const onChange = vi.fn();
        const calendar = (disabled?: boolean) => (
            <Calendar
                allowClear
                disabled={disabled}
                onChange={onChange}
                presets={PRESETS}
                value={days(december(10))}
            />
        );
        const expectDisabled = () => {
            expect(trigger()).toBeDisabled();
            expect(combobox()).toBeDisabled();
            expect(screen.getByLabelText('Clear input value')).toBeDisabled();
            fireEvent.keyDown(trigger(), { key: '[' });
            expect(onChange).not.toHaveBeenCalled();
        };
        const { rerender } = render(calendar(true));
        expectDisabled();
        rerender(<DisabledContext.Provider value={true}>{calendar()}</DisabledContext.Provider>);
        expectDisabled();
    });

    it('moves the range with the bracket keys, but not while typing', () => {
        const onChange = open({ presets: PRESETS, value: days(december(10), december(14)) });
        fireEvent.keyDown(combobox(), { key: '[' });
        // From the popover the key passes through React's tree, not through the DOM.
        press('[');
        expect(onChange).not.toHaveBeenCalled();
        fireEvent.keyDown(trigger(), { key: '[' });
        expect(onChange).toHaveBeenLastCalledWith(days(december(6), december(10)));
        fireEvent.keyDown(trigger(), { key: ']' });
        expect(onChange).toHaveBeenLastCalledWith(days(december(10), december(14)));
    });

    it('clears the range with the button that exists only with a range', () => {
        const onChange = vi.fn();
        render(<Page allowClear onChange={onChange} value={days(december(10), december(14))} />);
        const clear = screen.getByLabelText('Clear input value');
        expect(clear).toHaveAttribute('data-clear-button', 'true');
        expect(clear.parentElement).toBe(trigger().parentElement);
        fireEvent.click(clear);
        expect(onChange).toHaveBeenCalledExactlyOnceWith(undefined);
        expect(trigger()).toHaveTextContent('Select Date Range');
        expect(clear).not.toBeInTheDocument();
    });

    it('has no clear button in the compact layout', () => {
        render(<Calendar allowClear compact value={days(december(10))} />);
        expect(screen.queryByLabelText('Clear input value')).toBeNull();
    });
});

/* ================================================================== */
/*  Month grid                                                         */
/* ================================================================== */

describe('Calendar grid', () => {
    it('shows the month in whole weeks, Sunday first', () => {
        open();
        const grid = screen.getByRole('grid', { name: 'December 2026' });
        expect(grid).toHaveAttribute('aria-multiselectable', 'true');
        const headers = [...grid.querySelectorAll('th')];
        expect(headers.map((th) => th.textContent).join('')).toBe('SMTWTFS');
        expect(headers[0]).toHaveAttribute('abbr', 'Sunday');
        // Nov 29 to Jan 2
        expect(grid.querySelectorAll('td')).toHaveLength(35);
        const [november, own] = screen.getAllByTestId('calendar/cell/date-29');
        expect(november.className).toContain('outsideMonth');
        expect(own.className).not.toContain('outsideMonth');
        expect(cell(20).className).toContain('weekend');
        expect(cell(24).className).toContain('today');
    });

    it('follows the locale in the week and in the labels, not in the visible texts', () => {
        const { rerender } = render(
            <I18nProvider locale="en-GB">
                <Calendar />
            </I18nProvider>,
        );
        fireEvent.click(trigger());
        expect(find('th')).toHaveAttribute('abbr', 'Monday');
        rerender(
            <I18nProvider locale="id-ID">
                <Calendar />
            </I18nProvider>,
        );
        expect(find('th')).toHaveAttribute('abbr', 'Sunday');
        expect(cell(23)).toHaveAttribute('aria-label', 'Rabu, 23 Desember 2026');
        expect(title()).toBe('December 2026');
    });

    it('takes whole days from two clicks in either order, then closes', () => {
        const onChange = open();
        fireEvent.click(cell(14));
        expect(onChange).not.toHaveBeenCalled();
        expect(dialog()).not.toBeNull();
        fireEvent.click(cell(10));
        expect(onChange).toHaveBeenCalledExactlyOnceWith(days(december(10), december(14)));
        expect(dialog()).toBeNull();
        expect(trigger()).toHaveTextContent('Dec 10 - 14');
    });

    it('picks one whole day with one click in the single mode', () => {
        const onChange = open({ selectionMode: 'single' });
        expect(trigger()).toHaveTextContent('Select Date');
        expect(field('start-date')).toBeUndefined();
        expect(cell(24)).toHaveAttribute('aria-label', 'Today, Thursday, December 24, 2026');
        fireEvent.click(cell(28));
        expect(onChange).toHaveBeenCalledExactlyOnceWith(days(december(28)));
        // Written the way the reader's locale does, unlike the label of a range.
        const text = { year: 'numeric', month: 'short', day: 'numeric' } as const;
        expect(trigger()).toHaveTextContent(december(28).toLocaleDateString(undefined, text));
        // Unlike a range, a day after today is marked.
        fireEvent.click(trigger());
        expect(cell(28).parentElement).toHaveAttribute('aria-selected', 'true');
    });

    it('cuts a range to maxDuration, and greys the days beyond it after the first click', () => {
        const onChange = open({ maxDuration: { days: 3 } });
        expect(cell(20).className).not.toContain('tooFar');
        fireEvent.click(cell(10));
        expect(cell(13).className).not.toContain('tooFar');
        expect(cell(14).className).toContain('tooFar');
        expect(cell(24).className).toContain('todayTooFar');
        fireEvent.click(cell(20));
        expect(onChange).toHaveBeenCalledExactlyOnceWith({
            start: december(10),
            end: december(13),
        });
    });

    it('reacts to the mouse over a day, not to a finger', () => {
        open();
        fireEvent.pointerEnter(cell(10), { pointerType: 'touch' });
        expect(cell(10).className).not.toContain('hovered');
        fireEvent.pointerEnter(cell(11), { pointerType: 'mouse' });
        expect(cell(11).className).toContain('hovered');
        fireEvent.pointerLeave(cell(11), { pointerType: 'mouse' });
        expect(cell(11).className).not.toContain('hovered');
    });

    it('marks the days up to the pointer after the first click', () => {
        open();
        fireEvent.mouseEnter(cell(12).parentElement!);
        expect(cell(12).parentElement).toHaveAttribute('aria-selected', 'false');
        fireEvent.click(cell(10));
        fireEvent.mouseEnter(cell(12).parentElement!);
        const selected = document.querySelectorAll('td[aria-selected="true"]');
        expect([...selected].map((td) => td.textContent)).toEqual(['10', '11', '12']);
        expect(cell(10).className).toContain('endpoint');
        expect(cell(10).parentElement?.className).toContain('rangeStart');
        expect(cell(11).className).not.toContain('endpoint');
        expect(cell(12).parentElement?.className).toContain('rangeEnd');
        expect(cell(12)).toHaveAttribute(
            'aria-label',
            'Saturday, December 12, 2026 selected (Click to finish selecting date range)',
        );
    });

    it('keeps the first click over a click outside, and drops it on Escape', async () => {
        const onChange = open();
        fireEvent.click(cell(10));
        await clickOutside();
        fireEvent.click(trigger());
        press('Escape');
        fireEvent.click(trigger());
        fireEvent.click(cell(12));
        expect(onChange).not.toHaveBeenCalled();
        await clickOutside();
        fireEvent.click(trigger());
        fireEvent.click(cell(14));
        expect(onChange).toHaveBeenCalledExactlyOnceWith(days(december(12), december(14)));
    });

    it('describes the range and never marks a day after today', async () => {
        const { rerender } = render(<Calendar />);
        fireEvent.click(trigger());
        const grid = find('table');
        const caption = find('caption');
        expect(caption).toBeEmptyDOMElement();
        expect(grid).not.toHaveAttribute('aria-describedby');

        rerender(<Calendar value={days(december(20), december(28))} />);
        const text = 'Selected Range: December 20, 2026 to December 28, 2026';
        expect(caption).toHaveTextContent(text);
        expect(grid).toHaveAttribute('aria-describedby', caption.id);
        expect(cell(24).parentElement).toHaveAttribute('aria-selected', 'true');
        expect(cell(25).parentElement).toHaveAttribute('aria-selected', 'true');
        await waitFor(() => expect(find('[data-live-announcer]')).toHaveTextContent(text));

        rerender(<Calendar value={days(december(18))} />);
        expect(caption).toHaveTextContent('Selected Date: Friday, December 18, 2026');
    });

    it('goes to another month with the arrows', () => {
        open();
        const tabbable = () => find('td [tabindex="0"]').textContent;
        fireEvent.click(screen.getByLabelText('Previous'));
        expect([title(), tabbable()]).toEqual(['November 2026', '24']);
        // From here on production focuses the first day.
        fireEvent.click(screen.getByLabelText('Previous'));
        expect([title(), tabbable()]).toEqual(['October 2026', '1']);
        fireEvent.click(screen.getByLabelText('Next'));
        expect([title(), tabbable()]).toEqual(['November 2026', '1']);
    });

    it.each([
        ['ArrowLeft', false, 'December 2026', '23'],
        ['ArrowRight', false, 'December 2026', '25'],
        ['ArrowUp', false, 'December 2026', '17'],
        ['ArrowDown', false, 'December 2026', '31'],
        ['Home', false, 'December 2026', '1'],
        ['End', false, 'December 2026', '31'],
        ['PageUp', false, 'November 2026', '24'],
        ['PageDown', false, 'January 2027', '24'],
        ['PageUp', true, 'December 2025', '24'],
        ['PageDown', true, 'December 2027', '24'],
    ])('moves the focus with %s (shift: %s) to %s, day %s', (key, shift, month, day) => {
        open();
        expect(document.activeElement).toBe(cell(24));
        press(key, shift);
        expect([title(), document.activeElement?.textContent]).toEqual([month, day]);
    });

    it('selects the focused day with Enter and Space', () => {
        const onChange = open();
        press('Enter');
        press('ArrowLeft');
        press(' ');
        expect(onChange).toHaveBeenCalledExactlyOnceWith(days(december(23), december(24)));
    });

    it('stays between minValue and maxValue', () => {
        const onChange = open({ minValue: december(10, 9), maxValue: december(26) });
        for (const day of [9, 27]) {
            expect(cell(day)).toHaveAttribute('aria-disabled', 'true');
            expect(cell(day)).not.toHaveAttribute('tabindex');
        }
        expect(cell(26)).not.toHaveAttribute('aria-disabled');
        expect(screen.getByLabelText('Previous')).toBeDisabled();
        expect(screen.getByLabelText('Next')).toBeDisabled();
        fireEvent.click(cell(9));
        fireEvent.click(cell(12));
        expect(onChange).not.toHaveBeenCalled();
        fireEvent.click(cell(10));
        expect(onChange).toHaveBeenCalledExactlyOnceWith({
            start: december(10, 9),
            end: days(december(12)).end,
        });
    });

    it('tightens the rows in the compact layout', () => {
        open({ compact: true });
        expect(find('tbody').className).toContain('tbodyCompact');
        expect(find('tr').className).toContain('rowCompact');
    });
});

/* ================================================================== */
/*  Start / End fields                                                 */
/* ================================================================== */

describe('Calendar fields', () => {
    const value = days(december(10), december(14));

    it('shows the range, and today when there is none', () => {
        open({ value });
        expect(field('start-date').value).toBe('Dec 10, 2026');
        expect(field('time').value).toMatch(/^12:00\sAM$/);
        expect(field('end-date').value).toBe('Dec 14, 2026');
        expect(field('time', 1).value).toMatch(/^11:59\sPM$/);
    });

    it('applies today when nothing was chosen', () => {
        const onChange = open();
        fireEvent.click(screen.getByText('Apply'));
        expect(onChange).toHaveBeenCalledExactlyOnceWith({
            start: december(24),
            end: december(24, 23, 59),
        });
        expect(trigger()).toHaveTextContent('Thu, Dec 24');
        expect(dialog()).toBeNull();
    });

    it.each([
        ['Enter', () => enter(field('time'))],
        ['Apply', () => fireEvent.click(screen.getByText('Apply'))],
    ])('commits what is typed on %s and closes', (_, commit) => {
        const onChange = open({ value });
        type(field('start-date'), 'December 11, 2026');
        type(field('time'), '1:30PM');
        type(field('time', 1), '17:45');
        expect(onChange).not.toHaveBeenCalled();
        commit();
        expect(onChange).toHaveBeenCalledExactlyOnceWith({
            start: december(11, 13, 30),
            end: december(14, 17, 45),
        });
        expect(dialog()).toBeNull();
        fireEvent.click(trigger());
        expect(field('start-date').value).toBe('Dec 11, 2026');
    });

    it('complains on Enter only, and stops once the field is edited', () => {
        const onChange = open({ value });
        type(field('start-date'), 'someday');
        expect(screen.queryByText('Invalid date format')).toBeNull();
        enter(field('start-date'));
        expect(screen.getByText('Invalid date format')).toBeInTheDocument();
        expect(field('start-date')).toHaveAttribute('aria-invalid', 'true');
        expect(field('end-date')).toHaveAttribute('aria-invalid', 'false');
        expect(onChange).not.toHaveBeenCalled();
        type(field('start-date'), 'Dec 11, 2026');
        expect(screen.queryByText('Invalid date format')).toBeNull();
    });

    it.each([
        ['Invalid time format', 'time', '99:99'],
        ['Start date cannot be after end date', 'start-date', 'Dec 15, 2026'],
        ['Outside of allowed range', 'start-date', 'Dec 1, 2026'],
        ['Outside of allowed range', 'end-date', 'Dec 30, 2026'],
    ])('refuses with "%s"', (message, label, text) => {
        const onChange = open({ value, minValue: december(5), maxValue: december(26) });
        type(field(label), text);
        enter(field(label));
        expect(screen.getByText(message)).toBeInTheDocument();
        expect(onChange).not.toHaveBeenCalled();
    });

    it('refuses an end that is not after the start on the same day', () => {
        open({ value: days(december(10)) });
        type(field('time', 1), '12:00 AM');
        enter(field('time', 1));
        expect(screen.getByText('End time must be after start time')).toBeInTheDocument();
    });

    it('leaves out the times only', () => {
        open({ showTimeInput: false });
        expect(field('time')).toBeUndefined();
        expect(field('start-date')).toBeInTheDocument();
        expect(screen.getByText('Apply')).toBeInTheDocument();
        expect(screen.getByLabelText('Timezone')).toBeInTheDocument();
    });

    it.each([false, true])('comes before the grid in the DOM (horizontal: %s)', (horizontal) => {
        open({ horizontalLayout: horizontal });
        const panel = find('[role="dialog"] .panel');
        expect(panel.classList.contains('panelHorizontal')).toBe(horizontal);
        expect(panel.firstElementChild?.className).toBe('inputs');
        expect(panel.querySelector('.inputColumns') !== null).toBe(horizontal);
    });

    describe('timezone', () => {
        const morning = {
            start: new Date(Date.UTC(2026, 11, 10)),
            end: new Date(Date.UTC(2026, 11, 10, 12)),
        };

        it('offers UTC and the local zone, and reads the range again on a change', () => {
            open({ value: morning });
            const select = screen.getByLabelText<HTMLSelectElement>('Timezone');
            expect(select.options).toHaveLength(2);
            expect(select.options[1].text).toMatch(/^Local \(.+\)$/);
            fireEvent.change(select, { target: { value: 'UTC' } });
            expect(field('start-date').value).toBe('Dec 10, 2026');
            expect(field('time').value).toMatch(/^12:00\sAM$/);
            expect(field('time', 1).value).toMatch(/^12:00\sPM$/);
        });

        it('names a pinned zone, and reads and writes the fields in it', () => {
            const onChange = open({ value: morning, pinnedTimezone: 'America/Los_Angeles' });
            expect(screen.queryByLabelText('Timezone')).toBeNull();
            expect(screen.getByText('Pacific Time').tagName).toBe('SPAN');
            expect(field('start-date').value).toBe('Dec 9, 2026');
            expect(field('time').value).toMatch(/^04:00\sPM$/);
            type(field('time'), '9:00 AM');
            enter(field('time'));
            expect(onChange).toHaveBeenCalledExactlyOnceWith({
                start: new Date(Date.UTC(2026, 11, 9, 17)),
                end: morning.end,
            });
        });
    });
});

/* ================================================================== */
/*  Presets                                                            */
/* ================================================================== */

describe('Calendar presets', () => {
    it('has no preset box without presets', () => {
        render(<Calendar />);
        expect(screen.queryByTestId('calendar/combobox-input')).toBeNull();
    });

    it.each([
        ['beside', {}, 'before'],
        ['stacked', { stacked: true }, 'before'],
        ['compact', { compact: true }, 'after'],
    ])('puts the box of the %s layout %s the trigger', (name, props, place) => {
        const { container } = render(<Calendar {...props} presets={PRESETS} />);
        expect(container.firstElementChild?.className).toContain(name);
        const follows =
            combobox().compareDocumentPosition(trigger()) & Node.DOCUMENT_POSITION_FOLLOWING;
        expect(follows !== 0).toBe(place === 'before');
    });

    it('lists the presets and applies the picked one', () => {
        const onChange = vi.fn();
        const { container } = render(<Page onChange={onChange} presets={PRESETS} />);
        expect(combobox()).toHaveAttribute('placeholder', 'Select Period');
        expect(combobox()).toHaveAttribute('data-state', 'closed');
        fireEvent.click(combobox());
        expect(options()).toEqual(['Last 3 Days', 'Last 7 Days', 'Last 14 Days']);
        expect(container).not.toContainElement(screen.getByRole('listbox'));
        fireEvent.click(screen.getByText('Last 7 Days'));
        const { start, end } = PRESETS['last-7-days'];
        expect(onChange).toHaveBeenCalledExactlyOnceWith({ start, end });
        expect(screen.queryByRole('listbox')).toBeNull();
        expect(combobox().value).toBe('Last 7 Days');
        expect(trigger()).toHaveTextContent('Dec 17 - 24');
    });

    it('passes the key of the preset along, and none for another range', () => {
        const onChange = vi.fn();
        render(<Calendar onChange={onChange} presets={PRESETS} />);
        fireEvent.click(combobox());
        fireEvent.click(screen.getByText('Last 7 Days'));
        expect(onChange).toHaveBeenLastCalledWith(expect.anything(), 'last-7-days');
        fireEvent.click(trigger());
        fireEvent.click(cell(10));
        fireEvent.click(cell(14));
        expect(onChange).toHaveBeenLastCalledWith(expect.anything(), undefined);
    });

    it('stays with the value when the page refuses a preset', () => {
        render(<Calendar compact presets={PRESETS} value={days(december(2))} />);
        fireEvent.click(combobox());
        fireEvent.click(screen.getByText('Last 7 Days'));
        blur();
        expect(trigger()).toHaveTextContent('Wed, Dec 2');
        expect(combobox().value).toBe('Select Period');
    });

    it('keeps the list open while the range is cleared', async () => {
        const onChange = vi.fn();
        render(
            <Page allowClear onChange={onChange} presets={PRESETS} value={days(december(2))} />,
        );
        focus();
        fireEvent.click(combobox());
        await act(() => new Promise((resolve) => setTimeout(resolve)));
        // The press closes the list. It is still there, fading out, when the button takes the
        // focus, and that opens it again. jsdom does not know animations, so Radix is told.
        const real = window.getComputedStyle;
        vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) =>
            element.getAttribute('data-state') === 'closed'
                ? ({ animationName: 'fade', display: 'block' } as CSSStyleDeclaration)
                : real(element, pseudo),
        );
        const clear = screen.getByLabelText('Clear input value');
        fireEvent.pointerDown(clear, { pointerType: 'mouse' });
        act(() => clear.focus());
        fireEvent.click(clear);
        await act(() => new Promise((resolve) => setTimeout(resolve)));
        expect(onChange).toHaveBeenCalledExactlyOnceWith(undefined);
        expect(options()).toHaveLength(3);
        expect(document.activeElement).toBe(combobox());
    });

    it('stands alone, with the hints, when the date button is hidden', () => {
        const { container } = render(<Page compact hideDateButton presets={PRESETS} />);
        const root = container.firstElementChild!;
        expect(screen.queryByTestId('calendar/trigger/button')).toBeNull();
        expect(root).toHaveClass('standalone');
        expect(root).not.toHaveClass('joined');
        fireEvent.click(combobox());
        expect(screen.getByText('yesterday')).toBeInTheDocument();
        fireEvent.click(screen.getByText('Last 7 Days'));
        expect(combobox().value).toBe('Last 7 Days');
    });

    describe('in groups', () => {
        const onLockedClick = vi.fn();
        const onUpgrade = vi.fn();
        const groups: CalendarPresets = [
            {
                presets: [
                    { key: 'short', text: 'Last 3 Days', ...days(december(21), december(24)) },
                ],
            },
            {
                title: 'Longer',
                divider: true,
                presets: [
                    { key: 'week', text: 'Last 7 Days', ...days(december(17), december(24)) },
                    { key: 'month', text: 'Last Month', start: december(1) },
                    { key: 'all', text: 'Upgrade', start: december(1), onClick: onUpgrade },
                ],
            },
        ];

        afterEach(() => vi.clearAllMocks());

        it('puts a heading above them and starts on the one of presetKey', () => {
            render(<Page presetKey="week" presets={groups} />);
            expect(combobox().value).toBe('Last 7 Days');
            expect(trigger()).toHaveTextContent('Dec 17 - 24');
            focus();
            fireEvent.click(combobox());
            const group = screen.getByRole('group', { name: 'Longer' });
            expect(group.parentElement).toHaveClass('presetGroup', 'presetGroupDivided');
            expect(group).not.toHaveTextContent('Last 3 Days');
            expect(options()).toHaveLength(4);
            // A group without a match goes, heading and all.
            type(combobox(), '3 d');
            expect(options()).toEqual(['Last 3 Days']);
            expect(screen.queryByText('Longer')).toBeNull();
        });

        it('takes the present as the end of a preset that has none', () => {
            const onChange = vi.fn();
            render(<Calendar onChange={onChange} presets={groups} />);
            fireEvent.click(combobox());
            fireEvent.click(screen.getByText('Last Month'));
            expect(onChange).toHaveBeenCalledExactlyOnceWith(
                { start: december(1), end: NOW },
                'month',
            );
            // Without a value the preset itself is shown, up to the end of today.
            expect(trigger()).toHaveTextContent('Dec 1 - 24');
        });

        it('locks a preset before minValue, unless it has a click of its own', () => {
            const onChange = vi.fn();
            render(
                <Page
                    minValue={december(10)}
                    onChange={onChange}
                    onLockedClick={onLockedClick}
                    presets={groups}
                />,
            );
            fireEvent.click(combobox());
            const [, week, month, upgrade] = screen.getAllByRole('option');
            expect(week.querySelector('svg')).toBeNull();
            expect(month.querySelector('svg')).toBeInTheDocument();
            expect(upgrade.querySelector('svg')).toBeNull();
            fireEvent.click(month);
            expect(onLockedClick).toHaveBeenCalledExactlyOnceWith('Last Month');
            fireEvent.click(upgrade);
            expect(onUpgrade).toHaveBeenCalledOnce();
            expect(onChange).not.toHaveBeenCalled();
            expect(options()).toHaveLength(4);
        });
    });

    it('remembers a picked preset even without a value', () => {
        render(<Calendar presets={PRESETS} />);
        fireEvent.click(combobox());
        fireEvent.click(screen.getByText('Last 3 Days'));
        expect(trigger()).toHaveTextContent('Dec 21 - 24');
    });

    it('starts on the preset of presetIndex, until another one is picked', () => {
        render(<Page presetIndex={1} presets={PRESETS} />);
        expect(combobox().value).toBe('Last 7 Days');
        expect(trigger()).toHaveTextContent('Dec 17 - 24');
        fireEvent.click(combobox());
        fireEvent.click(screen.getByText('Last 3 Days'));
        expect(trigger()).toHaveTextContent('Dec 21 - 24');
        expect(combobox().value).toBe('Last 3 Days');
    });

    it('shows the name of the preset that the page goes to after a pick', () => {
        const { rerender } = render(<Calendar presets={PRESETS} />);
        fireEvent.click(combobox());
        fireEvent.click(screen.getByText('Last 7 Days'));
        rerender(<Calendar presets={PRESETS} value={days(december(17), december(24))} />);
        expect(combobox().value).toBe('Last 7 Days');
        rerender(<Calendar presets={PRESETS} value={days(december(21), december(24))} />);
        expect(combobox().value).toBe('Last 3 Days');
        rerender(<Calendar presets={PRESETS} value={days(december(1))} />);
        expect(combobox().value).toBe('Select Period');
    });

    it('falls back to "Select Period" for a range from the grid', () => {
        render(<Page presets={PRESETS} />);
        fireEvent.click(combobox());
        fireEvent.click(screen.getByText('Last 7 Days'));
        fireEvent.click(trigger());
        fireEvent.click(cell(10));
        fireEvent.click(cell(14));
        expect(combobox().value).toBe('Select Period');
    });

    it('is empty while it has the focus, with the chosen name as placeholder', () => {
        render(<Page presetIndex={2} presets={PRESETS} />);
        focus();
        expect(combobox().value).toBe('');
        expect(combobox()).toHaveAttribute('placeholder', 'Last 14 Days');
        blur();
        expect(combobox().value).toBe('Last 14 Days');
    });

    it.each([
        ['14', ['Last 14 Days']],
        // Not part of any name; the keywords turn it into "Last 7 Days".
        ['7d', ['Last 7 Days']],
        // A bare number stands for that many days.
        ['3', ['Last 3 Days']],
        ['zzz', ['zzz']],
    ])('narrows the list to what "%s" can mean', (text, expected) => {
        render(<Page presets={PRESETS} />);
        focus();
        type(combobox(), text);
        expect(options()).toEqual(expected);
    });

    it('reads typed text as a period, within the limits', () => {
        const onChange = vi.fn();
        render(<Page minValue={december(12)} onChange={onChange} presets={PRESETS} />);
        focus();
        type(combobox(), '2 weeks');
        enter(combobox());
        expect(onChange).toHaveBeenCalledExactlyOnceWith(days(december(12), december(24)));
        blur();
        expect(combobox().value).toBe('2 weeks');
    });

    it('flags text that is no period until it is edited', () => {
        const onChange = vi.fn();
        render(<Page onChange={onChange} presets={PRESETS} />);
        focus();
        type(combobox(), 'zzz');
        expect(combobox()).toHaveAttribute('data-error', 'false');
        fireEvent.click(screen.getByText('zzz'));
        expect(combobox()).toHaveAttribute('data-error', 'true');
        expect(onChange).not.toHaveBeenCalled();
        type(combobox(), 'zz');
        expect(combobox()).toHaveAttribute('data-error', 'false');
    });

    it('offers example periods next to the list, except in the compact layout', () => {
        const { unmount } = render(<Page presets={PRESETS} />);
        fireEvent.click(combobox());
        fireEvent.click(screen.getByText('yesterday'));
        expect(trigger()).toHaveTextContent('Wed, Dec 23');
        unmount();
        render(<Page compact presets={PRESETS} />);
        fireEvent.click(combobox());
        expect(options()).toHaveLength(3);
        expect(screen.queryByText('yesterday')).toBeNull();
    });

    it('gives the room to the box or to the trigger in the compact layout', () => {
        render(<Page compact presets={PRESETS} />);
        const minimized = () => [
            combobox().style.color === 'transparent',
            trigger().className.includes('triggerMinimized'),
        ];
        expect(minimized()).toEqual([true, false]);
        focus();
        expect(minimized()).toEqual([false, true]);
        expect(trigger()).toHaveTextContent(/^$/);
        expect(trigger()).toHaveAttribute('title', 'Select Date Range');
        blur();
        expect(minimized()).toEqual([true, false]);
        // Once a preset is chosen the box stays the wide one.
        fireEvent.click(combobox());
        fireEvent.click(screen.getByText('Last 7 Days'));
        expect(minimized()).toEqual([false, true]);
    });
});

/* ================================================================== */
/*  Phones: a drawer instead of a popover                              */
/* ================================================================== */

describe('Calendar on a phone', () => {
    beforeEach(() => {
        vi.stubGlobal('matchMedia', (media: string) =>
            Object.assign(new EventTarget(), { matches: true, media }),
        );
    });

    const closed = () => waitFor(() => expect(dialog()).toBeNull());

    it('opens the dates in a drawer that closes with a complete range', async () => {
        const onChange = vi.fn();
        render(<Page allowClear onChange={onChange} value={days(december(20))} />);
        const button = screen.getByText('Sun, Dec 20').closest('button')!;
        expect(button).not.toHaveAttribute('aria-haspopup');
        expect(screen.queryByLabelText('Clear input value')).toBeNull();
        fireEvent.click(button);
        expect(await screen.findByRole('dialog', { name: 'Select Date Range' })).toHaveClass(
            'drawer',
        );
        fireEvent.scroll(window);
        fireEvent.click(cell(10));
        expect(dialog()).not.toBeNull();
        fireEvent.click(cell(14));
        expect(onChange).toHaveBeenCalledExactlyOnceWith(days(december(10), december(14)));
        await closed();
        expect(button).toHaveTextContent('Dec 10 - 14');
    });

    it('opens in the modal Sheet around it', async () => {
        const portalContainer = { current: document.body.appendChild(document.createElement('div')) };
        render(
            <DialogContext.Provider value={{ portalContainer }}>
                <Page />
            </DialogContext.Provider>,
        );
        fireEvent.click(screen.getByText('Select Date Range'));
        expect(portalContainer.current).toContainElement(await screen.findByRole('dialog'));
        portalContainer.current.remove();
    });

    it('is all that closes with a tap beside it, in a drawer of the page', async () => {
        const onDismiss = vi.fn();
        render(
            <Drawer onDismiss={onDismiss} show>
                <Page />
            </Drawer>,
        );
        fireEvent.click(screen.getByText('Select Date Range'));
        const dates = await screen.findByRole('dialog', { name: 'Select Date Range' });
        // Base UI listens a moment later.
        await act(() => new Promise((resolve) => setTimeout(resolve, 60)));
        const beside = find('.drawerBackdrop');
        fireEvent.pointerDown(beside);
        fireEvent.mouseDown(beside);
        fireEvent.mouseUp(beside);
        fireEvent.click(beside);
        await waitFor(() => expect(dates).not.toBeInTheDocument());
        expect(onDismiss).not.toHaveBeenCalled();
    });

    it('names the drawer after the single mode and tells about the click', async () => {
        const onClick = vi.fn();
        render(<Page onClick={onClick} selectionMode="single" />);
        fireEvent.click(screen.getByText('Select Date'));
        expect(onClick).toHaveBeenCalledOnce();
        expect(await screen.findByRole('dialog', { name: 'Select Date' })).toBeInTheDocument();
    });

    it('has no way to the presets when it is disabled', () => {
        render(<Calendar disabled presets={PRESETS} />);
        expect(screen.getByRole('button', { name: 'Select Period' })).toBeDisabled();
    });

    it('opens the presets in a drawer of their own', async () => {
        render(<Page presets={PRESETS} />);
        fireEvent.click(screen.getByText('Select Period'));
        const drawer = await screen.findByRole('dialog', { name: 'Select Period' });
        expect(drawer.querySelector('table')).toBeNull();
        expect(options()).toHaveLength(3);
        for (const name of ['Close menu', 'Done']) {
            expect(screen.getByRole('button', { name })).toHaveAttribute('type', 'button');
        }
        fireEvent.click(screen.getByText('Last 7 Days'));
        await closed();
        expect(screen.getByText('Last 7 Days').tagName).toBe('BUTTON');
        expect(screen.getByText('Dec 17 - 24')).toBeInTheDocument();
    });

    it('keeps typed text on the button after the drawer is closed', async () => {
        render(<Page presets={PRESETS} />);
        fireEvent.click(screen.getByText('Select Period'));
        await screen.findByRole('dialog');
        type(find('[cmdk-input]'), '14');
        expect(options()).toEqual(['Last 14 Days']);
        fireEvent.click(screen.getByText('Done'));
        await closed();
        expect(screen.getByText('14').tagName).toBe('BUTTON');
    });
});
