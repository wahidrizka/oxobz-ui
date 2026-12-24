import { forwardRef, type HTMLAttributes } from 'react';
import { cn } from '../../utils/cn';
import styles from './LoadingDots.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

/**
 * Dot diameter preset (matches the geistcn LoadingDots `size` prop).
 * The docs examples pass `size="sm" | "md" | "lg"` = 2 / 3 / 4px.
 */
export type LoadingDotsSize = 'sm' | 'md' | 'lg';

export interface LoadingDotsProps extends HTMLAttributes<HTMLSpanElement> {
    /** Dot diameter preset: `sm` = 2px, `md` = 3px, `lg` = 4px (the default). */
    size?: LoadingDotsSize;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * Indicate an action running in the background. Three dots blink one after
 * the other (opacity 0.2 -> 1 -> 0.2, 1.4s loop); an optional label (via
 * `children`) is rendered before the dots.
 *
 * Rendered DOM:
 * ```html
 * <span class="inline-flex items-center" aria-label="Loading"
 *       data-testid="geistcn/loading-dots">
 *   <div class="mr-2">{children}</div>            <!-- only with children -->
 *   <span class="... animate-blink size-[3px]"></span> x3
 * </span>
 * ```
 * No `data-oxobz-*` / `data-version` marker and no `aria-live`.
 */
const LoadingDots = forwardRef<HTMLSpanElement, LoadingDotsProps>(
    ({ children, className, size = 'lg', ...rest }, ref) => {
        return (
            <span
                aria-label="Loading"
                data-testid="geistcn/loading-dots"
                {...rest}
                ref={ref}
                className={cn(styles.root, className)}
            >
                {children ? <div className={styles.label}>{children}</div> : null}
                <span className={cn(styles.dot, styles[size])} />
                <span className={cn(styles.dot, styles[size])} />
                <span className={cn(styles.dot, styles[size])} />
            </span>
        );
    },
);

LoadingDots.displayName = 'LoadingDots';

export { LoadingDots };
