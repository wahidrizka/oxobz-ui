import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../utils/cn';
import styles from './EmptyState.module.css';

export interface EmptyStateProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
    title?: ReactNode;

    /** Text under the title. */
    description?: ReactNode;

    /** Above the title, usually an `<EmptyStateIcon />`. */
    icon?: ReactNode;

    /** `false` leaves out the line around it. @default true */
    border?: boolean;

    /** A quieter look, on the second background and with a smaller title. */
    secondary?: boolean;

    titleClassName?: string;

    descriptionClassName?: string;

    /** What to do next: a Button, a Link. */
    children?: ReactNode;
}

/**
 * Takes the place of content that is not there yet.
 *
 * ```tsx
 * <EmptyState
 *   title="Title"
 *   description="A message conveying the state of the product."
 *   icon={<EmptyStateIcon icon={<ChartBarPeak size={32} />} />}
 * >
 *   <Button variant="secondary">Primary Action</Button>
 * </EmptyState>
 * ```
 */
export const EmptyState = forwardRef<HTMLDivElement, EmptyStateProps>(
    (
        {
            title,
            description,
            icon,
            border = true,
            secondary,
            className,
            titleClassName,
            descriptionClassName,
            children,
            ...rest
        },
        ref,
    ) => (
        <div
            ref={ref}
            className={cn(styles.root, !border && styles.borderless, secondary && styles.secondary, className)}
            {...rest}
        >
            {icon ? <div>{icon}</div> : null}
            <div className={styles.content}>
                {title ? (
                    <div
                        className={cn(
                            secondary ? 'text-heading-14' : 'text-heading-16',
                            styles.title,
                            titleClassName,
                        )}
                    >
                        {title}
                    </div>
                ) : null}
                {description ? (
                    <div className={cn('text-copy-14', styles.description, descriptionClassName)}>{description}</div>
                ) : null}
            </div>
            {children}
        </div>
    ),
);
EmptyState.displayName = 'EmptyState';

export interface EmptyStateIconProps extends HTMLAttributes<HTMLDivElement> {
    icon?: ReactNode;

    /** Width and height of the frame. It fits the icon when left out. */
    size?: number | string;
}

/** The icon of an EmptyState in a frame. Hidden from screen readers. */
export const EmptyStateIcon = forwardRef<HTMLDivElement, EmptyStateIconProps>(
    ({ className, icon, size, style, ...rest }, ref) => (
        <div
            ref={ref}
            aria-hidden
            className={cn(styles.icon, className)}
            style={{ height: size, width: size, ...style }}
            {...rest}
        >
            {icon}
        </div>
    ),
);
EmptyStateIcon.displayName = 'EmptyStateIcon';
