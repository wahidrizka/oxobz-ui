import { forwardRef, type CSSProperties, type ProgressHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../utils/cn';
import { Tooltip } from '../Tooltip';
import styles from './Progress.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export type ProgressType = 'default' | 'secondary' | 'success' | 'error' | 'warning';

/**
 * A color per threshold: the bar has the color of the highest one that `value`
 * has reached. They are on the scale of `value`, not percentages.
 */
export type ProgressColors = Record<number, string>;

/** A mark on the bar, for work that is done in stages. */
export interface ProgressStop {
    /** Place on the bar in percent, whatever `max` is. */
    value: number;
    /** Shown while the pointer is on the mark. */
    tooltip?: ReactNode;
    ariaLabel?: string;
}

/** Extra HTML attributes, `className`, `style` and `ref` go to the `<progress>` in the box. */
export interface ProgressProps
    extends Omit<ProgressHTMLAttributes<HTMLProgressElement>, 'value' | 'max' | 'color'> {
    /** @default 0 */
    value?: number;

    /** The value of a full bar. @default 100 */
    max?: number;

    type?: ProgressType;

    /** Color by `value`, instead of by `type`. */
    colors?: ProgressColors;

    /** A number is in pixels. @default '100%' */
    width?: number | string;

    /** In pixels. @default 10 */
    height?: number;

    stops?: ProgressStop[];
}

const TYPE_COLOR: Record<ProgressType, string> = {
    default: 'var(--ds-gray-1000)',
    secondary: 'var(--ds-gray-700)',
    success: 'var(--ds-blue-700)',
    error: 'var(--ds-red-700)',
    warning: 'var(--ds-amber-700)',
};

/** The target of the tooltip and the mark lie on top of each other. */
const SAME_CELL: CSSProperties = { gridArea: '1 / 1' };

function colorByValue(value: number, colors: ProgressColors): string {
    // The highest one, where production takes the last key: 12.5 comes after 50 in an object.
    const reached = Math.max(...Object.keys(colors).map(Number).filter((threshold) => value >= threshold));
    // Also when there is no threshold at all, where production draws no bar.
    return colors[reached] || 'var(--oxobz-foreground)';
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * Display progress relative to a limit or related to a task. Give it a name
 * with `aria-label` or `aria-labelledby`.
 *
 * Follows production's own code (function `ie` in module 57215, read 24 Dec
 * 2026): a native `<progress>` in a box that also holds the stops.
 */
const Progress = forwardRef<HTMLProgressElement, ProgressProps>(
    (
        { value = 0, max = 100, width = '100%', height = 10, type = 'default', colors, stops = [], className, style, ...rest },
        ref,
    ) => (
        <div className={styles.root} style={{ width, height }}>
            <progress
                ref={ref}
                className={cn(styles.progress, stops.length > 0 && styles.hasStops, className)}
                data-version="v1"
                max={max}
                value={value}
                {...rest}
                style={
                    {
                        width: '100%',
                        height,
                        '--fg': colors ? colorByValue(value, colors) : TYPE_COLOR[type],
                        ...style,
                    } as CSSProperties
                }
            />
            {stops.map((stop) => (
                <div
                    key={stop.value}
                    aria-label={stop.ariaLabel}
                    className={styles.stop}
                    // Geist gives it no role, and a name without one is not read out.
                    role={stop.ariaLabel && (stop.tooltip ? 'group' : 'img')}
                    // Not `left`: from right to left the bar fills from the other side.
                    style={{ insetInlineStart: `calc(${stop.value}% - ${(height + 4) / 2}px)` }}
                >
                    {stop.tooltip ? (
                        <Tooltip boxAlign="center" style={SAME_CELL} text={stop.tooltip}>
                            <span className={styles.stopTarget} style={{ width: height + 4, height }} />
                        </Tooltip>
                    ) : null}
                    <div className={styles.tick} style={SAME_CELL}>
                        <div className={styles.tickLine} />
                        <div className={styles.tickGap} />
                    </div>
                </div>
            ))}
        </div>
    ),
);

Progress.displayName = 'Progress';

export { Progress };
