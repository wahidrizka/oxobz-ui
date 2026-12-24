import {
    cloneElement,
    forwardRef,
    isValidElement,
    type HTMLAttributes,
    type ReactNode,
} from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cn } from '../../utils/cn';
import styles from './Badge.module.css';

export type BadgeVariant =
    | 'gray' | 'blue' | 'red' | 'amber' | 'green' | 'teal' | 'purple' | 'pink'
    | 'inverted' | 'turbo' | 'trial' | 'pill';
export type BadgeSize = 'sm' | 'md' | 'lg';
export type BadgeContrast = 'high' | 'low';

/** The variants `contrast="low"` can tone down; the others have a single look. */
const COLORS: ReadonlySet<BadgeVariant> = new Set([
    'gray', 'blue', 'red', 'amber', 'green', 'teal', 'purple', 'pink',
]);

export interface BadgeVariantsOptions {
    variant?: BadgeVariant;
    size?: BadgeSize;
    /** `low` tones a color variant down for dense surfaces (the "-subtle" style) */
    contrast?: BadgeContrast;
    /** Keeps short numbers at least as wide as a medium badge is tall */
    numerical?: boolean;
}

/** The badge look as a class name, for elements that are not a `<Badge>`, such as a link. */
export function badgeVariants({
    variant = 'gray',
    size = 'md',
    contrast,
    numerical,
}: BadgeVariantsOptions = {}): string {
    const subtle = contrast === 'low' && COLORS.has(variant);
    return cn(
        styles.badge,
        styles.capitalize,
        subtle && styles.subtle,
        // e.g. blue -> blue-subtle; `subtle` itself paints the ::before overlay
        styles[subtle ? `${variant}-subtle` : variant],
        styles[size],
        numerical && styles.numerical,
    );
}

export interface BadgeProps extends HTMLAttributes<HTMLDivElement>, BadgeVariantsOptions {
    /** Put the badge look on the single child element instead of a `<div>`; `icon` is ignored */
    asChild?: boolean;
    /**
     * Leading icon. A custom wrapper around a round glyph has to carry
     * `data-glyph="circular"` itself and forward the props it is given.
     */
    icon?: ReactNode;
}

export const Badge = forwardRef<HTMLDivElement, BadgeProps>(
    (
        { asChild, variant, size, contrast, numerical, icon, className, children, ...props },
        ref,
    ) => {
        const Tag = (asChild ? Slot : 'div') as 'div';

        // The badge's styles target data-slot="icon", which replaces the icon's own slot name.
        const iconElement = isValidElement<{ 'data-slot'?: string; className?: string }>(icon)
            ? cloneElement(icon, {
                  'data-slot': 'icon',
                  className: cn(styles.icon, icon.props.className),
              })
            : null;

        const hasLabel = children != null;

        return (
            <Tag
                ref={ref}
                className={cn(
                    badgeVariants({ variant, size, contrast, numerical }),
                    !hasLabel && styles.iconOnly,
                    className,
                )}
                // No component marker: production badges carry none.
                {...props}
            >
                {asChild ? (
                    children
                ) : (
                    <>
                        {/* Icon and label are siblings; the gap between them is the badge's own. */}
                        {iconElement}
                        {hasLabel && (
                            <span className={styles.contentContainer} data-slot="badge-label">
                                {children}
                            </span>
                        )}
                    </>
                )}
            </Tag>
        );
    },
);

Badge.displayName = 'Badge';
