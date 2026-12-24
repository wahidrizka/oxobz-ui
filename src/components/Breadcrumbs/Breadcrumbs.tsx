'use client';

/**
 * Breadcrumb and BreadcrumbItem.
 *
 * Source: live vercel.com/geist/breadcrumbs, turbopack module 348790, read
 * 24 Dec 2026.
 */

import {
    createContext,
    forwardRef,
    useContext,
    useEffect,
    useState,
    type ElementType,
    type HTMLAttributes,
    type ReactNode,
    type Ref,
} from 'react';
import { useObjectRef } from 'react-aria';
import { ChevronRight } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { Tooltip } from '../Tooltip';
import styles from './Breadcrumbs.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

/**
 * Visual style of the trail:
 * - `text`: plain-text crumbs joined by a chevron separator (default).
 * - `menu`: a row of pill buttons, no separators.
 */
export type BreadcrumbType = 'text' | 'menu';

export interface BreadcrumbProps extends HTMLAttributes<HTMLElement> {
    /** Trail style: text separators or menu pills. @default 'text' */
    type?: BreadcrumbType;

    /** BreadcrumbItem children. */
    children?: ReactNode;
}

export interface BreadcrumbItemProps extends HTMLAttributes<HTMLElement> {
    /** Marks the current page. A text crumb also carries it as `aria-current`. */
    active?: boolean;

    /** Element or component of a menu pill, for example `a` or a router's link. @default 'button' */
    as?: ElementType;

    /** Mutes the crumb and ignores its clicks. */
    disabled?: boolean;

    /** Destination of such a link. */
    href?: string;

    children: ReactNode;
}

/* ------------------------------------------------------------------ */
/*  BreadcrumbItem                                                     */
/* ------------------------------------------------------------------ */

/* With a default: an item outside a Breadcrumb is a pill, not an error. */
const BreadcrumbContext = createContext<BreadcrumbType>('menu');

/**
 * ```html
 * <!-- text -->
 * <li aria-current="true">Dashboard <svg aria-hidden="true"/></li>
 *
 * <!-- menu; the span is the trigger of a Tooltip -->
 * <span tabindex="0"><div><button disabled>Dashboard</button></div></span>
 * ```
 */
const BreadcrumbItem = forwardRef<HTMLElement, BreadcrumbItemProps>(
    ({ active, as, disabled, className, children, onClick, ...rest }, ref) => {
        const type = useContext(BreadcrumbContext);
        const element = useObjectRef(ref);

        // The tooltip repeats the label, so it only opens on a pill that cuts its
        // label off. Measured once, on mount, as in production.
        const [cutOff, setCutOff] = useState(false);
        useEffect(() => {
            const pill = element.current;
            if (pill) setCutOff(pill.offsetWidth < pill.scrollWidth);
        }, []);

        if (type === 'text') {
            return (
                <li
                    {...rest}
                    ref={element as Ref<HTMLLIElement>}
                    aria-current={active}
                    className={cn(
                        styles.textItem,
                        active && styles.active,
                        disabled && styles.disabled,
                        className,
                    )}
                    // Production still calls it on a disabled crumb.
                    onClick={disabled ? undefined : onClick}
                >
                    {children} <ChevronRight aria-hidden="true" color="gray-900" size={16} />
                </li>
            );
        }

        // In production `as` never takes effect (`as || type === 'menu' ? 'button'
        // : 'li'` always picks the button), which leaves a link pill dead.
        const Pill = (!disabled && as) || 'button';
        return (
            <Tooltip className={styles.menuTrigger} desktopOnly forceHide={!cutOff} text={children}>
                {/* Keeps the pill inline: as a flex child it would lose the line box around it. */}
                <div>
                    <Pill
                        type={Pill === 'button' ? 'button' : undefined}
                        {...rest}
                        ref={element}
                        className={cn(
                            styles.menuItem,
                            active && styles.active,
                            disabled && styles.disabled,
                            className,
                        )}
                        disabled={disabled}
                        onClick={onClick}
                    >
                        {children}
                    </Pill>
                </div>
            </Tooltip>
        );
    },
);

BreadcrumbItem.displayName = 'BreadcrumbItem';

/* ------------------------------------------------------------------ */
/*  Breadcrumb                                                         */
/* ------------------------------------------------------------------ */

/**
 * Display the user's location within a site's hierarchy. The text trail is a
 * `<nav>` with an `<ol>`, the menu trail a plain `<div>` around its pills.
 */
const Breadcrumb = forwardRef<HTMLElement, BreadcrumbProps>(
    ({ type = 'text', className, children, ...rest }, ref) =>
        type === 'text' ? (
            <BreadcrumbContext.Provider value={type}>
                <nav aria-label="Breadcrumb" {...rest} ref={ref} className={className}>
                    <ol className={styles.ol}>{children}</ol>
                </nav>
            </BreadcrumbContext.Provider>
        ) : (
            <div
                {...rest}
                ref={ref as Ref<HTMLDivElement>}
                className={cn(styles.menuWrapper, className)}
            >
                {children}
            </div>
        ),
);

Breadcrumb.displayName = 'Breadcrumb';

export { Breadcrumb, BreadcrumbItem };
