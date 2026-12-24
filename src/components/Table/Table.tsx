import {
    Children,
    forwardRef,
    Fragment,
    isValidElement,
    type ColHTMLAttributes,
    type HTMLAttributes,
    type ReactNode,
    type TableHTMLAttributes,
    type TdHTMLAttributes,
    type ThHTMLAttributes,
} from 'react';
import { cn } from '../../utils/cn';
import { Link, type LinkProps } from '../Link';
import styles from './Table.module.css';

/* ------------------------------------------------------------------ */
/*  TableRoot                                                          */
/* ------------------------------------------------------------------ */

export type TableRootProps = HTMLAttributes<HTMLDivElement>;

/** The outermost element: lets a table that is wider than the page scroll sideways. */
const TableRoot = forwardRef<HTMLDivElement, TableRootProps>(({ className, ...rest }, ref) => (
    <div data-slot="table-root" {...rest} className={cn(styles.root, className)} ref={ref} />
));
TableRoot.displayName = 'TableRoot';

/* ------------------------------------------------------------------ */
/*  Table                                                              */
/* ------------------------------------------------------------------ */

export type TableProps = TableHTMLAttributes<HTMLTableElement>;

/**
 * The `<table>` itself. Holds an optional {@link TableColgroup}, a
 * {@link TableHeader}, a `TableBody` and an optional {@link TableFooter}.
 */
const Table = forwardRef<HTMLTableElement, TableProps>(({ className, ...rest }, ref) => (
    <table data-slot="table" {...rest} className={cn(styles.table, className)} ref={ref} />
));
Table.displayName = 'Table';

/* ------------------------------------------------------------------ */
/*  TableColgroup / TableCol                                           */
/* ------------------------------------------------------------------ */

export type TableColgroupProps = HTMLAttributes<HTMLTableColElement>;

/** Holds one {@link TableCol} per column, to give the columns a width. */
const TableColgroup = forwardRef<HTMLTableColElement, TableColgroupProps>((props, ref) => (
    <colgroup data-slot="table-colgroup" {...props} ref={ref} />
));
TableColgroup.displayName = 'TableColgroup';

export type TableColProps = ColHTMLAttributes<HTMLTableColElement>;

/** One column. Its width comes from your `className` or `style`. */
const TableCol = forwardRef<HTMLTableColElement, TableColProps>((props, ref) => (
    <col data-slot="table-col" {...props} ref={ref} />
));
TableCol.displayName = 'TableCol';

/* ------------------------------------------------------------------ */
/*  TableHeader                                                        */
/* ------------------------------------------------------------------ */

export type TableHeaderProps = HTMLAttributes<HTMLTableSectionElement>;

/** The `<thead>`, with a line under its row. */
const TableHeader = forwardRef<HTMLTableSectionElement, TableHeaderProps>(({ className, ...rest }, ref) => (
    <thead data-slot="table-header" {...rest} className={cn(styles.header, className)} ref={ref} />
));
TableHeader.displayName = 'TableHeader';

/* ------------------------------------------------------------------ */
/*  TableRow                                                           */
/* ------------------------------------------------------------------ */

export type TableRowProps = HTMLAttributes<HTMLTableRowElement>;

/** A `<tr>`. Its colors fade when they change. */
const TableRow = forwardRef<HTMLTableRowElement, TableRowProps>(({ className, ...rest }, ref) => (
    <tr data-slot="table-row" {...rest} className={cn(styles.row, className)} ref={ref} />
));
TableRow.displayName = 'TableRow';

/* ------------------------------------------------------------------ */
/*  TableHead                                                          */
/* ------------------------------------------------------------------ */

export type TableHeadProps = ThHTMLAttributes<HTMLTableCellElement>;

/** The title of a column. The last one is aligned to the right. */
const TableHead = forwardRef<HTMLTableCellElement, TableHeadProps>(({ className, ...rest }, ref) => (
    <th data-slot="table-head" {...rest} className={cn(styles.head, className)} ref={ref} />
));
TableHead.displayName = 'TableHead';

/* ------------------------------------------------------------------ */
/*  TableCell / TableCellLink                                          */
/* ------------------------------------------------------------------ */

export type TableCellLinkProps = LinkProps;

/** A {@link Link} that fills its {@link TableCell}, so that all of the cell can be clicked. */
const TableCellLink = forwardRef<HTMLElement, TableCellLinkProps>(({ className, ...rest }, ref) => (
    <Link
        data-cell-link
        data-slot="table-cell-link"
        {...rest}
        className={cn(styles.cellLink, className)}
        ref={ref}
    />
));
TableCellLink.displayName = 'TableCellLink';

export interface TableCellProps extends TdHTMLAttributes<HTMLTableCellElement> {
    /**
     * Whether the cell leaves its padding to a {@link TableCellLink}. Found out on
     * its own when the link is a direct child; say it when it is inside something else.
     */
    hasCellLink?: boolean;
}

function holdsCellLink(children: ReactNode): boolean {
    return Children.toArray(children).some(
        (child) =>
            isValidElement<{ children?: ReactNode }>(child) &&
            (child.type === TableCellLink ||
                (child.type === Fragment && holdsCellLink(child.props.children))),
    );
}

/** A `<td>`. The last one of a row is aligned to the right. */
const TableCell = forwardRef<HTMLTableCellElement, TableCellProps>(
    ({ className, children, hasCellLink = holdsCellLink(children), ...rest }, ref) => (
        <td
            data-has-cell-link={hasCellLink ? '' : undefined}
            data-slot="table-cell"
            {...rest}
            className={cn(styles.cell, className)}
            ref={ref}
        >
            {children}
        </td>
    ),
);
TableCell.displayName = 'TableCell';

/* ------------------------------------------------------------------ */
/*  TableFooter                                                        */
/* ------------------------------------------------------------------ */

export type TableFooterProps = HTMLAttributes<HTMLTableSectionElement>;

/** The `<tfoot>`, for example with a total. */
const TableFooter = forwardRef<HTMLTableSectionElement, TableFooterProps>(({ className, ...rest }, ref) => (
    <tfoot data-slot="table-footer" {...rest} className={cn(styles.footer, className)} ref={ref} />
));
TableFooter.displayName = 'TableFooter';

/* ------------------------------------------------------------------ */
/*  Exports                                                            */
/* ------------------------------------------------------------------ */

export {
    TableRoot,
    Table,
    TableColgroup,
    TableCol,
    TableHeader,
    TableRow,
    TableHead,
    TableCell,
    TableCellLink,
    TableFooter,
};
