import { forwardRef, type CSSProperties, type HTMLAttributes, type MouseEvent, type ReactNode } from 'react';
import { cn } from '../../utils/cn';
import styles from './ProjectBanner.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

/** `success` is blue: a measure that protects the project, not a job well done. */
export type ProjectBannerVariant = 'gray' | 'success' | 'warning' | 'error';

/** With an `href` it is a link, without one a button. */
export interface ProjectBannerCallToAction {
    label: ReactNode;
    href?: string;
    onClick?: (event: MouseEvent<HTMLAnchorElement | HTMLButtonElement>) => void;
}

export interface ProjectBannerProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
    /** How serious it is. @default 'gray' */
    variant?: ProjectBannerVariant;

    /** Drawn before the message. */
    icon?: ReactNode;

    /** The message, in one sentence. */
    label: ReactNode;

    /** What resolves the state. A banner cannot be dismissed, so it should always have one. */
    callToAction?: ProjectBannerCallToAction;
}

const FOCUS_COLOR: Record<ProjectBannerVariant, string> = {
    gray: 'var(--ds-blue-600)',
    success: 'var(--ds-blue-600)',
    warning: 'var(--ds-amber-700)',
    error: 'var(--ds-red-700)',
};

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * Used for temporary, project-wide notifications that require resolution.
 *
 * Follows production's own code (function `ii` in module 57215, read 24 Dec
 * 2026), including the boxes that stay when there is no icon or no action.
 */
const ProjectBanner = forwardRef<HTMLElement, ProjectBannerProps>(
    ({ variant = 'gray', icon, label, callToAction, className, ...rest }, ref) => {
        const action = {
            className: styles.action,
            onClick: callToAction?.onClick,
            style: { '--banner-focus-color': FOCUS_COLOR[variant] } as CSSProperties,
        };

        return (
            <aside ref={ref} className={cn(styles.banner, styles[variant], className)} {...rest}>
                <div className={styles.inner}>
                    <div className={styles.message}>
                        <div aria-hidden className={styles.icon}>
                            {icon}
                        </div>
                        <p>{label}</p>
                    </div>
                    {/* Given both, production draws a button and a link with the same label. */}
                    <div className={styles.actionBox}>
                        {callToAction?.href !== undefined ? (
                            <a {...action} href={callToAction.href}>
                                {callToAction.label}
                            </a>
                        ) : callToAction && 'onClick' in callToAction ? (
                            <button {...action} type="button">
                                {callToAction.label}
                            </button>
                        ) : null}
                    </div>
                </div>
            </aside>
        );
    },
);

ProjectBanner.displayName = 'ProjectBanner';

export { ProjectBanner };
