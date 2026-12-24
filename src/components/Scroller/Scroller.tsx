'use client';

import {
    forwardRef,
    useEffect,
    useRef,
    useState,
    type CSSProperties,
    type HTMLAttributes,
    type ReactNode,
} from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { Button } from '../Button';
import styles from './Scroller.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

/** The axes that scroll. */
export type ScrollerOverflow = 'x' | 'y' | 'both';

export interface ScrollerProps extends HTMLAttributes<HTMLDivElement> {
    /** The axes that scroll. Default `'both'`. */
    overflow?: ScrollerOverflow;
    /** Height of the scroller. A number is in pixels. Default `'100%'`. */
    height?: CSSProperties['height'];
    /** Width of the scroller. A number is in pixels. Default `'100%'`. */
    width?: CSSProperties['width'];
    /**
     * Adds two buttons that go to the previous and the next *direct* child.
     * Not with `overflow="both"`.
     */
    withButtons?: boolean;
    /**
     * Name of the scrolling area for screen readers. Also puts it in the tab
     * order, so that the arrow keys scroll it.
     */
    scrollRegionLabel?: string;
    /** Lays the children out in two columns between 470 and 670px. */
    mobileGrid?: boolean;
    /** Class for the element that scrolls. */
    scrollerClassName?: string;
    /** Class for the element that fades the edges out. */
    overlayClassName?: string;
    /** Class for the element around the children. */
    childrenContainerClassName?: string;
    /** Class for the row of buttons. */
    buttonContainerClassName?: string;
    /** Receives the element that scrolls. */
    setContainerRef?: (element: HTMLDivElement) => void;
    children?: ReactNode;
}

interface Edges {
    top: boolean;
    right: boolean;
    bottom: boolean;
    left: boolean;
}

/** An edge fades out when more than this is hidden behind it (px). */
const SLACK = 5;

/** The edges are looked at again at most this often while scrolling (ms). */
const INTERVAL = 100;

/** Clicks on a button that are too early to count, while the last one still scrolls (ms). */
const SCROLL_TIME = 400;

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * Display an overflowing list of items: edges with more behind them fade out,
 * and two buttons can go from item to item.
 *
 * Port of production's Scroller (turbopack module 57215, read 24 Dec 2026).
 *
 * ```html
 * [<div class="buttons">…</div>]                   above, with overflow="y"
 * <div class="overlayContainer" data-oxobz-scroller="" data-version="v1">
 *   <div class="overlay [top right bottom left]" data-oxobz-scroller-overlay="">
 *     <div class="scroller" data-oxobz-scroller-container="" data-overflow="x|y|both">
 *       <div>{children}</div>
 *     </div>
 *   </div>
 * </div>
 * [<div class="buttons">…</div>]                   below, with overflow="x"
 * ```
 */
export const Scroller = forwardRef<HTMLDivElement, ScrollerProps>(
    (
        {
            overflow = 'both',
            height = '100%',
            width = '100%',
            withButtons,
            scrollRegionLabel,
            mobileGrid,
            scrollerClassName,
            overlayClassName,
            childrenContainerClassName,
            buttonContainerClassName,
            setContainerRef,
            onScroll,
            className,
            style,
            children,
            ...props
        },
        ref,
    ) => {
        const isHorizontal = overflow !== 'y';
        const isVertical = overflow !== 'x';

        const containerRef = useRef<HTMLDivElement>(null);
        const [edges, setEdges] = useState<Edges>({ top: false, right: false, bottom: false, left: false });
        /* How many children start before the visible part, which is the number of the first one in it. */
        const [index, setIndex] = useState(0);
        const isScrolling = useRef(false);

        useEffect(() => {
            if (containerRef.current) setContainerRef?.(containerRef.current);
        }, [setContainerRef]);

        useEffect(() => {
            const container = containerRef.current;
            const content = container?.firstElementChild;
            if (!container || !content) return;

            let lastLook = 0;
            let timer: ReturnType<typeof setTimeout> | undefined;
            const look = () => {
                clearTimeout(timer);
                timer = undefined;
                lastLook = Date.now();

                const { scrollTop, scrollLeft } = container;
                const next: Edges = {
                    top: isVertical && scrollTop > SLACK,
                    right: isHorizontal && scrollLeft + container.clientWidth + SLACK < container.scrollWidth,
                    bottom: isVertical && scrollTop + container.clientHeight + SLACK < container.scrollHeight,
                    left: isHorizontal && scrollLeft > SLACK,
                };
                setEdges((last) =>
                    last.top === next.top &&
                    last.right === next.right &&
                    last.bottom === next.bottom &&
                    last.left === next.left
                        ? last
                        : next,
                );
                const items = Array.from(content.children as HTMLCollectionOf<HTMLElement>);
                const first = items.findIndex(
                    (item) => !(isHorizontal ? item.offsetLeft < scrollLeft : item.offsetTop < scrollTop),
                );
                setIndex(first === -1 ? items.length : first);
            };

            const update = () => {
                const wait = lastLook + INTERVAL - Date.now();
                if (wait <= 0) look();
                else timer ??= setTimeout(look, wait);
            };

            update();
            container.addEventListener('scroll', update, { passive: true });
            const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
            /* Production only watches the content, and keeps a fade that is no longer
               true when the scroller itself changes its size. */
            observer?.observe(container);
            observer?.observe(content);
            return () => {
                clearTimeout(timer);
                container.removeEventListener('scroll', update);
                observer?.disconnect();
            };
        }, [isHorizontal, isVertical]);

        const goTo = (next: number) => {
            const container = containerRef.current;
            const items = container?.firstElementChild?.children as HTMLCollectionOf<HTMLElement> | undefined;
            const item = items?.item(next);
            if (isScrolling.current || !container || !item) return;
            setIndex(next);
            isScrolling.current = true;
            container.scrollTo({
                behavior: 'smooth',
                ...(isHorizontal ? { left: item.offsetLeft } : { top: item.offsetTop }),
            });
            setTimeout(() => {
                isScrolling.current = false;
            }, SCROLL_TIME);
        };

        const buttons =
            withButtons && isHorizontal !== isVertical ? (
                <div className={cn(styles.buttons, buttonContainerClassName)}>
                    {/* Without a typeName they send the form around them, as in production. */}
                    <Button
                        aria-label={`scroll ${isHorizontal ? 'left' : 'top'}`}
                        onClick={() => goTo(index - 1)}
                        shape="circle"
                        size="small"
                        svgOnly
                        typeName="button"
                        variant="secondary"
                    >
                        {isHorizontal ? <ChevronLeft /> : <ChevronUp />}
                    </Button>
                    <Button
                        aria-label={`scroll ${isHorizontal ? 'right' : 'bottom'}`}
                        onClick={() => goTo(index + 1)}
                        shape="circle"
                        size="small"
                        svgOnly
                        typeName="button"
                        variant="secondary"
                    >
                        {isHorizontal ? <ChevronRight /> : <ChevronDown />}
                    </Button>
                </div>
            ) : null;

        return (
            <>
                {isVertical ? buttons : null}
                <div
                    {...props}
                    ref={ref}
                    className={cn(styles.overlayContainer, isHorizontal && styles.isHorizontal, className)}
                    data-oxobz-scroller=""
                    data-version="v1"
                    style={{ width, height, ...style }}
                >
                    <div
                        className={cn(
                            styles.overlay,
                            edges.top && styles.top,
                            edges.right && styles.right,
                            edges.bottom && styles.bottom,
                            edges.left && styles.left,
                            overlayClassName,
                        )}
                        data-oxobz-scroller-overlay=""
                    >
                        <div
                            ref={containerRef}
                            aria-label={scrollRegionLabel}
                            className={cn(styles.scroller, scrollerClassName)}
                            data-oxobz-scroller-container=""
                            data-oxobz-scroller-overflowing={Object.values(edges).some(Boolean) ? '' : undefined}
                            data-overflow={overflow}
                            // It does not bubble: the root would never hear of it.
                            onScroll={onScroll}
                            role={scrollRegionLabel ? 'region' : undefined}
                            tabIndex={scrollRegionLabel ? 0 : undefined}
                        >
                            <div className={cn(childrenContainerClassName, mobileGrid && styles.mobileGrid)}>
                                {children}
                            </div>
                        </div>
                    </div>
                </div>
                {isHorizontal ? buttons : null}
            </>
        );
    },
);

Scroller.displayName = 'Scroller';
