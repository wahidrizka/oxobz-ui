'use client';

import { useEffect, useRef, useState, type HTMLAttributes } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Command } from 'cmdk';
import { useFocusRing } from 'react-aria';
import { ChevronDown, ChevronUp, Clock, LockClosed, MagnifyingGlass } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { useDialogContainer } from '../../utils/dialog-context';
import { CalendarDrawer } from './CalendarDrawer';
import { startOf, type RangeValue } from './calendar-dates';
import { parsePeriod } from './parse-period';
import type { RangeCalendar } from './use-range-calendar';
import styles from './Calendar.module.css';

/** A single named preset range entry (see {@link CalendarPresets}). */
export interface CalendarPresetEntry {
    /** Title Case label shown in the preset listbox, e.g. `"Last 7 Days"`. */
    text: string;
    /** Range start applied when the preset is picked. */
    start: Date;
    /** Range end applied when the preset is picked. Default: that moment. */
    end?: Date;
    /** Runs instead of picking the range. */
    onClick?: () => void;
}

type KeyedPreset = CalendarPresetEntry & { key: string };

/** Presets that belong together in the list. */
export interface CalendarPresetGroup {
    /** Heading above them. */
    title?: string;
    /** Draws a line above the heading. */
    divider?: boolean;
    presets: KeyedPreset[];
}

/**
 * Named preset ranges keyed by a stable id (e.g. `"last-7-days"`), or groups
 * of them; the preset listbox displays them in insertion order.
 */
export type CalendarPresets = Record<string, CalendarPresetEntry> | CalendarPresetGroup[];

const groupsOf = (presets: CalendarPresets = {}): CalendarPresetGroup[] =>
    Array.isArray(presets)
        ? presets
        : [{ presets: Object.entries(presets).map(([key, preset]) => ({ ...preset, key })) }];

export const listPresets = (presets?: CalendarPresets): KeyedPreset[] =>
    groupsOf(presets).flatMap((group) => group.presets);

/* ------------------------------------------------------------------ */
/*  Suggestions                                                        */
/* ------------------------------------------------------------------ */

const PLACEHOLDER = 'Select Period';

const RELATIVE_CHIPS = ['45m', '12 hours', '10d', '2 weeks', 'last month', 'yesterday', 'today'];
const FIXED_CHIPS = ['Jan 1', 'Jan 1 - Jan 2', '1/1', '1/1 - 1/2'];

const KEYWORDS: Record<string, string[]> = {
    past: ['Past month', 'Past week', 'Past day', 'Past hour'],
    last: ['Last month', 'Last week', 'Last day', 'Last hour'],
    days: ['Last %i Days'],
    weeks: ['Last %i Weeks'],
    months: ['Last %i Months'],
    years: ['Last %i Years'],
    yesterday: ['Yesterday'],
    today: ['Today'],
    january: ['January'],
    february: ['February'],
    march: ['March'],
    april: ['April'],
    may: ['May'],
    june: ['June'],
    july: ['July'],
    august: ['August'],
    september: ['September'],
    october: ['October'],
    november: ['November'],
    december: ['December'],
};
const NUMBER_ONLY = ['Last %i Days', 'Last %i Weeks', 'Last %i Months', 'Last %i Years'];

/**
 * The texts the typed text could stand for, ported from the live bundle:
 * presets that contain it; otherwise, for a bare number, "Last N Days/Weeks/…";
 * otherwise the first keyword that contains its letters, filled with its number.
 * Only suggestions that are one of the presets end up in the list.
 */
function suggest(typed: string, presetTexts: string[]): string[] {
    const matches = presetTexts.filter((text) => text.toLowerCase().includes(typed.toLowerCase()));
    if (!typed || matches.length > 0) return matches;
    const number = /\d+/.exec(typed)?.[0];
    if (/^\s*\d+\s*$/.test(typed)) return NUMBER_ONLY.map((text) => text.replace('%i', `${number}`));
    const letters = typed.replace(/\d|\s/g, '').toLowerCase();
    const keyword = Object.keys(KEYWORDS).find((key) => key.includes(letters));
    if (!keyword) return [];
    return KEYWORDS[keyword]
        .filter((text) => text.includes('%i') === Boolean(number))
        .map((text) => text.replace('%i', `${number}`));
}

/* ------------------------------------------------------------------ */
/*  State                                                              */
/* ------------------------------------------------------------------ */

/**
 * The presets that start and end in the same minutes as the range. One without
 * an end is recognised by its start alone.
 */
function matchPresets(presets: CalendarPresets | undefined, range: RangeValue<Date>): KeyedPreset[] {
    const minute = (date: Date) => +startOf(date, 'minute');
    return listPresets(presets).filter(
        ({ start, end }) =>
            minute(start) === minute(range.start) && (!end || minute(end) === minute(range.end)),
    );
}

/** Key of the preset that the range is. */
export const matchPreset = (
    presets: CalendarPresets | undefined,
    range: RangeValue<Date>,
): string | null => matchPresets(presets, range)[0]?.key ?? null;

const sameRange = (a: RangeValue<Date> | null, b: RangeValue<Date> | null): boolean =>
    a?.start.getTime() === b?.start.getTime() && a?.end.getTime() === b?.end.getTime();

export interface PresetBoxOptions {
    presets?: CalendarPresets;
    /** The preset that `presetIndex` or `presetKey` points at. */
    defaultPreset?: KeyedPreset;
    calendar: RangeCalendar;
    disabled: boolean;
    minValue?: Date;
    maxValue?: Date;
}

export type PresetBox = ReturnType<typeof usePresetBox>;

/** What the preset box shows and what a picked or typed period does, ported from the live bundle. */
export function usePresetBox({
    presets,
    defaultPreset,
    calendar,
    disabled,
    minValue,
    maxValue,
}: PresetBoxOptions) {
    const [text, setText] = useState(defaultPreset?.text ?? '');
    const [typed, setTyped] = useState('');
    const [isDirty, setDirty] = useState(false);
    const [isOpen, setOpen] = useState(false);
    const [hasError, setError] = useState(false);
    const [lastRange, setLastRange] = useState<RangeValue<Date> | null>(null);
    const ring = useFocusRing({ isTextInput: true });
    // Written out, so that our declarations do not name a package of react-aria's own.
    const focusProps: HTMLAttributes<HTMLInputElement> = ring.focusProps;
    const { isFocused } = ring;

    // Production does this on every render. With `presetIndex` the box then keeps
    // the name of that preset, whichever one is picked. Not copied.
    const defaultText = defaultPreset?.text;
    useEffect(() => {
        if (defaultText) setText(defaultText);
    }, [defaultText]);

    const { value } = calendar;
    const names = value ? matchPresets(presets, value).map((preset) => preset.text) : [];
    // Without a name when the range came from neither a preset nor this box, e.g. from the grid.
    let inputValue = disabled ? text : PLACEHOLDER;
    if (isDirty) inputValue = typed;
    else if (sameRange(value, lastRange) || names.includes(text)) inputValue = text;
    // The page or the bracket keys went to another preset. Production keeps the old name.
    // As there, the box shows none before anything was picked in it.
    else if (names.length > 0) inputValue = text && names[0];

    return {
        text,
        typed,
        inputValue,
        isOpen,
        setOpen,
        hasError,
        isFocused,
        focusProps,
        type(next: string) {
            setOpen(true);
            setError(false);
            setDirty(true);
            setTyped(next);
        },
        pick(next: string) {
            setError(false);
            setDirty(false);
            setTyped('');
            setText(next);
            setOpen(false);
            const preset = listPresets(presets).find((entry) => entry.text === next);
            let range: RangeValue<Date>;
            if (preset) {
                range = { start: preset.start, end: preset.end ?? new Date() };
            } else {
                const period = parsePeriod(next);
                if (!period) {
                    setError(true);
                    return;
                }
                const start = minValue && period.start < minValue ? minValue : period.start;
                const end = maxValue && period.end > maxValue ? maxValue : period.end;
                range = { start: start > end ? end : start, end };
                setTyped('');
            }
            calendar.setValue(range);
            setLastRange(range);
        },
        toggle(open: boolean) {
            setTyped('');
            setDirty(false);
            setOpen(open);
        },
        clear() {
            setText('');
            setTyped('');
            setLastRange(null);
        },
    };
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

interface PresetListProps {
    presets: CalendarPresets;
    typed: string;
    minValue?: Date;
    onLockedClick?: (text: string) => void;
    onPick: (text: string) => void;
}

function PresetList({ presets, typed, minValue, onLockedClick, onPick }: PresetListProps) {
    const groups = groupsOf(presets)
        .map((group) => {
            const suggested = suggest(
                typed,
                group.presets.map(({ text }) => text),
            );
            return {
                ...group,
                presets: group.presets.filter(({ text }) => suggested.includes(text)),
            };
        })
        .filter((group) => group.presets.length > 0);

    const item = ({ key, text, start, onClick }: KeyedPreset) => {
        const isLocked = !onClick && onLockedClick && minValue && start < minValue;
        const pick = isLocked ? onLockedClick : onPick;
        return (
            <Command.Item
                key={key}
                className={styles.presetItem}
                onMouseUp={(event) => event.preventDefault()}
                onPointerDown={(event) => event.preventDefault()}
                onSelect={() => (onClick ? onClick() : pick(text))}
            >
                <div className={cn(styles.presetItemRow, isLocked && styles.presetItemLocked)}>
                    <span className={styles.presetItemText}>{text}</span>
                    <span className={styles.presetItemAside}>
                        {isLocked ? <LockClosed /> : null}
                    </span>
                </div>
            </Command.Item>
        );
    };

    return (
        <Command.List className={styles.presetList}>
            {groups.length > 0 ? (
                groups.flatMap((group) =>
                    group.title ? (
                        <Command.Group
                            key={group.title}
                            className={cn(
                                styles.presetGroup,
                                group.divider && styles.presetGroupDivided,
                            )}
                            heading={group.title}
                        >
                            {group.presets.map(item)}
                        </Command.Group>
                    ) : (
                        group.presets.map(item)
                    ),
                )
            ) : (
                /* Nothing matches: the typed text itself, to be read as a period. */
                <Command.Item className={styles.presetItemTyped} onSelect={() => onPick(typed)}>
                    <span className={styles.presetItemText}>{typed}</span>
                </Command.Item>
            )}
        </Command.List>
    );
}

export interface PresetComboboxProps extends Pick<PresetListProps, 'minValue' | 'onLockedClick'> {
    box: PresetBox;
    presets: CalendarPresets;
    compact: boolean;
    disabled: boolean;
    /** Compact layout while the trigger is the wide one: only the chevron is left. */
    minimized: boolean;
    /** Compact layout that is as wide as its parent. */
    fillsRow: boolean;
    small: boolean;
    stacked: boolean;
    isMobile: boolean;
}

/** The clear button of the calendar, which does not close the list. */
const isClearButton = (target: EventTarget | null) =>
    target instanceof Element && target.closest('[data-clear-button]') !== null;

/**
 * The preset box next to the trigger: a cmdk input with a Radix popover, or on
 * a phone a button with a drawer.
 */
export function PresetCombobox({
    box,
    presets,
    compact,
    disabled,
    minimized,
    fillsRow,
    small,
    stacked,
    isMobile,
    minValue,
    onLockedClick,
}: PresetComboboxProps) {
    const inputRef = useRef<HTMLInputElement>(null);
    const sheet = useDialogContainer(box.isOpen);
    const isFilled = box.inputValue !== '' && box.inputValue !== PLACEHOLDER;
    const minimizedWidth = small ? 'var(--ds-size-small)' : 'var(--ds-size-medium)';
    const byKeyboard = useRef(false);
    const pick = (text: string) => {
        box.pick(text);
        // Production always lets go of the focus. After Enter that would start Tab over at the top.
        if (!byKeyboard.current) setTimeout(() => inputRef.current?.blur());
    };
    const list = (
        <PresetList
            minValue={minValue}
            onLockedClick={onLockedClick}
            onPick={pick}
            presets={presets}
            typed={box.typed}
        />
    );
    const icons = (
        <>
            {compact ? null : <Clock className={styles.comboboxClock} color="gray-700" />}
            <ChevronDown className={styles.comboboxChevron} color="gray-700" />
            <div aria-hidden="true" className={styles.comboboxDivider} />
        </>
    );

    if (isMobile) {
        return (
            <>
                <div
                    className={cn(styles.combobox, minimized && styles.comboboxMinimized)}
                    style={minimized ? undefined : { width: 'var(--width)' }}
                >
                    <button
                        className={cn(styles.comboboxButton, isFilled && styles.comboboxFilled)}
                        disabled={disabled}
                        onClick={() => box.setOpen(true)}
                        style={{
                            textAlign: 'left',
                            ...(minimized && {
                                width: minimizedWidth,
                                padding: 0,
                                color: 'transparent',
                                overflow: 'hidden',
                            }),
                        }}
                        type="button"
                    >
                        {box.inputValue || PLACEHOLDER}
                    </button>
                    {icons}
                </div>
                <CalendarDrawer
                    onClose={() => box.setOpen(false)}
                    open={box.isOpen}
                    title={PLACEHOLDER}
                    variant="periods"
                >
                    <Command label="Combobox Menu" shouldFilter={false}>
                        <div className={styles.presetSearch}>
                            <Command.Input
                                className={styles.presetSearchInput}
                                onValueChange={box.type}
                            />
                            <div aria-hidden="true" className={styles.presetSearchIcon}>
                                <MagnifyingGlass size={18} />
                            </div>
                            <button
                                aria-label="Close menu"
                                className={styles.presetSearchClose}
                                onClick={() => box.setOpen(false)}
                                type="button"
                            >
                                <ChevronUp size={18} />
                            </button>
                        </div>
                        {list}
                    </Command>
                </CalendarDrawer>
            </>
        );
    }

    return (
        <Popover.Root onOpenChange={box.toggle} open={box.isOpen}>
            <Command
                className={cn(
                    styles.combobox,
                    minimized && styles.comboboxMinimized,
                    fillsRow && (minimized ? styles.rigid : styles.fill),
                )}
                label="Combobox Menu"
                onKeyDownCapture={() => {
                    byKeyboard.current = true;
                }}
                onPointerDownCapture={() => {
                    byKeyboard.current = false;
                }}
                shouldFilter={false}
            >
                <Popover.Anchor asChild>
                    <div className={styles.comboboxAnchor}>
                        <Popover.Trigger asChild>
                            <Command.Input
                                {...box.focusProps}
                                className={cn(
                                    styles.comboboxInput,
                                    box.text !== '' && styles.comboboxHasText,
                                    stacked && styles.comboboxStacked,
                                    (isFilled || box.isFocused) && styles.comboboxFilled,
                                )}
                                data-error={box.hasError}
                                data-testid="calendar/combobox-input"
                                /* Production leaves the box and the clear button in use. */
                                disabled={disabled}
                                onMouseDown={() => {
                                    setTimeout(() => inputRef.current?.select());
                                }}
                                onValueChange={box.type}
                                placeholder={minimized ? '' : box.inputValue || PLACEHOLDER}
                                ref={inputRef}
                                style={
                                    minimized
                                        ? {
                                              width: minimizedWidth,
                                              paddingRight: 0,
                                              color: 'transparent',
                                          }
                                        : undefined
                                }
                                value={box.isFocused ? box.typed : box.inputValue}
                            />
                        </Popover.Trigger>
                        {icons}
                    </div>
                </Popover.Anchor>
                <Popover.Portal container={sheet}>
                    <Popover.Content
                        align="start"
                        aria-label={PLACEHOLDER}
                        asChild
                        onCloseAutoFocus={(event) => event.preventDefault()}
                        onFocusOutside={(event) => {
                            if (!isClearButton(event.target)) return;
                            box.setOpen(true);
                            inputRef.current?.focus();
                            event.preventDefault();
                        }}
                        onOpenAutoFocus={(event) => event.preventDefault()}
                        sideOffset={8}
                        style={{ width: '100%' }}
                    >
                        <div
                            className={cn(
                                styles.presetPopover,
                                compact && styles.presetPopoverSingle,
                            )}
                            style={{
                                width: compact
                                    ? 'var(--radix-popover-trigger-width)'
                                    : 'calc(var(--radix-popover-trigger-width) * 2 + 2px)',
                                minWidth: compact ? '165px' : '370px',
                            }}
                        >
                            <div
                                className={cn(
                                    styles.presetPane,
                                    !compact && styles.presetPaneBordered,
                                )}
                            >
                                {list}
                            </div>
                            {compact ? null : (
                                <div className={styles.hints}>
                                    <p className={cn('text-copy-14', styles.hintTitle)}>
                                        Type relative times
                                    </p>
                                    <Chips chips={RELATIVE_CHIPS} onPick={pick} />
                                    <p
                                        className={cn('text-copy-14', styles.hintTitle)}
                                        style={{ marginTop: 16 }}
                                    >
                                        Type fixed times
                                    </p>
                                    <Chips chips={FIXED_CHIPS} onPick={pick} />
                                </div>
                            )}
                        </div>
                    </Popover.Content>
                </Popover.Portal>
            </Command>
        </Popover.Root>
    );
}

function Chips({ chips, onPick }: { chips: string[]; onPick: (chip: string) => void }) {
    return (
        <div className={styles.hintChips}>
            {chips.map((chip) => (
                <button
                    key={chip}
                    className={styles.hintChip}
                    onClick={() => onPick(chip)}
                    onMouseUp={(event) => event.preventDefault()}
                    onPointerDown={(event) => event.preventDefault()}
                    type="button"
                >
                    {chip}
                </button>
            ))}
        </div>
    );
}
