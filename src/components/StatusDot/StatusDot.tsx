import { forwardRef, type ComponentType, type HTMLAttributes } from 'react';
import { CheckCircleFill, Clock, CrossCircleFill, MinusCircle, Slash } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import styles from './StatusDot.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

/**
 * Deployment lifecycle state (StatusDotStates in the Geist docs).
 * The dot is scoped to deployment status only — for other statuses use a
 * Badge instead of repurposing the dot (status-dot.md, "When to use").
 */
export type StatusDotState =
    | 'QUEUED'
    | 'BUILDING'
    | 'READY'
    | 'ERROR'
    | 'CANCELED'
    | 'DELETED';

export interface StatusDotProps extends HTMLAttributes<HTMLSpanElement> {
    /** Deployment lifecycle state driving color, title, and aria-label. Default `QUEUED`. */
    state?: StatusDotState;

    /**
     * Render the sentence-cased state name next to the dot. Use only when
     * the dot stands alone without surrounding text (default: false).
     */
    label?: boolean;

    /**
     * Noun phrase used to compose the `title` attribute. Default
     * `"This deployment"` → e.g. "This deployment is queued.". In lists,
     * pass the entity (e.g. `"vercel-site production"`).
     */
    titlePrefix?: string;
}

/* ------------------------------------------------------------------ */
/*  Per-state presentation                                             */
/* ------------------------------------------------------------------ */

// The building glyph has no public name in the icon set, so its path lives here.
function Building({ size, className }: { size: number; className: string }) {
    return (
        <svg
            viewBox="0 0 16 16"
            height={size}
            width={size}
            data-slot="oxobz-icon"
            style={{ color: 'currentColor' }}
            className={className}
        >
            <path
                fill="currentColor"
                d="M3.5 9.5c0 1.1.9 2 2 2H6v1h-.5a2 2 0 0 0-2 2v.5h-1v-.5a2 2 0 0 0-2-2H0v-1h.5a2 2 0 0 0 2-2V9h1zm3.75-5.25h1.5v-2h5v2H16V9.5c0 1.8-1.46 3.25-3.25 3.25H7.5v-1.5h5.25c.97 0 1.75-.78 1.75-1.75V5.75h-2.25v-2h-2v2h-4.5v-2h-2v2H1.5V9H0V4.25h2.25v-2h5z"
            />
        </svg>
    );
}

/**
 * Read from the live component (24 Dec 2026):
 *  - name    → aria-label and the optional visible label (sentence-cased)
 *  - message → appended to titlePrefix to form the title
 *  - Icon    → shown only in forced colors, where the fill color is lost
 *  - color   → dot color class; QUEUED / CANCELED / DELETED keep the default
 *              gray dot (var(--accents-2)).
 */
const STATE_CONFIG: Record<
    StatusDotState,
    {
        name: string;
        message: string;
        Icon: ComponentType<{ size: number; className: string }>;
        color?: 'ready' | 'error' | 'building';
    }
> = {
    QUEUED: { name: 'Queued', message: 'is queued.', Icon: Clock },
    BUILDING: { name: 'Building', message: 'is building.', Icon: Building, color: 'building' },
    READY: { name: 'Ready', message: 'is ready.', Icon: CheckCircleFill, color: 'ready' },
    ERROR: { name: 'Error', message: 'had an error.', Icon: CrossCircleFill, color: 'error' },
    CANCELED: { name: 'Canceled', message: 'was canceled.', Icon: Slash },
    DELETED: { name: 'Deleted', message: 'was deleted.', Icon: MinusCircle },
};

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * Display an indicator of deployment status.
 *
 * Rendered DOM measured live (geistcn):
 * ```html
 * <span aria-label="Queued" class="inline-flex items-center"
 *       title="This deployment is queued." data-testid="geistcn/status-dot">
 *   <span aria-hidden="true" class="inline-block size-2.5 rounded-full bg-[var(--accents-2)]">
 *     <svg width="10" height="10" class="hidden forced-colors:block">…</svg>
 *   </span>
 *   <span class="text-label-14 ml-2 leading-[16px]">Queued</span>  <!-- only with label -->
 * </span>
 * ```
 * No `data-oxobz-*` / `data-version` marker. The dot does not animate: no live
 * dot has an animation class in any state. data-testid kept verbatim.
 */
const StatusDot = forwardRef<HTMLSpanElement, StatusDotProps>(
    (
        {
            state = 'QUEUED',
            label = false,
            titlePrefix = 'This deployment',
            className,
            ...rest
        },
        ref,
    ) => {
        const { name, message, color, Icon } = STATE_CONFIG[state];

        return (
            <span
                {...rest}
                ref={ref}
                aria-label={name}
                title={`${titlePrefix} ${message}`}
                data-testid="geistcn/status-dot"
                className={cn(styles.wrapper, className)}
            >
                <span aria-hidden="true" className={cn(styles.status, color && styles[color])}>
                    <Icon size={10} className={styles.icon} />
                </span>
                {label && (
                    <span className={cn('text-label-14', styles.statusLabel)}>{name}</span>
                )}
            </span>
        );
    },
);

StatusDot.displayName = 'StatusDot';

export { StatusDot };
