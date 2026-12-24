import { forwardRef } from 'react';
import { Separator as BaseSeparator } from '@base-ui/react/separator';
import { cn } from '../../utils/cn';
import styles from './Separator.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

/** Axis the divider line is drawn along. */
export type SeparatorOrientation = 'horizontal' | 'vertical';

export interface SeparatorProps extends Omit<BaseSeparator.Props, 'className'> {
    className?: string;
    /** Axis of the divider line (default: 'horizontal'). */
    orientation?: SeparatorOrientation;
    /**
     * For a divider that meets a 1px frame painted over the content: reserves
     * 1px at each end and switches to solid gray-400 (default: false).
     */
    inset?: boolean;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * A visual divider that separates content into distinct sections, with
 * support for horizontal and vertical orientations.
 *
 * Built on Base UI's Separator, like production: that is where the role,
 * `aria-orientation` (also when horizontal), `data-orientation` and the
 * `render` prop come from.
 */
const Separator = forwardRef<HTMLDivElement, SeparatorProps>(
    ({ orientation = 'horizontal', inset = false, className, ...rest }, ref) => (
        <BaseSeparator
            data-slot="separator"
            data-testid="geistcn/separator"
            orientation={orientation}
            className={cn(styles.root, inset && styles.inset, className)}
            {...rest}
            ref={ref}
        />
    ),
);

Separator.displayName = 'Separator';

export { Separator };
