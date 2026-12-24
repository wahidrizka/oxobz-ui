import { forwardRef, type CSSProperties, type HTMLAttributes } from 'react';
import { cn } from '../../utils/cn';
import styles from './Spinner.module.css';

export type SpinnerSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl';

export interface SpinnerProps extends HTMLAttributes<HTMLDivElement> {
    /** 12, 16, 20, 24, 32, 40 or 56 pixels. Default `md` (16). */
    size?: SpinnerSize;
}

/** Bars, milliseconds per turn, and the height and width of a bar, as in the live bundle (module 150928). */
const SIZES: Record<SpinnerSize, [bars: number, duration: number, height: string, width: string]> = {
    sm: [8, 1000, '1.5px', '3px'],
    md: [10, 1000, '1.5px', '4px'],
    lg: [12, 1200, '2px', '5px'],
    xl: [12, 1200, '2.5px', '6px'],
    '2xl': [15, 1200, '2.5px', '8px'],
    '3xl': [15, 1200, '3px', '10px'],
    '4xl': [18, 1300, '3.5px', '14px'],
};

/**
 * Activity indicator: a ring of bars that fade out one after the other. It
 * takes its color from the text color, so a class or style recolors it.
 */
export const Spinner = forwardRef<HTMLDivElement, SpinnerProps>(
    ({ size = 'md', className, ...props }, ref) => {
        // A number, as 0.7.1 took it, would otherwise stop the whole page.
        const known = size in SIZES ? size : 'md';
        const [bars, duration, height, width] = SIZES[known];

        // The attributes, test id included, are production's; it carries no component marker.
        return (
            <div
                ref={ref}
                role="status"
                aria-label="Loading"
                className={cn(styles.spinner, styles[`size-${known}`], className)}
                data-glyph="circular"
                data-testid="geistcn/spinner"
                {...props}
            >
                {Array.from({ length: bars }, (_, i) => (
                    <div
                        key={i}
                        aria-hidden="true"
                        className={styles.line}
                        style={
                            {
                                height,
                                width,
                                // The first bar is one step into the turn, the last one starts it.
                                '--animation-delay': `${Math.round((duration / bars) * (i + 1) - duration)}ms`,
                                '--animation-duration': `${duration}ms`,
                                transform: `rotate(${(360 / bars) * i}deg) translate(146%)`,
                            } as CSSProperties
                        }
                    />
                ))}
                <span className="oxobz-sr-only">Loading...</span>
            </div>
        );
    },
);

Spinner.displayName = 'Spinner';
