'use client';

import { forwardRef, useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import { Slider as BaseSlider } from '@base-ui/react/slider';
import { cn } from '../../utils/cn';
import { useDisabled } from '../../utils/disabled-context';
import { Input } from '../Input';
import { Label } from '../Label';
import styles from './Slider.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

/** Also takes what Base UI's Slider.Root takes, such as `step`, `name` and `minStepsBetweenValues`. */
export interface SliderProps
    extends Omit<
        BaseSlider.Root.Props,
        'children' | 'className' | 'defaultValue' | 'onValueChange' | 'onValueCommitted' | 'orientation' | 'ref' | 'value'
    > {
    /** Class for the slider itself, without its label and its boxes. */
    className?: string;

    /** One number per thumb: `[50]`, or `[25, 75]` for a range. */
    value?: number | readonly number[];

    /** Value at the start of a slider that keeps it itself (default: `[min]`). */
    defaultValue?: number | readonly number[];

    /**
     * Called while a thumb moves and for what is typed in a box; the latter comes
     * as typed, also outside `min` and `max`, and without `details`.
     */
    onValueChange?: (value: number[], details?: BaseSlider.Root.ChangeEventDetails) => void;

    /** Called when a thumb is let go of, and after a key. */
    onValueCommitted?: (value: number[], details: BaseSlider.Root.CommitEventDetails) => void;

    /** Text label rendered above the slider */
    label?: string;

    /** Shows `label` as written instead of capitalizing every word. */
    bypassCasing?: boolean;

    /** Fills the space there is instead of being 216 pixels wide. */
    fullWidth?: boolean;

    /** Shows the first value in a box before the slider, to type another one. */
    showStartInput?: boolean;

    /** Shows the last value in a box after the slider, to type another one. */
    showEndInput?: boolean;

    /** Name of a thumb for screen readers; a range has two of them. */
    getAriaLabel?: BaseSlider.Thumb.Props['getAriaLabel'];

    /** What a screen reader says for a value, for example with a unit. */
    getAriaValueText?: BaseSlider.Thumb.Props['getAriaValueText'];
}

const toArray = (value: number | readonly number[]) => (typeof value === 'number' ? [value] : [...value]);

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * Input to select a value from a given range, built on Base UI's Slider like
 * production. A thumb is an `<input type="range">`, so it takes part in a form.
 */
const Slider = forwardRef<HTMLDivElement, SliderProps>(
    (
        {
            bypassCasing,
            className,
            defaultValue,
            disabled,
            fullWidth = false,
            getAriaLabel,
            getAriaValueText,
            label,
            max = 100,
            min = 0,
            onValueChange,
            onValueCommitted,
            showEndInput = false,
            showStartInput = false,
            value,
            ...rest
        },
        ref,
    ) => {
        const id = useId();
        const isDisabled = useDisabled(disabled);
        const hasInput = showStartInput || showEndInput;

        // On Geist the boxes of a slider without a `value` never change, nor does typing in them.
        const [ownValue, setOwnValue] = useState(defaultValue ?? [min]);
        const current = value ?? ownValue;
        const values = toArray(current);
        const change = (next: number[], details?: BaseSlider.Root.ChangeEventDetails) => {
            onValueChange?.(next, details);
            if (!details?.isCanceled) setOwnValue(next);
        };

        // "-" and "9." are on the way to a number, "1.0" to 1.05. Geist writes the number of the moment
        // into the box instead, so that 9.5 comes out as 95.
        const [draft, setDraft] = useState<{ edge: 'start' | 'end'; text: string }>();
        const box = (edge: 'start' | 'end') => {
            const index = edge === 'start' ? 0 : values.length - 1;
            return {
                onBlur: () => setDraft(undefined),
                onChange: ({ target: { validity, value: text } }: ChangeEvent<HTMLInputElement>) => {
                    const number = Number(text);
                    // The end box takes numbers only and is `badInput` on the way, with an empty text.
                    const isOnTheWay =
                        validity.badInput ||
                        (/^(-\d*\.?|\d*\.)\d*$/.test(text) && text !== String(number));
                    setDraft(isOnTheWay ? { edge, text } : undefined);
                    // On Geist a letter becomes NaN, which takes the thumb away.
                    if (validity.badInput || Number.isNaN(number)) return;
                    change(values.map((old, i) => (i === index ? number : old)));
                },
                value: draft?.edge === edge ? draft.text : String(values[index]),
            };
        };

        /*
         * Without a box production's label points nowhere. Ours points to the first
         * thumb, whose id Base UI makes up.
         */
        const thumb = useRef<HTMLInputElement>(null);
        const [thumbId, setThumbId] = useState<string>();
        useEffect(() => setThumbId(thumb.current?.id), [values.length]);

        // Like any other field, back to the first value with the form, unless the page prevents that.
        const isControlled = value !== undefined;
        useEffect(() => {
            const form = thumb.current?.form;
            if (!form || isControlled) return;
            const reset = (event: Event) => {
                setTimeout(() => {
                    if (!event.defaultPrevented) setOwnValue(defaultValue ?? [min]);
                });
            };
            form.addEventListener('reset', reset);
            return () => form.removeEventListener('reset', reset);
        }, [defaultValue, isControlled, min]);

        // The label is the name of one field; the others get its text. On Geist they have no name,
        // not even when the page gives an `aria-label`.
        const isRange = values.length > 1;
        const name = rest['aria-label'] ?? (hasInput || isRange ? label : undefined);

        return (
            <div className={styles.wrapper}>
                {label ? (
                    <Label bypassCasing={bypassCasing} htmlFor={hasInput ? id : thumbId} value={label} />
                ) : null}
                <div className={styles.row}>
                    {showStartInput ? (
                        <Input
                            aria-label={isRange ? 'Starting range value' : (name ?? 'Value')}
                            className={styles.input}
                            data-slot="slider-start-input"
                            disabled={isDisabled}
                            id={id}
                            size="small"
                            {...box('start')}
                        />
                    ) : null}
                    <BaseSlider.Root
                        data-slot="slider"
                        // Page Up, and Shift with an arrow. Base UI goes 10 up whatever the step is,
                        // which ends beside a step of 25 or 1000.
                        largeStep={(rest.step ?? 1) * 10}
                        {...rest}
                        aria-label={name}
                        className={cn(
                            styles.root,
                            hasInput && styles.besideInput,
                            fullWidth && styles.fullWidth,
                            className,
                        )}
                        disabled={isDisabled}
                        max={max}
                        min={min}
                        onValueChange={(next, details) => change(toArray(next), details)}
                        onValueCommitted={(next, details) => onValueCommitted?.(toArray(next), details)}
                        ref={ref}
                        value={current}
                    >
                        <BaseSlider.Control className={styles.control} data-slot="slider-control">
                            <BaseSlider.Track className={styles.track} data-slot="slider-track">
                                <BaseSlider.Indicator className={styles.indicator} data-slot="slider-indicator" />
                                {values.map((_, index) => (
                                    <BaseSlider.Thumb
                                        aria-label={name}
                                        className={styles.thumb}
                                        data-slot="slider-thumb"
                                        getAriaLabel={getAriaLabel}
                                        getAriaValueText={getAriaValueText}
                                        index={index}
                                        inputRef={index === 0 ? thumb : undefined}
                                        key={index}
                                    />
                                ))}
                            </BaseSlider.Track>
                        </BaseSlider.Control>
                    </BaseSlider.Root>
                    {showEndInput ? (
                        <Input
                            aria-label={isRange ? 'Ending range value' : (name ?? 'Value')}
                            className={styles.input}
                            data-slot="slider-end-input"
                            disabled={isDisabled}
                            id={showStartInput ? undefined : id}
                            size="small"
                            type="number"
                            {...box('end')}
                        />
                    ) : null}
                </div>
            </div>
        );
    },
);

Slider.displayName = 'Slider';

export { Slider };
