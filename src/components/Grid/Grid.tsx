import {
    forwardRef,
    Children,
    isValidElement,
    type CSSProperties,
    type ReactNode,
    type HTMLAttributes,
} from 'react';
import { cn } from '../../utils/cn';
import styles from './Grid.module.css';

/** One value, or one for each width of the window: `sm` from 0, `smd` from 601, `md` from 769 and `lg` from 961px on. */
type ResponsiveValue<T> = T | { sm?: T; smd?: T; md?: T; lg?: T };

export interface GridSystemProps extends HTMLAttributes<HTMLDivElement> {
    /** Content to render inside the grid system */
    children?: ReactNode;
    /** Enable debug mode (shows yellow guide overlay) */
    debug?: boolean;
    /** Render guides with a dashed border style */
    dashedGuides?: boolean;
    /** Width of guide lines in pixels */
    guideWidth?: number;
    /** Colour of the guide lines (any CSS colour). Sets `--guide-color`. */
    guideColor?: string;
    /** Colour of the crosshair markers (any CSS colour). Sets `--cross-color`. */
    crossColor?: string;
    /**
     * Makes the wrapper a size container, so the system takes its width from
     * the wrapper instead of the viewport. It does NOT switch the grids inside
     * to container queries; that is each Grid's own `useContainer`.
     */
    unstable_useContainer?: boolean;
    /**
     * Extra content for the `gridSystemLazyContent` div, after any children
     * past the second. Production has no such prop: it keeps the first two
     * children as direct children and moves the rest into that div. This prop
     * is kept so a page can put content there without counting children.
     */
    lazyChildren?: ReactNode;
    /** Maximum width of the grid system */
    maxWidth?: number;
    /** Minimum width of the grid system */
    minWidth?: number;
}

export interface GridProps extends HTMLAttributes<HTMLElement> {
    /** Content (Grid.Cell children) */
    children?: ReactNode;
    /** Number of columns (responsive: { sm, md, lg }) */
    columns?: ResponsiveValue<number>;
    /** Number of rows (responsive: { sm, md, lg }) */
    rows?: ResponsiveValue<number>;
    /** As high as its content, or with square cells. @default 'fit-content' */
    height?: 'fit-content' | 'preserve-aspect-ratio';
    /** Leaves out all guides, or only those below the rows or beside the columns. */
    hideGuides?: boolean | 'row' | 'column';
    /** Lay this grid out by the width of its container instead of the viewport. */
    useContainer?: boolean;
}

export interface GridCrossProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
    /** Line of the grid it stands on, counted from 1, or from the end below 0. */
    row: ResponsiveValue<number>;
    column: ResponsiveValue<number>;
}

export interface GridPageProps extends HTMLAttributes<HTMLDivElement> {
    /** Goes before the children and takes the place of the space above them on wide screens. */
    banner?: ReactNode;
    /** No space above and below. */
    removePaddingY?: boolean;
    /** Pulls the next element one pixel up, over the last line of the grid. */
    removeBottomMargin?: boolean;
}

export interface GridCellProps extends HTMLAttributes<HTMLDivElement> {
    /** Content */
    children?: ReactNode;
    /** Column placement (e.g. 'auto', '1', '1/3') */
    column?: ResponsiveValue<string | number>;
    /** Row placement (e.g. 'auto', '1', '1/3') */
    row?: ResponsiveValue<string | number>;
    /** Whether the cell occludes (clips) the guides it overlaps */
    solid?: boolean;
}

type Placement = string | number;

const isPerWidth = <T,>(value: ResponsiveValue<T>): value is { sm?: T; smd?: T; md?: T; lg?: T } =>
    typeof value === 'object' && value !== null;

/** `--name` for one value, `--sm-name` and so on for one per width: the stylesheet falls back to the next smaller one. */
function toVars<T extends Placement>(
    name: string,
    value: ResponsiveValue<T> | undefined,
    write: (value: T) => Placement = (given) => given,
): CSSProperties {
    const vars: Record<string, Placement> = {};
    if (value === undefined) return vars;
    if (!isPerWidth(value)) return { [`--${name}`]: write(value) } as CSSProperties;
    for (const width of ['sm', 'smd', 'md', 'lg'] as const) {
        const given = value[width];
        if (given !== undefined) vars[`--${width}-${name}`] = write(given);
    }
    return vars;
}

/** A number is a line and covers one track; below 0 it is the line where it ends. Text goes through as it is. */
function writePlacement(value: Placement): string {
    if (typeof value === 'number') return value < 0 ? `span 1 / ${value}` : `${value} / span 1`;
    return value.trim();
}

/** How many tracks a placement covers: "1/3" are 2. */
function countTracks(value: Placement): Placement {
    if (value === 'auto') return value;
    const [start, end] = String(value).split('/').map(Number);
    if (end === undefined) return 1;
    return Number.isNaN(end - start) ? 'auto' : end - start;
}

/* ---- Guides ---- */

const WIDTHS = ['xs', 'sm', 'smd', 'md', 'lg'] as const;
type Width = (typeof WIDTHS)[number];

/** What counts at a width, with the fallbacks of the stylesheet. */
function at<T>(value: ResponsiveValue<T> | undefined, width: Width): T | undefined {
    if (value === undefined || !isPerWidth(value)) return value;
    const { sm, smd, md, lg } = value;
    return { xs: sm, sm, smd: smd ?? md ?? sm, md: md ?? smd ?? sm, lg: lg ?? md ?? smd ?? sm }[width];
}

/** First and last track that a placement covers among `total`. `null` when only the browser knows. */
function getTracks(value: Placement | undefined, total: number): [number, number] | null {
    const lines = String(value)
        .split('/')
        .map((line) => Number.parseInt(line, 10))
        .map((line) => (line < 0 ? total + 2 + line : line));
    if (lines.some(Number.isNaN)) return null;
    const [start, end = start + 1] = lines;
    // See `writePlacement`. In production the guides run through such a cell.
    if (typeof value === 'number' && value < 0) return [start - 1, start - 1];
    return [start, end - 1];
}

interface Area {
    columns: [number, number];
    rows: [number, number];
}

interface GuidesProps {
    columns: number;
    rows: number;
    /** What the solid cells cover: no guide runs through there. */
    areas: Area[];
}

/** The lines of a grid, one element per cell with a line on its right and one below. */
function Guides({
    columns,
    rows,
    areas,
    hideGuides,
    className,
}: GuidesProps & Pick<GridProps, 'hideGuides' | 'className'>) {
    const covers = ([first, last]: [number, number], track: number) => track >= first && track <= last;
    return (
        <div aria-hidden="true" className={styles.guides} data-grid-guides="true">
            {Array.from({ length: columns * rows }, (_, index) => {
                const x = (index % columns) + 1;
                const y = Math.floor(index / columns) + 1;
                const hasNoneRight =
                    // The frame of the system draws the last ones.
                    x === columns ||
                    hideGuides === 'column' ||
                    areas.some((area) => covers(area.rows, y) && covers(area.columns, x) && covers(area.columns, x + 1));
                const hasNoneBelow =
                    y === rows ||
                    hideGuides === 'row' ||
                    areas.some((area) => covers(area.columns, x) && covers(area.rows, y) && covers(area.rows, y + 1));
                return (
                    <div
                        key={index}
                        aria-hidden="true"
                        className={cn(styles.guide, className)}
                        style={
                            {
                                '--x': x,
                                '--y': y,
                                borderRight: hasNoneRight ? 'none' : undefined,
                                borderBottom: hasNoneBelow ? 'none' : undefined,
                            } as CSSProperties
                        }
                    />
                );
            })}
        </div>
    );
}

// ---- Components ----

/**
 * Grid.System — Container for the grid system.
 */
export const GridSystem = forwardRef<HTMLDivElement, GridSystemProps>(
    (
        {
            children,
            className,
            debug = false,
            dashedGuides = false,
            guideWidth,
            guideColor,
            crossColor,
            unstable_useContainer = false,
            lazyChildren,
            maxWidth,
            minWidth,
            style,
            ...props
        },
        ref,
    ) => {
        const systemStyle: CSSProperties & Record<string, string | number> = { ...style };
        if (guideWidth !== undefined) systemStyle['--guide-width'] = `${guideWidth}px`;
        if (maxWidth !== undefined) systemStyle['--max-width'] = `${maxWidth}px`;
        if (minWidth !== undefined) systemStyle['--min-width'] = `${minWidth}px`;
        /* Same two inline variables production's Grid.System writes. */
        if (guideColor !== undefined) systemStyle['--guide-color'] = guideColor;
        if (crossColor !== undefined) systemStyle['--cross-color'] = crossColor;

        const systemClasses = cn(
            styles.gridSystem,
            className,
            debug && styles.systemDebug,
            dashedGuides && styles.systemDashed,
        );

        /*
         * Structure as in production's own Grid.System (read from the live
         * bundle, 10 Nov 2026): always a wrapper, the first two children
         * directly inside the system, everything after them inside the
         * lazy-content div, and no container class on the system itself.
         */
        const all = Children.toArray(children);
        return (
            <div
                className={
                    unstable_useContainer
                        ? styles.unstable_gridSystemWrapper
                        : styles.gridSystemContentWrapper
                }
            >
                <div ref={ref} className={systemClasses} style={systemStyle} {...props}>
                    {all.slice(0, 2)}
                    <div className={styles.gridSystemLazyContent}>
                        {all.slice(2)}
                        {lazyChildren}
                    </div>
                    {debug && <div className={styles.systemDebugOverlay} />}
                </div>
            </div>
        );
    },
);

GridSystem.displayName = 'Grid.System';

/**
 * Grid.Cell — A cell within the grid.
 */
export const GridCell = forwardRef<HTMLDivElement, GridCellProps>(
    ({ children, className, column = 'auto', row = 'auto', solid: _solid, style, ...props }, ref) => {
        const rows = isPerWidth(row) ? row : { sm: row };
        const columns = isPerWidth(column) ? column : { sm: column };

        return (
            <div
                ref={ref}
                className={cn(styles.block, className)}
                style={{
                    ...toVars('grid-row', rows, writePlacement),
                    ...toVars('grid-column', columns, writePlacement),
                    ...toVars('cell-rows', rows, countTracks),
                    ...toVars('cell-columns', columns, countTracks),
                    ...style,
                }}
                data-grid-cell=""
                {...props}
            >
                {children}
            </div>
        );
    },
);

GridCell.displayName = 'Grid.Cell';

/** A crosshair (+) where two lines of the grid meet. Goes among the cells of a `Grid`. */
export const GridCross = forwardRef<HTMLDivElement, GridCrossProps>(
    ({ row, column, className, style, ...props }, ref) => (
        <div
            ref={ref}
            className={cn(styles.cross, className)}
            data-grid-cross=""
            style={{ ...style, ...toVars('cross-row', row), ...toVars('cross-column', column) }}
            {...props}
        >
            <div
                className={styles.crossLine}
                style={{
                    width: 'var(--cross-half-size)',
                    height: 'var(--cross-size)',
                    borderRightWidth: 'var(--guide-width)',
                }}
            />
            <div
                className={styles.crossLine}
                style={{
                    width: 'var(--cross-size)',
                    height: 'var(--cross-half-size)',
                    borderBottomWidth: 'var(--guide-width)',
                }}
            />
        </div>
    ),
);

GridCross.displayName = 'Grid.Cross';

/** The page around one or more grid systems: its background, and the space above and below. */
export const GridPage = forwardRef<HTMLDivElement, GridPageProps>(
    ({ children, banner, removePaddingY, removeBottomMargin, className, style, ...props }, ref) => (
        <div
            ref={ref}
            className={cn(
                styles.page,
                !removePaddingY && styles.pagePadding,
                Boolean(banner) && styles.pageBanner,
                className,
            )}
            data-version="v1"
            style={{ ...style, marginBottom: removeBottomMargin ? '-1px' : style?.marginBottom }}
            {...props}
        >
            {banner}
            {children}
        </div>
    ),
);

GridPage.displayName = 'Grid.Page';

/** A grid with visible lines. Its children are `GridCell`s and `GridCross`es. */
const GridRoot = forwardRef<HTMLElement, GridProps>(
    ({ children, className, columns, rows, height = 'fit-content', hideGuides, useContainer, style, ...props }, ref) => {
        const solidCells = Children.toArray(children)
            .filter((child) => isValidElement<GridCellProps>(child))
            .map(({ props: cell }) => cell)
            .filter(({ solid }) => solid);
        const perWidth = WIDTHS.map((width): GuidesProps => {
            const columnCount = at(columns, width) ?? 0;
            const rowCount = at(rows, width) ?? 0;
            const areas = solidCells.flatMap((cell) => {
                const covered = getTracks(at(cell.column, width), columnCount);
                const coveredRows = getTracks(at(cell.row, width), rowCount);
                return covered && coveredRows ? [{ columns: covered, rows: coveredRows }] : [];
            });
            return { columns: columnCount, rows: rowCount, areas };
        });
        const isSameEverywhere = new Set(perWidth.map((guides) => JSON.stringify(guides))).size === 1;

        return (
            <section
                ref={ref}
                className={cn(styles.grid, useContainer && styles.useContainer, className)}
                style={
                    {
                        ...toVars('grid-columns', columns),
                        ...toVars('grid-rows', rows),
                        '--sm-height':
                            height === 'fit-content'
                                ? height
                                : 'calc(var(--width) / var(--grid-columns) * var(--grid-rows))',
                        ...style,
                    } as CSSProperties
                }
                data-grid=""
                {...props}
            >
                {children}
                {hideGuides !== true &&
                    (isSameEverywhere ? perWidth.slice(0, 1) : perWidth).map((guides, index) => (
                        <Guides
                            key={WIDTHS[index]}
                            {...guides}
                            className={isSameEverywhere ? undefined : styles[`${WIDTHS[index]}Guide`]}
                            hideGuides={hideGuides}
                        />
                    ))}
            </section>
        );
    },
);

GridRoot.displayName = 'Grid';

// ---- Compound component ----

type GridComponent = typeof GridRoot & {
    System: typeof GridSystem;
    Cell: typeof GridCell;
};

export const Grid = GridRoot as GridComponent;
Grid.System = GridSystem;
Grid.Cell = GridCell;
