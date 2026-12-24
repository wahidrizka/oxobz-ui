import { forwardRef, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { ChartActivity } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import styles from './Gauge.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export type GaugeSize = 'tiny' | 'small' | 'medium' | 'large';

/**
 * - `primary`: the first arc starts at the top and is as long as `value` says. For a single percentage.
 * - `equal`: both arcs give up half of the gap, so 50 reads as exactly half. For a ratio.
 */
export type GaugeArcPriority = 'primary' | 'equal';

/**
 * Two fixed colors, `{ primary, secondary }`, or a color per threshold, `{ '0': red, '50': amber }`:
 * the first arc then has the color of the highest threshold that `value` has reached.
 */
export interface GaugeColors {
    /** Color of the first arc, whatever the value is. */
    primary?: string;
    /** Color of the arc behind it. @default gray */
    secondary?: string;
    [threshold: string]: string | undefined;
}

export interface GaugeProps extends Omit<HTMLAttributes<HTMLDivElement>, 'placeholder'> {
    /** Percentage, from 0 to 100. */
    value: number;

    /** @default 'medium' */
    size?: GaugeSize;

    /** Writes the value in the middle. There is no room for it in a tiny gauge. */
    showValue?: boolean;

    /** Two fixed colors, or a color per threshold. By default red, amber from 33 and green from 66. */
    colors?: GaugeColors;

    /** @default 'primary' */
    arcPriority?: GaugeArcPriority;

    /** The value is not known yet: gray, with an icon in the middle. Say in words nearby what is loading. */
    indeterminate?: boolean;

    /** Draws a full ring in the color of `value`, whatever its length would be. */
    placeholder?: boolean;

    /** An icon for the middle. It takes the place of the value. */
    children?: ReactNode;
}

/* ------------------------------------------------------------------ */
/*  Geometry                                                           */
/* ------------------------------------------------------------------ */

interface SizeConfig {
    /** Width and height of the drawing on the page. It is drawn in a box of 100 by 100. */
    px: number;
    strokeWidth: number;
    /** Percent of the ring between the two arcs, their round ends included. */
    gap: number;
    icon: number;
    font?: CSSProperties;
}

const SIZES: Record<GaugeSize, SizeConfig> = {
    tiny: { px: 20, strokeWidth: 15, gap: 9, icon: 10 },
    small: { px: 32, strokeWidth: 10, gap: 6, icon: 16, font: { fontSize: 11, fontWeight: 500 } },
    medium: { px: 64, strokeWidth: 10, gap: 5, icon: 32, font: { fontSize: 18, fontWeight: 500 } },
    large: { px: 128, strokeWidth: 10, gap: 5, icon: 64, font: { fontSize: 32, fontWeight: 600 } },
};

const DEFAULT_COLORS: GaugeColors = {
    0: 'var(--ds-red-800)',
    33: 'var(--ds-amber-700)',
    66: 'var(--ds-green-700)',
};

function primaryColor(value: number, colors: GaugeColors): string {
    // The highest one, where production takes the last key: 12.5 comes after 50 in an object.
    const reached = Math.max(...Object.keys(colors).map(Number).filter((threshold) => value >= threshold));
    return ('primary' in colors ? colors.primary : colors[reached]) || 'var(--oxobz-foreground)';
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * A circular visual for conveying a percentage. Give it a name with `aria-label` or `aria-labelledby`.
 *
 * Follows production's own code (function `fJ` in module 57215, read 24 Dec 2026).
 */
const Gauge = forwardRef<HTMLDivElement, GaugeProps>(
    (
        {
            value,
            size = 'medium',
            showValue = false,
            colors = DEFAULT_COLORS,
            arcPriority = 'primary',
            indeterminate = false,
            placeholder = false,
            children,
            className,
            style,
            ...rest
        },
        ref,
    ) => {
        const { px, strokeWidth, icon, font } = SIZES[size];
        const radius = 50 - strokeWidth / 2;
        const circumference = 2 * Math.PI * radius;

        // One arc alone has nothing to keep its distance from.
        const gap = value === 0 || value >= 100 ? 0 : SIZES[size].gap;
        const offset = arcPriority === 'equal' ? 0.5 : 0;
        const primary = value - 2 * gap * offset;
        const secondary = 100 - value - 2 * gap * (1 - offset) - Math.max(1 - primary, 0);

        const arc = {
            cx: 50,
            cy: 50,
            r: radius,
            strokeWidth,
            strokeDashoffset: 0,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
        } as const;

        return (
            <div
                ref={ref}
                aria-valuemax={100}
                aria-valuemin={0}
                aria-valuenow={indeterminate ? undefined : value}
                className={cn(
                    styles.circle,
                    !placeholder && styles.animate,
                    indeterminate && styles.indeterminate,
                    className,
                )}
                data-oxobz-progress-circle=""
                data-version="v1"
                role="progressbar"
                style={
                    {
                        ...style,
                        '--circle-size': '100px',
                        '--circumference': circumference,
                        '--percent-to-px': `${circumference / 100}px`,
                        '--gap-percent': gap,
                        '--offset-factor': offset,
                    } as CSSProperties
                }
                {...rest}
            >
                <svg aria-hidden fill="none" height={px} strokeWidth="2" viewBox="0 0 100 100" width={px}>
                    <circle
                        {...arc}
                        className={styles.arcSecondary}
                        stroke={colors.secondary || 'var(--ds-gray-alpha-400)'}
                        style={
                            {
                                opacity: secondary < 0 || value === 100 ? 0 : 1,
                                '--stroke-percent': secondary,
                            } as CSSProperties
                        }
                    />
                    <circle
                        {...arc}
                        className={styles.arc}
                        data-oxobz-progress-circle-fg=""
                        stroke={primaryColor(value, colors)}
                        style={
                            {
                                opacity: value === 0 ? 0 : 1,
                                '--stroke-percent': Math.min(100 - gap, primary),
                            } as CSSProperties
                        }
                    />
                </svg>
                {/* Production draws its icon right across the value or the children. */}
                {!indeterminate && (children || showValue) ? (
                    <div aria-hidden className={styles.content}>
                        {children || (font && <p className={cn('text-copy-14', styles.value)} style={font}>{value}</p>)}
                    </div>
                ) : null}
                {indeterminate ? <ChartActivity className={styles.content} color="gray-900" size={icon} /> : null}
            </div>
        );
    },
);

Gauge.displayName = 'Gauge';

export { Gauge };
