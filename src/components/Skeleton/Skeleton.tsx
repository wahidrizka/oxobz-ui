import {
    forwardRef,
    type CSSProperties,
    type ElementType,
    type HTMLAttributes,
    type ReactNode,
} from 'react';
import { cn } from '../../utils/cn';
import styles from './Skeleton.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface SkeletonProps extends HTMLAttributes<HTMLSpanElement> {
    /** Element or component rendered as the root. Default `'span'`. */
    as?: ElementType;

    /** Width of the placeholder. Numbers are treated as pixels. Default 24. */
    width?: number | string;

    /** Height of the placeholder (min-height). Numbers are pixels. Default 24. */
    height?: number | string;

    /**
     * Total height to reserve. What it has more than `height` becomes a margin
     * below the placeholder.
     */
    boxHeight?: number | string;

    /** Splits the margin of `boxHeight` between above and below. */
    vcenter?: boolean;

    /** Takes the size of the children, also when a width or height is given. */
    autoSize?: boolean;

    /** `false` puts it in a line of text (inline-block). Default `true`. */
    block?: boolean;

    /** Fully rounded shape (border-radius: 50%). */
    rounded?: boolean;

    /** Square corners (border-radius: 0). Wins over `rounded`. */
    squared?: boolean;

    /** Pill shape (border-radius: 9999px). Wins over the other two. */
    pill?: boolean;

    /**
     * Whether the skeleton is shown (loading). Default `true`. `false` reveals
     * the children it takes its size from, and hides any other skeleton.
     */
    show?: boolean;

    /** Animate the shimmer. Default `true`; `false` renders a static block. */
    animated?: boolean;

    /** Extend the shimmer 1px past the edges to cover a button's border. */
    button?: boolean;

    /** Children measured/covered by the skeleton while loading. */
    children?: ReactNode;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * Display a placeholder whilst another component is loading.
 *
 * Source: turbopack module 371183.
 *
 * Three rendering modes, as in production:
 * - **plain**: no children, a shimmering block sized by `width`/`height`.
 * - **wrapper**: children and no size, or `autoSize`. Measures the children,
 *   hides them, and shows the shimmer over their footprint (`show` toggles
 *   the reveal).
 * - **loaded**: children and a size. Keeps the reserved `min-height`, drops
 *   the width to fit the children, and reveals them.
 *
 * ```html
 * <span class="skeleton show" data-oxobz-skeleton="" data-version="v1"
 *       style="width: 160px; min-height: 24px;"></span>
 * ```
 */
const Skeleton = forwardRef<HTMLSpanElement, SkeletonProps>(
    (
        {
            as: Root = 'span',
            width,
            height,
            boxHeight,
            vcenter,
            autoSize = false,
            block = true,
            rounded,
            squared,
            pill,
            show = true,
            animated = true,
            button,
            className,
            style,
            children,
            ...rest
        },
        ref,
    ) => {
        const isWrapper = autoSize || !!(children && !(width || height));
        const minHeight = height || 24;
        const spare = Number(boxHeight || minHeight) - Number(minHeight);
        const margin = (vcenter ? spare / 2 : spare) || undefined;
        const box: CSSProperties = {
            width: width || 24,
            minHeight,
            marginBottom: margin,
            marginTop: vcenter ? margin : undefined,
            ...style,
        };

        return (
            <Root
                {...rest}
                className={cn(
                    styles.skeleton,
                    show && styles.show,
                    isWrapper && styles.wrapper,
                    !isWrapper && !!children && styles.loaded,
                    !block && styles.inline,
                    !animated && styles.noAnimation,
                    pill ? styles.pill : squared ? styles.squared : rounded && styles.rounded,
                    button && styles.button,
                    className,
                )}
                data-oxobz-skeleton=""
                /* Production puts this test id on every Skeleton. */
                data-testid="legacy/skeleton"
                data-version="v1"
                ref={ref}
                style={isWrapper ? style : box}
            >
                {children}
            </Root>
        );
    },
);

Skeleton.displayName = 'Skeleton';

export { Skeleton };
