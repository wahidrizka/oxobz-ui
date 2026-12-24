import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../utils/cn';
import { Button } from '../Button';
import styles from './LoadMoreButton.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface LoadMoreButtonProps
    extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'prefix'> {
    /** An empty box of 32px high, with the same top margin, in place of the button. */
    placeholder?: boolean;

    /**
     * Show the loading spinner and disable the button (forwarded to the
     * underlying Button, which swaps its prefix slot for a Spinner).
     */
    loading?: boolean;

    /**
     * Remove the 16px top margin the button carries by default so it sits
     * flush against the paginated list above it.
     */
    noGap?: boolean;

    /** Render with square corners instead of the default 6px radius. */
    noBorderRadius?: boolean;

    /** Button label. Default "Load More". */
    children?: ReactNode;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * A full-width button used to append more items to a paginated list, with
 * loading and styling variants.
 *
 * Composed from Button (`variant="secondary"`, full width, 16px top gap by
 * default) — loading state, spinner, and disabled behavior all come from
 * Button itself; LoadMoreButton only adds the full-width/gap/radius layout.
 *
 * Rendered DOM (live geistcn structure, measured 10 Sep 2026): a plain
 * secondary Button (medium) with only Button's own `data-geist-button` marker
 * — NO load-more-specific marker — plus `mt-4 w-full` layout:
 * ```html
 * <button data-oxobz-button="" data-version="v1"
 *         class="… secondary … loadMoreButton">
 *   <span class="content">Load More</span>
 * </button>
 * ```
 */
const LoadMoreButton = forwardRef<HTMLButtonElement, LoadMoreButtonProps>(
    (
        {
            placeholder = false,
            loading = false,
            noGap = false,
            noBorderRadius = false,
            className,
            children,
            ...rest
        },
        ref,
    ) => {
        if (placeholder) return <div className={cn(styles.placeholder, noGap && styles.noGap)} />;

        return (
            <Button
                {...rest}
                ref={ref}
                variant="secondary"
                loading={loading}
                className={cn(
                    styles.loadMoreButton,
                    noGap && styles.noGap,
                    noBorderRadius && styles.noBorderRadius,
                    className,
                )}
            >
                {children || 'Load More'}
            </Button>
        );
    },
);

LoadMoreButton.displayName = 'LoadMoreButton';

export { LoadMoreButton };
