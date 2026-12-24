'use client';

/*
 * In a file of its own, because only this part needs the browser. In a client file with
 * it, a TableCellLink could not take a router's link in `as` from a Server Component, nor
 * would its cell know it.
 */

import { forwardRef, useMemo, useState, type HTMLAttributes, type ReactNode, type RefObject } from 'react';
import { useObjectRef } from 'react-aria';
import { cn } from '../../utils/cn';
import { useLayoutEffect } from '../../utils/use-layout-effect';
import styles from './Table.module.css';

export interface TableBodyProps extends HTMLAttributes<HTMLTableSectionElement> {
    /** Tints every other row. */
    striped?: boolean;

    /** Draws a line between the rows. */
    bordered?: boolean;

    /** Tints the row under the pointer. */
    interactive?: boolean;

    /**
     * Renders only the rows in and near the window, for a table of hundreds or
     * thousands. The rows have to be an array, each one line high.
     */
    virtualize?: boolean;

    /** With `virtualize`: pixels above and below the window that get rows as well. @default 150 */
    overscan?: number;

    /** `compact` makes the rows 30px high instead of 40px. @default 'default' */
    density?: 'default' | 'compact';

    /** Leaves out the space between the header and the first row. */
    removeSpacing?: boolean;
}

/** Pixels, for the rows that are not there. */
const ROW_HEIGHT = { default: 40, compact: 30 };

const between = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

/** First and last row to render. `count` is `null` in a table that renders all of them. */
function useRowsInView(
    bodyRef: RefObject<HTMLTableSectionElement | null>,
    count: number | null,
    rowHeight: number,
    overscan: number,
) {
    const [rows, setRows] = useState(() => ({
        first: 0,
        last: between(Math.ceil((2000 + overscan) / rowHeight), 0, (count ?? 0) - 1),
    }));

    useLayoutEffect(() => {
        const body = bodyRef.current;
        if (count === null || !body) return;

        const update = () => {
            const { top } = body.getBoundingClientRect();
            const first = between(Math.floor((-overscan - top) / rowHeight), 0, count - 1);
            const last = between(Math.ceil((window.innerHeight + overscan - top) / rowHeight), first, count - 1);
            setRows((old) => (old.first === first && old.last === last ? old : { first, last }));
        };
        update();

        let frame: number | null = null;
        const schedule = () => {
            frame ??= requestAnimationFrame(() => {
                frame = null;
                update();
            });
        };
        // Captured, because the scrolling of a box around the table does not bubble. Geist
        // hears only the window: in such a box its rows run out.
        window.addEventListener('scroll', schedule, true);
        window.addEventListener('resize', schedule);
        // Something above the table may have changed its height.
        const observer = new MutationObserver((records) => {
            if (records.some(({ target }) => !body.contains(target))) schedule();
        });
        observer.observe(document.body, { childList: true, subtree: true });

        return () => {
            if (frame !== null) cancelAnimationFrame(frame);
            window.removeEventListener('scroll', schedule, true);
            window.removeEventListener('resize', schedule);
            observer.disconnect();
        };
    }, [bodyRef, count, rowHeight, overscan]);

    return rows;
}

/** The `<tbody>` with the rows, and some space above them. */
export const TableBody = forwardRef<HTMLTableSectionElement, TableBodyProps>(
    (
        {
            striped,
            bordered,
            interactive,
            virtualize,
            overscan = 150,
            density = 'default',
            removeSpacing = false,
            className,
            children,
            ...rest
        },
        forwardedRef,
    ) => {
        const ref = useObjectRef(forwardedRef);
        const rowHeight = ROW_HEIGHT[density];
        const rows = useMemo(
            (): ReactNode[] | null => (virtualize && Array.isArray(children) ? children.filter(Boolean) : null),
            [children, virtualize],
        );
        const count = rows ? rows.length : 0;
        const { first, last } = useRowsInView(ref, virtualize ? count : null, rowHeight, overscan);

        return (
            <>
                {removeSpacing ? null : <tbody aria-hidden className={styles.spacer} />}
                <tbody
                    data-slot="table-body"
                    style={virtualize ? { height: rowHeight * count } : undefined}
                    {...rest}
                    className={cn(
                        striped && styles.striped,
                        styles.body,
                        interactive && styles.interactive,
                        bordered && styles.bordered,
                        density === 'compact' && styles.compact,
                        className,
                    )}
                    ref={ref}
                >
                    {rows ? (
                        <>
                            {/* Keeps odd rows odd, for the stripes. */}
                            {first % 2 ? <tr aria-hidden style={{ height: 0 }} /> : null}
                            <tr aria-hidden style={{ height: first * rowHeight }} />
                            {rows.slice(first, last + 1)}
                            <tr aria-hidden style={{ height: (count - last - 1) * rowHeight }} />
                        </>
                    ) : (
                        children
                    )}
                </tbody>
            </>
        );
    },
);
TableBody.displayName = 'TableBody';
