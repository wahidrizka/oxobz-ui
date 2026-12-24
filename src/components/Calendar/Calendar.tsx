'use client';

import {
    forwardRef,
    useEffect,
    useState,
    type CSSProperties,
    type HTMLAttributes,
    type KeyboardEvent,
    type MouseEventHandler,
} from 'react';
import * as Popover from '@radix-ui/react-popover';
import { useLocale } from 'react-aria';
import { Calendar as CalendarIcon, Cross } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { useDialogContainer } from '../../utils/dialog-context';
import { useDisabled } from '../../utils/disabled-context';
import { useHydrating } from '../../utils/use-hydrating';
import { useIsMobile } from '../../utils/use-is-mobile';
import { Button, type ButtonProps } from '../Button';
import { Skeleton } from '../Skeleton';
import { CalendarDrawer } from './CalendarDrawer';
import { CalendarGrid } from './CalendarGrid';
import { CalendarInputs } from './CalendarInputs';
import {
    PresetCombobox,
    listPresets,
    matchPreset,
    usePresetBox,
    type CalendarPresets,
} from './PresetCombobox';
import {
    endOf,
    formatRangeLabel,
    isSameDay,
    lengthOf,
    limitRange,
    now,
    shiftRange,
    startOf,
    weekStartOf,
    type CalendarDuration,
    type DateValue,
    type RangeValue,
} from './calendar-dates';
import { useRangeCalendar } from './use-range-calendar';
import styles from './Calendar.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

/** Trigger size — `medium` (default) or `small`, mirroring Geist's form sizes. */
export type CalendarSize = 'medium' | 'small';

export interface CalendarProps
    extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'onClick'> {
    /**
     * The selected range. The calendar is controlled, as in production: without
     * it only a picked preset is remembered. Pass `null` for an empty selection.
     */
    value?: RangeValue<DateValue> | null;
    /**
     * Fired with the completed range, and with `undefined` when the clear
     * button empties it, so that a `useState<RangeValue<DateValue>>()` setter
     * fits straight in. A range that is one of the presets comes with its key.
     */
    onChange?: (value: RangeValue<DateValue> | undefined, presetKey?: string) => void;
    /**
     * `"single"` picks one day with one click: `value` runs from its first to
     * its last moment, and there are no Start / End fields. Default `"range"`.
     */
    selectionMode?: 'range' | 'single';

    /** Trigger size. Default `"medium"`. */
    size?: CalendarSize;
    /** Neither the dates nor the presets can be changed. */
    disabled?: boolean;
    /** Show a loading placeholder over the trigger. Default `false`. */
    skeleton?: boolean;

    /** Earliest selectable date (inclusive). */
    minValue?: DateValue;
    /** Latest selectable date (inclusive). */
    maxValue?: DateValue;
    /** Longest range. A longer one is cut to it, unless it is one of the presets. */
    maxDuration?: CalendarDuration;

    /** Preset ranges. When given, a preset combobox is rendered next to the trigger. */
    presets?: CalendarPresets;
    /** Index of the preset that is selected at first, in the order of `presets`. */
    presetIndex?: number;
    /** The same by key, for presets in groups. */
    presetKey?: string;
    /**
     * Called with the text of a preset that starts before `minValue`, instead of
     * picking it. Such presets then carry a lock.
     */
    onLockedClick?: (text: string) => void;

    /** Trigger and preset combobox share one row, and only one of the two is wide at a time. */
    compact?: boolean;
    /** Preset combobox on top, trigger below. */
    stacked?: boolean;
    /** Put the inputs beside the grid instead of above or below it. */
    horizontalLayout?: boolean;
    /**
     * Width of the trigger and of the preset combobox, a number in pixels.
     * `"100%"` fills the parent. Default 250, or 180 when `compact`.
     */
    width?: number | string;

    /** Runs on a click on the trigger. */
    onClick?: MouseEventHandler<HTMLButtonElement>;
    buttonClassName?: string;
    buttonSuffix?: ButtonProps['suffix'];
    /** Default `button`. On Geist the trigger sends the form it stands in. */
    buttonTypeName?: ButtonProps['typeName'];
    /** Leave out the trigger, so that only the presets can be picked. */
    hideDateButton?: boolean;

    /** Show the time inputs next to the date inputs. Default `true`. */
    showTimeInput?: boolean;
    /** Lock the timezone to an IANA zone. It is shown by name, without a select. */
    pinnedTimezone?: string;
    /** Open at first. */
    defaultOpen?: boolean;
    /** Let the popover take the focus when no day does. */
    autoFocus?: boolean;
    /** Popover placement relative to the trigger. Default `"start"`. */
    popoverAlignment?: 'start' | 'center';
    /** Render a clear button while there is a selection. */
    allowClear?: boolean;

    /** data-version attribute matching Geist production output. */
    'data-version'?: string;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/** Stands in for a preset key while the range is none of the presets any more. */
const CUSTOM_KEY = '__custom';

/**
 * Calendar — a button that opens a popover (a drawer on phones) with a month
 * grid and Start / End fields, optionally joined to a combobox of presets.
 *
 * - The popover closes as soon as a selection is complete, and when the page scrolls.
 * - `[` and `]` move the selected range back and forth while the trigger has focus.
 *
 * ```html
 * <div data-oxobz-calendar data-version="v1" style="--calendar-width: 250px">
 *   <div cmdk-root>…preset combobox…</div>
 *   <span data-oxobz-skeleton>
 *     <div><button data-oxobz-button aria-haspopup="dialog">Select Date Range</button></div>
 *   </span>
 * </div>
 * ```
 */
const Calendar = forwardRef<HTMLDivElement, CalendarProps>(
    (
        {
            value,
            onChange,
            selectionMode = 'range',
            size = 'medium',
            disabled: disabledProp = false,
            skeleton = false,
            minValue,
            maxValue,
            maxDuration,
            presets,
            presetIndex,
            presetKey,
            onLockedClick,
            compact = false,
            stacked = false,
            horizontalLayout = false,
            width = compact ? 180 : 250,
            onClick,
            buttonClassName,
            buttonSuffix,
            buttonTypeName = 'button',
            hideDateButton = false,
            showTimeInput = true,
            pinnedTimezone,
            defaultOpen = false,
            autoFocus = false,
            popoverAlignment = 'start',
            allowClear = false,
            className,
            onKeyDown,
            style,
            'data-version': dataVersion = 'v1',
            ...rest
        },
        ref,
    ) => {
        const disabled = useDisabled() || disabledProp;
        const isMobile = useIsMobile();
        const isHydrating = useHydrating();
        const weekStart = weekStartOf(useLocale().locale);
        const small = size === 'small';
        const isSingle = selectionMode === 'single';
        const maxLength = maxDuration ? lengthOf(maxDuration) : Infinity;
        // Compact without the trigger leaves a preset box with the full look.
        const isCompactBox = compact && !hideDateButton;
        const [isOpen, setOpen] = useState(defaultOpen);
        const sheet = useDialogContainer(isOpen);

        const allPresets = listPresets(presets);
        const defaultPreset =
            presetIndex === undefined
                ? allPresets.find(({ key }) => key === presetKey)
                : allPresets[presetIndex];
        const [activeKey, setActiveKey] = useState(defaultPreset?.key ?? null);
        const preset = allPresets.find(({ key }) => key === activeKey);
        const presetRange = preset
            ? { start: preset.start, end: preset.end ?? endOf(now(), 'day') }
            : null;
        const range = value ?? presetRange;

        // The active preset follows `value`. A preset without an end matches on its
        // start alone; on other days than its own the range counts as a custom one,
        // and stays that until something is picked here.
        useEffect(() => {
            if (!value || !presets || activeKey === CUSTOM_KEY) return;
            const match = matchPreset(presets, value);
            const isCustom =
                match === activeKey &&
                presetRange &&
                !(
                    isSameDay(value.start, presetRange.start) &&
                    isSameDay(value.end, presetRange.end)
                );
            setActiveKey(isCustom ? CUSTOM_KEY : match);
        });

        const commit = (next: RangeValue<Date> | null) => {
            const match = next && matchPreset(presets, next);
            setActiveKey(match);
            const cut = next && !match ? limitRange(next, maxLength, range?.start) : next;
            onChange?.(cut ?? undefined, match ?? undefined);
        };
        const calendar = useRangeCalendar({
            value: range,
            onChange: (next) => {
                commit(next);
                setOpen(false);
            },
            minValue,
            maxValue,
            isSingle,
            maxLength,
        });
        const box = usePresetBox({
            presets,
            defaultPreset,
            calendar,
            disabled,
            minValue,
            maxValue,
        });

        // Compact: the presets take the room once one is picked or while typing.
        const presetsAreWide = activeKey !== null || box.isFocused;
        const isMinimized = compact && presetsAreWide;
        const fillsRow = compact && width === '100%';

        const { setOpen: setPresetsOpen } = box;
        useEffect(() => {
            if (isMobile) return;
            const close = () => {
                setOpen(false);
                setPresetsOpen(false);
            };
            window.addEventListener('scroll', close);
            return () => window.removeEventListener('scroll', close);
        }, [isMobile, setPresetsOpen]);

        const handleBracketKeys = (event: KeyboardEvent<HTMLDivElement>) => {
            const target = event.target as HTMLElement;
            if ((event.key !== '[' && event.key !== ']') || !range || disabled) return;
            // Events from the popover arrive here too, through React's tree.
            if (!event.currentTarget.contains(target) || target.tagName === 'INPUT') return;
            event.preventDefault();
            const direction = event.key === '[' ? -1 : 1;
            const next = shiftRange(range, direction, weekStart, minValue, maxValue);
            if (!next) return;
            calendar.setAnchorDate(null);
            commit(next);
            calendar.focusCell(next.start);
        };

        const prompt = isSingle ? 'Select Date' : 'Select Date Range';
        let label = prompt;
        // How a range reads hangs on the visitor's time zone, language and today's date.
        if (range && !isHydrating) {
            label = isSingle
                ? new Intl.DateTimeFormat(undefined, {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                      timeZone: pinnedTimezone,
                  }).format(range.start)
                : formatRangeLabel(range, pinnedTimezone);
        }

        // On a phone the trigger carries none of the popover's attributes.
        const trigger = (
            <Button
                className={cn(
                    styles.trigger,
                    range && styles.triggerFilled,
                    isMinimized && styles.triggerMinimized,
                    fillsRow && !isMobile && styles.shrinkable,
                    buttonClassName,
                )}
                data-testid={isMobile ? undefined : 'calendar/trigger/button'}
                disabled={disabled}
                onClick={(event) => {
                    if (isMobile) setOpen(true);
                    onClick?.(event);
                }}
                prefix={<CalendarIcon className={styles.triggerIcon} color="gray-700" />}
                size={size}
                /* Inline, because the Button rewrites this variable while hovered. */
                style={
                    {
                        '--themed-border': presets ? 'transparent' : 'var(--ds-gray-alpha-400)',
                    } as CSSProperties
                }
                suffix={buttonSuffix}
                title={isMobile && !isMinimized ? undefined : label}
                typeName={buttonTypeName}
                variant="secondary"
            >
                {isMinimized ? null : label}
            </Button>
        );

        const panel = (
            <div
                className={cn(
                    styles.panel,
                    horizontalLayout && !isMobile && styles.panelHorizontal,
                )}
            >
                {isSingle ? null : (
                    <div className={styles.inputs}>
                        <CalendarInputs
                            endValue={range?.end ?? endOf(now(), 'day')}
                            horizontal={horizontalLayout && !isMobile}
                            maxValue={maxValue}
                            minValue={minValue}
                            onChange={(next) => {
                                commit(next);
                                setOpen(false);
                            }}
                            pinnedTimezone={pinnedTimezone}
                            showTimeInput={showTimeInput}
                            startValue={
                                range?.start ?? calendar.anchorDate ?? startOf(now(), 'day')
                            }
                        />
                    </div>
                )}
                <CalendarGrid compact={compact} state={calendar} weekStart={weekStart} />
            </div>
        );

        const popoverWidth = horizontalLayout ? 520 : 280;
        const wrapperStyle = isMinimized ? undefined : { width: 'var(--width)' };
        const dates = isMobile ? (
            <Skeleton show={skeleton} style={wrapperStyle}>
                {trigger}
                <CalendarDrawer
                    onClose={() => setOpen(false)}
                    open={isOpen}
                    title={prompt}
                    variant="dates"
                >
                    {panel}
                </CalendarDrawer>
            </Skeleton>
        ) : (
            <Popover.Root onOpenChange={setOpen} open={isOpen}>
                <Skeleton
                    className={cn(fillsRow && !isMinimized && styles.fill)}
                    show={skeleton}
                    style={fillsRow ? undefined : wrapperStyle}
                >
                    <div className={cn(styles.triggerGroup, fillsRow && styles.shrinkable)}>
                        <Popover.Trigger asChild>
                            {trigger}
                        </Popover.Trigger>
                        {allowClear && range && !compact ? (
                            <button
                                aria-label="Clear input value"
                                className={styles.clearButton}
                                data-clear-button="true"
                                disabled={disabled}
                                onClick={(event) => {
                                    // This button goes away. An open preset list keeps the focus in its box.
                                    if (!box.isOpen) {
                                        (event.currentTarget.previousElementSibling as HTMLElement | null)?.focus();
                                    }
                                    calendar.setValue(null);
                                    calendar.focusCell(new Date());
                                    box.clear();
                                }}
                                type="button"
                            >
                                <Cross className={styles.icon} color="currentColor" />
                            </button>
                        ) : null}
                    </div>
                </Skeleton>
                {/* On Geist it lies outside a modal Sheet, too, where the keyboard cannot get to it. */}
                <Popover.Portal container={sheet}>
                    <Popover.Content
                        align={popoverAlignment}
                        aria-label={prompt}
                        className={styles.popover}
                        collisionPadding={16}
                        /* The day that holds the grid's focus takes it by itself. */
                        onOpenAutoFocus={(event) => {
                            if (!autoFocus) event.preventDefault();
                        }}
                        sideOffset={8}
                        style={{
                            width:
                                horizontalLayout && !showTimeInput
                                    ? 'fit-content'
                                    : `min(${popoverWidth}px, var(--radix-popover-content-available-width, calc(100vw - 32px)))`,
                        }}
                    >
                        <Popover.Close
                            aria-label="Close"
                            className={cn('oxobz-sr-only', styles.close)}
                        />
                        <div className={styles.popoverBody}>{panel}</div>
                    </Popover.Content>
                </Popover.Portal>
            </Popover.Root>
        );

        return (
            <div
                {...rest}
                ref={ref}
                className={cn(
                    styles.calendar,
                    small && styles.small,
                    isCompactBox ? styles.compact : styles.fluid,
                    compact && hideDateButton && styles.standalone,
                    presets && !hideDateButton && styles.joined,
                    presets && !compact && (stacked ? styles.stacked : styles.beside),
                    width === '100%' && styles.fullWidth,
                    className,
                )}
                data-oxobz-calendar=""
                data-version={dataVersion}
                onKeyDown={(event) => {
                    onKeyDown?.(event);
                    handleBracketKeys(event);
                }}
                style={
                    {
                        '--calendar-width': typeof width === 'number' ? `${width}px` : width,
                        ...style,
                    } as CSSProperties
                }
            >
                {isCompactBox ? dates : null}
                {presets ? (
                    <PresetCombobox
                        box={box}
                        compact={isCompactBox}
                        disabled={disabled}
                        fillsRow={isCompactBox && width === '100%'}
                        isMobile={isMobile}
                        minValue={minValue}
                        minimized={isCompactBox && !presetsAreWide}
                        onLockedClick={onLockedClick}
                        presets={presets}
                        small={small}
                        stacked={stacked && !isCompactBox}
                    />
                ) : null}
                {compact || hideDateButton ? null : dates}
            </div>
        );
    },
);

Calendar.displayName = 'Calendar';

export { Calendar };
