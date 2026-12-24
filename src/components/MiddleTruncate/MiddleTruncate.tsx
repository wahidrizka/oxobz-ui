'use client';

import {
    forwardRef,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ClipboardEvent,
    type HTMLAttributes,
} from 'react';
import { useObjectRef } from 'react-aria';
import { cn } from '../../utils/cn';
import { useLayoutEffect } from '../../utils/use-layout-effect';
import styles from './MiddleTruncate.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface MiddleTruncateProps extends HTMLAttributes<HTMLSpanElement> {
    /** The full string to render, truncated in the middle when it overflows. */
    value: string;
}

/* ------------------------------------------------------------------ */
/*  Splitting                                                          */
/* ------------------------------------------------------------------ */

const ELLIPSIS = '…';

// Not in Firefox before 125, and not in the ES2020 types of this package.
const { Segmenter } = Intl as {
    Segmenter?: new (
        locale: undefined,
        options: { granularity: 'grapheme' },
    ) => { segment: (text: string) => Iterable<{ segment: string }> };
};
const segmenter = Segmenter && new Segmenter(undefined, { granularity: 'grapheme' });

/** What a reader takes for one character: an emoji of several code points stays whole. */
function toCharacters(text: string): string[] {
    return segmenter ? Array.from(segmenter.segment(text), ({ segment }) => segment) : Array.from(text);
}

/** The start and the end of the text when `kept` characters stay; the start gets the odd one. */
function split(characters: string[], kept: number): [string, string] {
    const end = Math.floor(kept / 2);
    return [characters.slice(0, kept - end).join(''), characters.slice(characters.length - end).join('')];
}

/* ------------------------------------------------------------------ */
/*  Measuring                                                          */
/* ------------------------------------------------------------------ */

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

let context: Context | null | undefined;

function getContext(): Context | null {
    if (context === undefined) {
        const canvas =
            typeof OffscreenCanvas === 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(1, 1);
        context = canvas.getContext('2d') as Context | null;
    }
    return context;
}

function transform(text: string, textTransform: string): string {
    switch (textTransform) {
        case 'uppercase':
            return text.toUpperCase();
        case 'lowercase':
            return text.toLowerCase();
        case 'capitalize':
            return text.replace(/(^|\s)(\S)/gu, (_match, space: string, letter: string) => space + letter.toUpperCase());
        default:
            return text;
    }
}

/** Measures text the way `element` shows it, without touching the page. */
function createMeasure(element: Element): ((text: string) => number) | null {
    const canvas = getContext();
    if (!canvas) return null;

    const style = getComputedStyle(element);
    const { fontStyle, fontVariant, fontWeight, fontSize, fontFamily } = style;
    // The shorthand is empty when a property has no place in it, such as font-variant-ligatures.
    canvas.font =
        style.font ||
        [fontStyle, fontVariant === 'small-caps' ? fontVariant : '', fontWeight, fontSize, fontFamily].join(' ');

    // Safari has no letterSpacing on a canvas.
    const letterSpacing = parseFloat(style.letterSpacing) || 0;
    const spacesLetters = 'letterSpacing' in canvas;
    if (spacesLetters) canvas.letterSpacing = `${letterSpacing}px`;

    return (text) => {
        const shown = transform(text.replace(/[\t\n\f\r ]+/g, ' ').replace(/^ | $/g, ''), style.textTransform);
        const { width } = canvas.measureText(shown);
        return spacesLetters ? width : width + letterSpacing * toCharacters(shown).length;
    };
}

/** How many characters fit in `element` next to the ellipsis, or `null` when all of them do. */
function countFitting(element: HTMLElement, value: string, characters: string[]): number | null {
    const measure = element.clientWidth > 0 ? createMeasure(element) : null;
    if (!measure) return null;

    // The width of the box is a whole number.
    const available = element.clientWidth + 0.5;
    if (measure(value) <= available) return null;

    let fitting = 0;
    let low = 1;
    let high = characters.length - 1;
    while (low <= high) {
        const middle = (low + high) >> 1;
        if (measure(split(characters, middle).join(ELLIPSIS)) <= available) {
            fitting = middle;
            low = middle + 1;
        } else {
            high = middle - 1;
        }
    }
    return fitting;
}

/* ------------------------------------------------------------------ */
/*  Copying                                                            */
/* ------------------------------------------------------------------ */

/**
 * The selected text with the hidden part back in its place, or `null` when the
 * selection does not run across the ellipsis or takes in more than this text.
 */
function getCopiedText(
    selection: Selection,
    element: Element,
    start: string,
    end: string,
    value: string,
): string | null {
    const shown = start + ELLIPSIS + end;
    const restore = (from: number, to: number) =>
        from >= 0 && from <= start.length && to > start.length
            ? value.slice(from, value.length - (shown.length - to))
            : null;

    // Counted in the page: the text of a selection has its capitals and spaces the way CSS shows them.
    const range = selection.getRangeAt(0);
    if (element.contains(range.startContainer) && element.contains(range.endContainer)) {
        const before = document.createRange();
        before.selectNodeContents(element);
        before.setEnd(range.startContainer, range.startOffset);
        const from = before.toString().length;
        return restore(from, from + range.toString().length);
    }

    // A triple click also ends its selection behind the element.
    const selected = selection.toString();
    const text = selected.trim();
    const from = shown.indexOf(text);
    const copied = restore(from, from + text.length);
    return copied === null ? null : selected.replace(text, () => copied);
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * Truncates a string in the middle, keeping its start and end, when it
 * overflows its container width. Screen readers get the whole string, a tooltip
 * shows it, and copying across the ellipsis copies what it stands for.
 *
 * ```html
 * <span class="wrapper" title="{value}">           <!-- title only when truncated -->
 *   <span class="oxobz-sr-only">{value}</span>     <!-- only when truncated -->
 *   <span aria-hidden="true" class="sizer">{value}</span>
 *   <span aria-hidden="true">
 *     <span>{start}</span><span>…</span><span>{end}</span>
 *   </span>
 * </span>
 * ```
 */
const MiddleTruncate = forwardRef<HTMLSpanElement, MiddleTruncateProps>(
    ({ value, className, onCopy, ...rest }, forwardedRef) => {
        const ref = useObjectRef(forwardedRef);
        const visibleRef = useRef<HTMLSpanElement>(null);
        const characters = useMemo(() => toCharacters(value), [value]);
        const [kept, setKept] = useState<number | null>(null);
        const isTruncated = kept !== null;
        const [start, end] = split(characters, kept ?? 0);

        const update = useCallback(() => {
            if (ref.current) setKept(countFitting(ref.current, value, characters));
        }, [ref, value, characters]);

        useLayoutEffect(update, [update]);

        useEffect(() => {
            if (!ref.current || typeof ResizeObserver === 'undefined') return;
            let frame = 0;
            const schedule = () => {
                cancelAnimationFrame(frame);
                frame = requestAnimationFrame(update);
            };
            const observer = new ResizeObserver(schedule);
            observer.observe(ref.current);
            // A canvas keeps the font that stood in while this one was loading.
            const handleFonts = () => {
                context = undefined;
                schedule();
            };
            document.fonts?.addEventListener('loadingdone', handleFonts);
            return () => {
                cancelAnimationFrame(frame);
                observer.disconnect();
                document.fonts?.removeEventListener('loadingdone', handleFonts);
            };
        }, [ref, update]);

        const handleCopy = (event: ClipboardEvent<HTMLSpanElement>) => {
            onCopy?.(event);
            const selection = window.getSelection();
            if (event.defaultPrevented || !isTruncated || !visibleRef.current || !selection?.rangeCount) return;
            const text = getCopiedText(selection, visibleRef.current, start, end, value);
            if (text === null) return;
            event.preventDefault();
            event.clipboardData.setData('text/plain', text);
        };

        return (
            <span
                title={isTruncated ? value : undefined}
                {...rest}
                className={cn(styles.wrapper, className)}
                onCopy={handleCopy}
                ref={ref}
            >
                {isTruncated ? <span className={cn('oxobz-sr-only', styles.unselectable)}>{value}</span> : null}
                <span aria-hidden className={cn(styles.sizer, styles.unselectable)}>
                    {value}
                </span>
                <span aria-hidden={isTruncated || undefined} className={styles.visible} ref={visibleRef}>
                    {isTruncated ? (
                        <>
                            <span>{start}</span>
                            <span>{ELLIPSIS}</span>
                            <span>{end}</span>
                        </>
                    ) : (
                        value
                    )}
                </span>
            </span>
        );
    },
);

MiddleTruncate.displayName = 'MiddleTruncate';

export { MiddleTruncate };
