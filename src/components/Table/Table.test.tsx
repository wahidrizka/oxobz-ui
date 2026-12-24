import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef, type ComponentProps, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    TableRoot,
    Table,
    TableColgroup,
    TableCol,
    TableHeader,
    TableRow,
    TableHead,
    TableBody,
    TableCell,
    TableCellLink,
    TableFooter,
} from '.';

const inTable = (children: ReactNode) => <table>{children}</table>;
const inRow = (children: ReactNode) => inTable(<tbody><tr>{children}</tr></tbody>);

/** Every part: how to render it with some props, and what it should be. */
const PARTS: [string, string, string, (props: object) => ReactNode][] = [
    ['TableRoot', 'DIV', 'root', (props) => <TableRoot {...props} />],
    ['Table', 'TABLE', 'table', (props) => <Table {...props} />],
    ['TableColgroup', 'COLGROUP', '', (props) => inTable(<TableColgroup {...props} />)],
    ['TableCol', 'COL', '', (props) => inTable(<colgroup><TableCol {...props} /></colgroup>)],
    ['TableHeader', 'THEAD', 'header', (props) => inTable(<TableHeader {...props} />)],
    ['TableRow', 'TR', 'row', (props) => inTable(<tbody><TableRow {...props} /></tbody>)],
    ['TableHead', 'TH', 'head', (props) => inRow(<TableHead {...props} />)],
    ['TableBody', 'TBODY', 'body', (props) => inTable(<TableBody {...props} />)],
    ['TableCell', 'TD', 'cell', (props) => inRow(<TableCell {...props} />)],
    ['TableFooter', 'TFOOT', 'footer', (props) => inTable(<TableFooter {...props} />)],
];

const toSlot = (name: string) => name.replace(/\B[A-Z]/g, (letter) => `-${letter}`).toLowerCase();

const bodyOf = (container: HTMLElement) => container.querySelector('[data-slot="table-body"]') as HTMLElement;

describe('Table', () => {
    // ── The parts ──

    it.each(PARTS)('%s renders a <%s> that says which part it is, and no more', (name, tag, className, part) => {
        const { container } = render(part({}));
        const element = container.querySelector(`[data-slot="${toSlot(name)}"]`);
        expect(element?.tagName).toBe(tag);
        expect(element?.getAttributeNames().sort()).toEqual(className ? ['class', 'data-slot'] : ['data-slot']);
        expect(element?.getAttribute('class') ?? '').toBe(className);
    });

    it.each(PARTS)('%s takes a className, a ref and other attributes', (name, _tag, className, part) => {
        const ref = createRef<HTMLElement>();
        const { container } = render(part({ className: 'custom', id: 'mine', ref }));
        const element = container.querySelector(`[data-slot="${toSlot(name)}"]`);
        expect(element?.getAttribute('class')).toBe(`${className} custom`.trim());
        expect(element).toHaveAttribute('id', 'mine');
        expect(ref.current).toBe(element);
    });

    it('has a display name on every part', () => {
        const names = [
            TableRoot, Table, TableColgroup, TableCol, TableHeader, TableRow,
            TableHead, TableBody, TableCell, TableCellLink, TableFooter,
        ].map((part) => part.displayName);
        expect(names).toEqual([
            'TableRoot', 'Table', 'TableColgroup', 'TableCol', 'TableHeader', 'TableRow',
            'TableHead', 'TableBody', 'TableCell', 'TableCellLink', 'TableFooter',
        ]);
    });

    // ── TableBody ──

    it('has some space above the first row, unless removeSpacing', () => {
        const { container, rerender } = render(inTable(<TableBody />));
        const [space, body] = container.querySelectorAll('tbody');
        expect(space).toHaveAttribute('aria-hidden', 'true');
        expect(space.className).toBe('spacer');
        expect(space.nextElementSibling).toBe(body);

        rerender(inTable(<TableBody removeSpacing />));
        expect(container.querySelectorAll('tbody')).toHaveLength(1);
    });

    it('has a class for each of striped, bordered, interactive and density="compact"', () => {
        const { container, rerender } = render(inTable(<TableBody density="default" />));
        expect(bodyOf(container).className).toBe('body');
        rerender(inTable(<TableBody bordered density="compact" interactive striped />));
        expect(bodyOf(container)).toHaveClass('body', 'striped', 'bordered', 'interactive', 'compact');
    });

    // ── TableCellLink ──

    it('fills its cell with a link', () => {
        render(inRow(<TableCell><TableCellLink href="/order" className="custom">Order</TableCellLink></TableCell>));
        const link = screen.getByRole('link', { name: 'Order' });
        expect(link).toHaveAttribute('href', '/order');
        expect(link).toHaveAttribute('data-cell-link', 'true');
        expect(link).toHaveAttribute('data-slot', 'table-cell-link');
        expect(link).toHaveClass('cellLink', 'custom');
        expect(link.parentElement).toHaveAttribute('data-has-cell-link', '');
    });

    it('finds the link of a cell among its children and in a fragment, and is told about it elsewhere', () => {
        const link = <TableCellLink href="/order">Order</TableCellLink>;
        const hasCellLink = (props: ComponentProps<typeof TableCell>) => {
            const { container, unmount } = render(inRow(<TableCell {...props} />));
            const result = container.querySelector('td')!.hasAttribute('data-has-cell-link');
            unmount();
            return result;
        };
        expect(hasCellLink({ children: link })).toBe(true);
        expect(hasCellLink({ children: <>{link}</> })).toBe(true);
        expect(hasCellLink({ children: <div>{link}</div> })).toBe(false);
        expect(hasCellLink({ children: <div>{link}</div>, hasCellLink: true })).toBe(true);
        expect(hasCellLink({ children: link, hasCellLink: false })).toBe(false);
        expect(hasCellLink({ children: <a href="/order">Order</a> })).toBe(false);
    });

    // A Server Component cannot hand a router's link to a client one, and what a client cell
    // gets from there is not a TableCellLink to it.
    it('is a client component only where it needs the browser', () => {
        const isClient = (file: string) => /^\s*'use client'/.test(readFileSync(`src/components/Table/${file}`, 'utf8'));
        expect(isClient('Table.tsx')).toBe(false);
        expect(isClient('TableBody.tsx')).toBe(true);
    });
});

describe('TableBody with virtualize', () => {
    /** Where the top of the body is in the window. */
    let top = 0;

    beforeEach(() => {
        top = 0;
        vi.stubGlobal('innerHeight', 800);
        vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, top));
        vi.stubGlobal('requestAnimationFrame', (callback: () => void) => setTimeout(callback));
        vi.stubGlobal('cancelAnimationFrame', clearTimeout);
    });

    afterEach(() => {
        cleanup(); // while the stubs are there to cancel a frame that is due
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    const rows = (count: number) =>
        Array.from({ length: count }, (_, index) => (
            <TableRow key={index}>
                <TableCell>{index}</TableCell>
            </TableRow>
        ));

    const table = (props: ComponentProps<typeof TableBody>) => (
        <div data-testid="box">{inTable(<TableBody virtualize {...props} />)}</div>
    );

    /** The first and last row on the page, and the heights of the empty rows around them. */
    const shown = (container: HTMLElement) => {
        const cells = [...bodyOf(container).querySelectorAll('td')].map((cell) => Number(cell.textContent));
        const empty = [...bodyOf(container).querySelectorAll<HTMLElement>('tr[aria-hidden]')];
        expect(cells).toHaveLength(cells[cells.length - 1] - cells[0] + 1);
        return { rows: [cells[0], cells[cells.length - 1]], empty: empty.map((row) => row.style.height) };
    };

    const nextFrame = () => act(() => new Promise((resolve) => setTimeout(resolve, 5)));

    it('renders the rows in and near the window and keeps the height of all of them', () => {
        const { container } = render(table({ children: rows(300) }));
        // (800 + 150) / 40 is 23.75
        expect(shown(container)).toEqual({ rows: [0, 24], empty: ['0px', '11000px'] });
        expect(bodyOf(container).style.height).toBe('12000px');
    });

    it('follows the window, and keeps odd rows odd', async () => {
        const { container } = render(table({ children: rows(300) }));
        top = -4000;
        fireEvent.scroll(window);
        await nextFrame();
        expect(shown(container)).toEqual({ rows: [96, 124], empty: ['3840px', '7000px'] });

        top = -4040;
        fireEvent.scroll(window);
        await nextFrame();
        expect(shown(container)).toEqual({ rows: [97, 125], empty: ['0px', '3880px', '6960px'] });

        vi.stubGlobal('innerHeight', 400);
        fireEvent(window, new Event('resize'));
        await nextFrame();
        expect(shown(container).rows).toEqual([97, 115]);
    });

    it('follows the scrolling of a box around it', async () => {
        const { container } = render(table({ children: rows(300) }));
        top = -4000;
        fireEvent.scroll(screen.getByTestId('box'));
        await nextFrame();
        expect(shown(container).rows).toEqual([96, 124]);
    });

    it('looks again when something else on the page changes', async () => {
        const { container } = render(table({ children: rows(300) }));
        top = -4000;
        document.body.append(document.createElement('p'));
        await nextFrame();
        await nextFrame();
        expect(shown(container).rows).toEqual([96, 124]);
        document.body.lastElementChild?.remove();
    });

    it('counts with overscan and with the height of compact rows', () => {
        const { container, rerender } = render(table({ children: rows(300), overscan: 0 }));
        expect(shown(container).rows).toEqual([0, 20]);
        rerender(table({ children: rows(300), density: 'compact' }));
        expect(shown(container)).toEqual({ rows: [0, 32], empty: ['0px', '8010px'] });
        expect(bodyOf(container).style.height).toBe('9000px');
    });

    it('goes along when rows come and go, and does not count what is not a row', () => {
        const { container, rerender } = render(table({ children: rows(5) }));
        expect(shown(container)).toEqual({ rows: [0, 4], empty: ['0px', '0px'] });
        rerender(table({ children: rows(300) }));
        expect(shown(container).rows).toEqual([0, 24]);
        rerender(table({ children: [null, false, ...rows(3), undefined] }));
        expect(shown(container)).toEqual({ rows: [0, 2], empty: ['0px', '0px'] });
        expect(bodyOf(container).style.height).toBe('120px');
    });

    it('renders a single row as it is', () => {
        const { container } = render(table({ children: rows(1)[0] }));
        expect(bodyOf(container).querySelectorAll('tr')).toHaveLength(1);
    });

    it('renders the first 2000px on a server', () => {
        const html = renderToString(table({ children: rows(300) }));
        // (2000 + 150) / 40 is 53.75
        expect(html.match(/<td/g)).toHaveLength(55);
    });

    it('stops listening when it goes away', async () => {
        const { unmount } = render(table({ children: rows(300) }));
        const measure = vi.mocked(Element.prototype.getBoundingClientRect);
        fireEvent.scroll(window);
        unmount();
        measure.mockClear();
        fireEvent.scroll(window);
        fireEvent(window, new Event('resize'));
        await nextFrame();
        expect(measure).not.toHaveBeenCalled();
    });
});
