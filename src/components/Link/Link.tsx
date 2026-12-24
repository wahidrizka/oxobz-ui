import { forwardRef, type AnchorHTMLAttributes, type ElementType, type Ref } from 'react';
import { ExternalSmall } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { PressLink } from './PressLink';
import styles from './Link.module.css';

/** How the link looks. `underline` only adds the line. */
export type LinkVariant = 'primary' | 'highlight' | 'secondary' | 'blend' | 'marketing-inline' | 'underline';

export interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLElement>, 'type'> {
    /**
     * Where the link leads. An address outside the site opens in a new tab.
     * Without `href` and without `onClick` the link is disabled.
     */
    href?: string;
    /** Look. Without one the link takes the color of the text around it. */
    variant?: LinkVariant;
    /** Another name for `variant`, which wins. */
    type?: LinkVariant;
    /** Underlines the link. */
    underline?: boolean;
    /** Opens in a new tab and puts an arrow after the text. */
    external?: boolean;
    /** `false` leaves out the arrow of `external`. */
    icon?: boolean;
    /** Opens in a new tab. */
    tab?: boolean;
    /** The page is on the same domain but not part of this app: the browser loads it, not `as`. */
    isDifferentZone?: boolean;
    /** Element or component for links within the app, for example a router's link. @default 'a' */
    as?: ElementType;
}

/** A link in a text or on its own. Without `href` it is a `<span role="link">`. */
export const Link = forwardRef<HTMLElement, LinkProps>(
    (
        {
            as: InnerLink = 'a',
            type,
            variant = type,
            external,
            icon,
            tab,
            href,
            isDifferentZone,
            underline,
            className,
            children,
            ...props
        },
        ref,
    ) => {
        const look = variant && variant !== 'underline' && styles[variant];

        if (!href && !props.onClick) {
            return (
                <span ref={ref} {...props} aria-disabled className={cn(look, className)} role="link" tabIndex={-1}>
                    {children}
                </span>
            );
        }

        const hasArrow = Boolean(href) && external && icon !== false;
        const linkClassName = cn(
            styles.link,
            hasArrow && styles.withArrow,
            (underline || variant === 'underline') && styles.underline,
            look,
            className,
        );

        if (!href) {
            return (
                <PressLink ref={ref} {...props} className={linkClassName}>
                    {children}
                </PressLink>
            );
        }

        // Production also takes a path with a wildcard for one that leaves the site.
        const opensTab = tab || external || !/^(#|\/[^*]*$)/.test(href);
        if (opensTab || isDifferentZone) {
            return (
                <a
                    ref={ref as Ref<HTMLAnchorElement>}
                    href={href}
                    rel={opensTab ? 'noopener' : undefined}
                    target={opensTab ? '_blank' : undefined}
                    {...props}
                    className={linkClassName}
                >
                    {children}
                    {hasArrow ? <ExternalSmall /> : null}
                </a>
            );
        }

        return (
            <InnerLink ref={ref} href={href} {...props} className={linkClassName}>
                {children}
            </InnerLink>
        );
    },
);

Link.displayName = 'Link';
