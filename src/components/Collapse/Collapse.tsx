'use client';

import {
    createContext,
    forwardRef,
    useContext,
    useEffect,
    useId,
    useMemo,
    useRef,
    useState,
    version,
    type HTMLAttributes,
    type ReactNode,
} from 'react';
import { ChevronRight } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import styles from './Collapse.module.css';

/* ------------------------------------------------------------------ */
/*  CollapseGroup                                                      */
/* ------------------------------------------------------------------ */

interface CollapseGroupContextValue {
    multiple: boolean;
    /** Id of the panel that was opened last, `null` before the first click and after it was closed. */
    selected: string | null;
    onChange: (id: string) => void;
}

const CollapseGroupContext = createContext<CollapseGroupContextValue | null>(null);

export interface CollapseGroupProps extends HTMLAttributes<HTMLDivElement> {
    children: ReactNode;
    /** Lets several panels be open at once. Default: opening one closes the others. */
    multiple?: boolean;
}

/** Stacks several `Collapse`, with a single line between two of them. */
export const CollapseGroup = forwardRef<HTMLDivElement, CollapseGroupProps>(
    ({ children, className, multiple = false, ...props }, ref) => {
        const [selected, setSelected] = useState<string | null>(null);
        const context = useMemo<CollapseGroupContextValue>(
            () => ({
                multiple,
                selected,
                onChange: (id) => setSelected((current) => (current === id ? null : id)),
            }),
            [multiple, selected],
        );

        return (
            <div
                ref={ref}
                className={cn(styles.collapseGroup, className)}
                data-version="v1"
                {...props}
            >
                <CollapseGroupContext.Provider value={context}>{children}</CollapseGroupContext.Provider>
            </div>
        );
    },
);
CollapseGroup.displayName = 'CollapseGroup';

/* ------------------------------------------------------------------ */
/*  Collapse                                                           */
/* ------------------------------------------------------------------ */

/** React 18 does not know `inert`: it drops `true` and only writes text. React 19 wants the boolean. */
const INERT: Record<string, string | boolean> = {
    inert: Number.parseInt(version, 10) < 19 ? '' : true,
};

export interface CollapseProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onToggle' | 'title'> {
    /** Text of the button that opens and closes the panel. */
    title: ReactNode;
    /** Text below the title. */
    subtitle?: ReactNode;
    /** What the panel shows when it is open. */
    children?: ReactNode;
    /**
     * Opens the panel at the start. In a group without `multiple` it is then the
     * one to fall back to: open whenever no other panel is.
     */
    defaultExpanded?: boolean;
    /** Opens and closes the panel from outside. */
    expanded?: boolean;
    /** Called with the new state when a click opens or closes the panel. */
    onExpandedChange?: (expanded: boolean) => void;
    /** Called on every click, with whether the panel was open before it. */
    onToggle?: (wasExpanded: boolean) => void;
    /** Called when a click opens the panel. */
    onExpand?: () => void;
    /** Keeps the panel as it is. */
    disabled?: boolean;
    /** Size of the title: 24px, 16px or 14px. `default` is the former name of `medium`. */
    size?: 'medium' | 'small' | 'xs' | 'default';
    /** Puts padding, a shadow and round corners around it. */
    card?: boolean;
    /** Puts the arrow right behind the title instead of at the far end. */
    alignChevronLeft?: boolean;
    /** Shown at the far end of the title, which then has its arrow right behind it. */
    titleSuffix?: ReactNode;
    /** Takes the content out of the page while the panel is closed. */
    unmountContentWhenCollapsed?: boolean;
}

/**
 * A heading that reveals the content below it. Inside a `CollapseGroup` one
 * open panel closes the others.
 *
 * Port of production's Collapse (turbopack module 57215, read 24 Dec 2026).
 */
export const Collapse = forwardRef<HTMLDivElement, CollapseProps>(
    (
        {
            title,
            subtitle,
            children,
            defaultExpanded,
            expanded: controlled,
            onExpandedChange,
            onToggle,
            onExpand,
            disabled,
            size = 'medium',
            card,
            alignChevronLeft,
            titleSuffix,
            unmountContentWhenCollapsed,
            className,
            ...props
        },
        ref,
    ) => {
        const id = useId();
        const buttonId = `collapse-button-${id}`;
        const sectionId = `collapse-section-${id}`;

        const group = useContext(CollapseGroupContext);
        const [own, setOwn] = useState(defaultExpanded ?? false);
        /* A panel of a `multiple` group is on its own. In production the first click in such
           a group closes whatever was open by default, and the last open one stays open. */
        const accordion = controlled === undefined && !group?.multiple ? group : null;
        const isExpanded =
            controlled ?? (accordion && accordion.selected !== null ? accordion.selected === id : own);

        const contentRef = useRef<HTMLDivElement>(null);
        const [height, setHeight] = useState(0);
        useEffect(() => {
            const content = contentRef.current;
            if (!content || typeof ResizeObserver === 'undefined') return;
            const observer = new ResizeObserver(([{ borderBoxSize }]) => {
                setHeight(borderBoxSize?.[0]?.blockSize ?? content.getBoundingClientRect().height);
            });
            observer.observe(content, { box: 'border-box' });
            return () => observer.disconnect();
        }, []);

        const handleClick = () => {
            if (disabled) return;
            if (accordion) accordion.onChange(id);
            else if (controlled === undefined) setOwn(!isExpanded);
            /* Production forgets both outside a group. */
            onToggle?.(isExpanded);
            if (!isExpanded) onExpand?.();

            const next = !isExpanded || (accordion !== null && own);
            if (next !== isExpanded) onExpandedChange?.(next);
        };

        return (
            <div
                ref={ref}
                className={cn(
                    styles.collapse,
                    card && styles.card,
                    group && styles.context,
                    className,
                )}
                data-slot="collapse"
                data-version="v1"
                {...props}
            >
                <h3
                    className={cn(
                        styles.heading,
                        size === 'small' && styles.small,
                        size === 'xs' && styles.xs,
                    )}
                    data-slot="collapse-heading"
                >
                    <button
                        aria-controls={sectionId}
                        aria-disabled={disabled || (accordion && isExpanded ? defaultExpanded : undefined)}
                        aria-expanded={isExpanded}
                        className={cn('oxobz-reset', styles.button, disabled && styles.disabled)}
                        data-slot="collapse-trigger"
                        id={buttonId}
                        onClick={handleClick}
                        type="button"
                    >
                        <span
                            className={cn(
                                styles.titleRow,
                                (!!titleSuffix || alignChevronLeft) && styles.alignChevronLeft,
                            )}
                            data-slot="collapse-title-row"
                        >
                            <span data-slot="collapse-title">{title}</span>
                            <span
                                className={cn(styles.chevron, isExpanded && styles.open)}
                                data-slot="collapse-chevron"
                            >
                                <ChevronRight data-slot="collapse-chevron-icon" />
                            </span>
                        </span>
                        {titleSuffix ? <span>{titleSuffix}</span> : null}
                    </button>
                    {subtitle ? (
                        <span className={styles.subtitle} data-slot="collapse-subtitle">
                            {subtitle}
                        </span>
                    ) : null}
                </h3>
                <div
                    aria-labelledby={buttonId}
                    className={styles.content}
                    data-slot="collapse-content"
                    id={sectionId}
                    role="region"
                    style={{ height: isExpanded ? height : 0 }}
                    {...(isExpanded ? undefined : INERT)}
                >
                    <div ref={contentRef} data-slot="collapse-content-inner">
                        {!unmountContentWhenCollapsed || isExpanded ? children : null}
                    </div>
                </div>
            </div>
        );
    },
);
Collapse.displayName = 'Collapse';

/* ------------------------------------------------------------------ */
/*  Backward-compatible aliases                                        */
/* ------------------------------------------------------------------ */

/**
 * @deprecated Use `Collapse`. Kept as an alias while callers migrate from the
 * previous `CollapseItem` name to the official Geist `Collapse` name.
 */
export const CollapseItem = Collapse;
/**
 * @deprecated Use `CollapseProps`.
 */
export type CollapseItemProps = CollapseProps;
