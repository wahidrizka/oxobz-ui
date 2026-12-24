import { forwardRef, type AllHTMLAttributes, type ElementType, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../utils/cn';
import styles from './Entity.module.css';

/* ------------------------------------------------------------------ */
/*  Entity                                                             */
/* ------------------------------------------------------------------ */

/** What a row is made of: `'li'`, `'button'`, or another element or component. */
export type EntityAs = ElementType;

/** Takes the attributes of whatever the row is made of, such as `href` or `disabled`. */
export interface EntityProps extends Omit<AllHTMLAttributes<HTMLElement>, 'as'> {
    /** Element of the row. @default 'button' with an `onClick`, 'li' without one */
    as?: EntityAs;

    /** In front of `children` in the left column, for example an `Avatar` or a `Checkbox`. */
    left?: ReactNode;

    /** The right column, for example a `Button`, unless the row is a button itself. */
    right?: ReactNode;

    /** Below both columns. */
    footer?: ReactNode;

    /** Class of the left column. */
    leftClassName?: string;

    /** Class of the right column. */
    rightClassName?: string;

    /** The left column: one or more `EntityContent`, or anything else. */
    children?: ReactNode;
}

/**
 * A row that names something on the left and holds the controls for it on the
 * right. It stands alone or with others in an `EntityList`.
 *
 * ```html
 * <li class="entity">
 *   <section class="section">
 *     <div class="left">{left}{children}</div>
 *     <div class="right">{right}</div>
 *   </section>
 *   {footer}
 * </li>
 * ```
 */
const Entity = forwardRef<HTMLElement, EntityProps>(
    ({ as, left, right, footer, leftClassName, rightClassName, className, children, ...rest }, ref) => {
        const Row = as ?? (rest.onClick ? 'button' : 'li');
        const isButton = Row === 'button';

        return (
            <Row
                // Geist leaves the type out, and a row in a form then sends the form.
                type={isButton ? 'button' : undefined}
                {...rest}
                className={cn(styles.entity, isButton && styles.button, className)}
                ref={ref}
            >
                <section className={styles.section}>
                    {left || children ? (
                        <div className={cn(styles.left, leftClassName)}>
                            {left}
                            {children}
                        </div>
                    ) : null}
                    {right ? <div className={cn(styles.right, rightClassName)}>{right}</div> : null}
                </section>
                {footer || null}
            </Row>
        );
    },
);

Entity.displayName = 'Entity';

/* ------------------------------------------------------------------ */
/*  EntityContent                                                      */
/* ------------------------------------------------------------------ */

export interface EntityContentProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
    /** First line. A string is set in bold on one line, anything else goes in as it is. */
    title?: ReactNode;

    /** Second line. A string is set in gray on one line, anything else goes in as it is. */
    description?: ReactNode;

    /** After the two lines, for example an `Avatar`. */
    avatar?: ReactNode;

    /** Takes the width that is left in the row. @default false */
    fill?: boolean;
}

function toLine(content: ReactNode, className: string): ReactNode {
    return typeof content === 'string' ? <p className={cn('text-copy-14', className)}>{content}</p> : content;
}

/** The title and the description of an `Entity`. */
const EntityContent = forwardRef<HTMLDivElement, EntityContentProps>(
    ({ title, description, avatar, fill = false, className, ...rest }, ref) => {
        const first = toLine(title, styles.title);
        const second = toLine(description, styles.description);

        return (
            <div {...rest} className={cn(styles.content, fill && styles.contentFill, className)} ref={ref}>
                {first || second ? (
                    <div className={styles.inner}>
                        {title ? first : null}
                        {description ? second : null}
                    </div>
                ) : null}
                {avatar || null}
            </div>
        );
    },
);

EntityContent.displayName = 'EntityContent';

/* ------------------------------------------------------------------ */
/*  EntityList                                                         */
/* ------------------------------------------------------------------ */

export interface EntityListProps extends HTMLAttributes<HTMLUListElement> {
    /** Above the list. */
    header?: ReactNode;

    /** The rows: `Entity`s. */
    children?: ReactNode;
}

/** A card of `Entity` rows with a line between them. */
const EntityList = forwardRef<HTMLUListElement, EntityListProps>(({ header, className, ...rest }, ref) => {
    const list = <ul {...rest} className={cn(styles.list, header && styles.belowHeader, className)} ref={ref} />;

    return header ? (
        <div className={styles.stack}>
            {header}
            {list}
        </div>
    ) : (
        list
    );
});

EntityList.displayName = 'EntityList';

/* ------------------------------------------------------------------ */
/*  Compound export                                                    */
/* ------------------------------------------------------------------ */

/** `Entity.Content` and `Entity.List` are other names for `EntityContent` and `EntityList`. */
const EntityNamespace = Object.assign(Entity, {
    Content: EntityContent,
    List: EntityList,
});

export { EntityNamespace as Entity, EntityContent, EntityList };
