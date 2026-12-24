import { act, render, screen, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Collapse, CollapseGroup, CollapseItem } from './Collapse';

afterEach(() => vi.unstubAllGlobals());

describe('Collapse', () => {
    it('renders title text', () => {
        render(<Collapse title="Question A">Content A</Collapse>);
        expect(screen.getByText('Question A')).toBeInTheDocument();
    });

    it('content is hidden by default (height: 0)', () => {
        render(<Collapse title="Q">Hidden content</Collapse>);
        const region = screen.getByRole('region');
        expect(region.style.height).toBe('0px');
    });

    it('click toggles expanded state', () => {
        render(<Collapse title="Toggle">Toggle content</Collapse>);
        const button = screen.getByRole('button', { name: /toggle/i });
        fireEvent.click(button);
        expect(button).toHaveAttribute('aria-expanded', 'true');
    });

    it('defaultExpanded shows content on mount', () => {
        render(
            <Collapse title="Open" defaultExpanded>
                Visible
            </Collapse>,
        );
        const button = screen.getByRole('button', { name: /open/i });
        expect(button).toHaveAttribute('aria-expanded', 'true');
    });

    it('aria-controls + id pairing', () => {
        render(<Collapse title="Aria">Content</Collapse>);
        const button = screen.getByRole('button');
        const region = screen.getByRole('region');
        expect(button.getAttribute('aria-controls')).toBe(region.id);
    });

    it('role="region" on content', () => {
        render(<Collapse title="Region">Content</Collapse>);
        expect(screen.getByRole('region')).toBeInTheDocument();
    });

    it('data-version="v1" attribute', () => {
        render(<Collapse title="Version">Content</Collapse>);
        const wrapper = screen.getByRole('region').closest('[data-version]');
        expect(wrapper).toHaveAttribute('data-version', 'v1');
    });

    it.each(['small', 'xs'] as const)('size="%s" changes the heading', (size) => {
        render(
            <Collapse title="Small" size={size}>
                Content
            </Collapse>,
        );
        expect(screen.getByRole('heading', { level: 3 }).className).toContain(size);
    });

    it('marks its parts the way production does', () => {
        const { container } = render(
            <Collapse title="Parts" subtitle="Below">
                Content
            </Collapse>,
        );
        expect([...container.querySelectorAll('[data-slot]')].map((el) => el.getAttribute('data-slot'))).toEqual([
            'collapse',
            'collapse-heading',
            'collapse-trigger',
            'collapse-title-row',
            'collapse-title',
            'collapse-chevron',
            'collapse-chevron-icon',
            'collapse-subtitle',
            'collapse-content',
            'collapse-content-inner',
        ]);
    });

    it('makes the subtitle part of the heading', () => {
        render(<Collapse title="Title" subtitle="Below" />);
        expect(screen.getByRole('heading', { level: 3 })).toContainElement(screen.getByText('Below'));
    });

    it('grows with its content', () => {
        const callbacks: ResizeObserverCallback[] = [];
        vi.stubGlobal(
            'ResizeObserver',
            class {
                constructor(callback: ResizeObserverCallback) {
                    callbacks.push(callback);
                }
                observe() {}
                disconnect() {}
            },
        );
        render(
            <Collapse title="Tall" defaultExpanded>
                Content
            </Collapse>,
        );
        const grow = (blockSize: number) => {
            const entry = { borderBoxSize: [{ blockSize, inlineSize: 100 }] } as Partial<ResizeObserverEntry>;
            act(() => callbacks.forEach((callback) => callback([entry as ResizeObserverEntry], {} as ResizeObserver)));
        };
        grow(80);
        expect(screen.getByRole('region').style.height).toBe('80px');
        grow(120.5);
        expect(screen.getByRole('region').style.height).toBe('120.5px');
        fireEvent.click(screen.getByRole('button'));
        expect(screen.getByRole('region').style.height).toBe('0px');
    });

    it('takes the content out of the page with unmountContentWhenCollapsed', () => {
        render(
            <Collapse title="Lazy" unmountContentWhenCollapsed>
                Content
            </Collapse>,
        );
        expect(screen.queryByText('Content')).toBeNull();
        fireEvent.click(screen.getByRole('button'));
        expect(screen.getByText('Content')).toBeInTheDocument();
    });

    it('puts the arrow behind the title when it is asked to, or when something follows', () => {
        const { container } = render(
            <>
                <Collapse title="Far" />
                <Collapse title="Near" alignChevronLeft />
                <Collapse title="Suffix" titleSuffix={<em>new</em>} />
            </>,
        );
        const rows = [...container.querySelectorAll('[data-slot="collapse-title-row"]')];
        expect(rows.map((row) => row.className.includes('alignChevronLeft'))).toEqual([false, true, true]);
        expect(rows[2].nextElementSibling?.innerHTML).toBe('<em>new</em>');
    });

    it('card draws a box', () => {
        const { container } = render(<Collapse title="Card" card />);
        expect(container.querySelector('[data-slot="collapse"]')?.className).toContain('card');
    });

    it('reports a click to onToggle, onExpand and onExpandedChange', () => {
        const calls: unknown[][] = [];
        render(
            <Collapse
                title="Calls"
                onExpand={() => calls.push(['expand'])}
                onExpandedChange={(expanded) => calls.push(['change', expanded])}
                onToggle={(wasExpanded) => calls.push(['toggle', wasExpanded])}
            />,
        );
        fireEvent.click(screen.getByRole('button'));
        fireEvent.click(screen.getByRole('button'));
        expect(calls).toEqual([['toggle', false], ['expand'], ['change', true], ['toggle', true], ['change', false]]);
    });

    it('custom className forwarding', () => {
        render(
            <Collapse title="Custom" className="my-class">
                Content
            </Collapse>,
        );
        const wrapper = screen.getByRole('region').closest('.my-class');
        expect(wrapper).toBeInTheDocument();
    });

    it('disabled prop sets aria-disabled', () => {
        render(
            <Collapse title="Disabled" disabled>
                Content
            </Collapse>,
        );
        const button = screen.getByRole('button');
        expect(button).toHaveAttribute('aria-disabled', 'true');
        expect(button.className).toContain('disabled');
    });

    it('disabled prevents toggle', () => {
        render(
            <Collapse title="No Toggle" disabled>
                Content
            </Collapse>,
        );
        const button = screen.getByRole('button');
        fireEvent.click(button);
        expect(button).toHaveAttribute('aria-expanded', 'false');
    });

    it('controlled expanded prop', () => {
        const { rerender } = render(
            <Collapse title="Controlled" expanded={false}>
                Content
            </Collapse>,
        );
        const button = screen.getByRole('button');
        expect(button).toHaveAttribute('aria-expanded', 'false');

        rerender(
            <Collapse title="Controlled" expanded={true}>
                Content
            </Collapse>,
        );
        expect(button).toHaveAttribute('aria-expanded', 'true');
    });

    it('standalone item does not get the context class', () => {
        render(<Collapse title="Standalone">Content</Collapse>);
        const wrapper = screen.getByRole('region').closest('[data-version]');
        expect(wrapper?.className).not.toContain('context');
    });

    it('CollapseItem is a backward-compatible alias of Collapse', () => {
        expect(CollapseItem).toBe(Collapse);
    });
});

describe('CollapseGroup', () => {
    it('renders wrapper with collapseGroup class', () => {
        const { container } = render(
            <CollapseGroup>
                <Collapse title="A">A</Collapse>
            </CollapseGroup>,
        );
        const group = container.firstChild as HTMLElement;
        expect(group.className).toContain('collapseGroup');
    });

    it('has data-version="v1"', () => {
        const { container } = render(
            <CollapseGroup>
                <Collapse title="A">A</Collapse>
            </CollapseGroup>,
        );
        expect(container.firstChild).toHaveAttribute('data-version', 'v1');
    });

    it('injects the context class into every child item', () => {
        render(
            <CollapseGroup>
                <Collapse title="A">A</Collapse>
                <Collapse title="B">B</Collapse>
            </CollapseGroup>,
        );
        // Each grouped item wrapper (region's parent) carries the `context`
        // class (border-top: none) so the group renders single separators.
        const wrappers = screen
            .getAllByRole('region')
            .map((region) => region.parentElement as HTMLElement);
        expect(wrappers).toHaveLength(2);
        wrappers.forEach((wrapper) => {
            expect(wrapper.className).toContain('context');
        });
    });

    it('accordion (default): opening one panel closes the others', () => {
        render(
            <CollapseGroup>
                <Collapse title="First">First body</Collapse>
                <Collapse title="Second">Second body</Collapse>
            </CollapseGroup>,
        );
        const first = screen.getByRole('button', { name: /first/i });
        const second = screen.getByRole('button', { name: /second/i });

        fireEvent.click(first);
        expect(first).toHaveAttribute('aria-expanded', 'true');
        expect(second).toHaveAttribute('aria-expanded', 'false');

        fireEvent.click(second);
        expect(second).toHaveAttribute('aria-expanded', 'true');
        expect(first).toHaveAttribute('aria-expanded', 'false');
    });

    it('accordion: clicking the open panel closes it', () => {
        render(
            <CollapseGroup>
                <Collapse title="Only">Body</Collapse>
            </CollapseGroup>,
        );
        const button = screen.getByRole('button', { name: /only/i });
        fireEvent.click(button);
        expect(button).toHaveAttribute('aria-expanded', 'true');
        fireEvent.click(button);
        expect(button).toHaveAttribute('aria-expanded', 'false');
    });

    it('multiple: allows more than one panel open at once', () => {
        render(
            <CollapseGroup multiple>
                <Collapse title="First">First body</Collapse>
                <Collapse title="Second">Second body</Collapse>
            </CollapseGroup>,
        );
        const first = screen.getByRole('button', { name: /first/i });
        const second = screen.getByRole('button', { name: /second/i });

        fireEvent.click(first);
        fireEvent.click(second);
        expect(first).toHaveAttribute('aria-expanded', 'true');
        expect(second).toHaveAttribute('aria-expanded', 'true');
    });

    it('multiple: a panel that was open by default is like the others', () => {
        render(
            <CollapseGroup multiple>
                <Collapse title="First">First body</Collapse>
                <Collapse title="Second" defaultExpanded>
                    Second body
                </Collapse>
            </CollapseGroup>,
        );
        const first = screen.getByRole('button', { name: 'First' });
        const second = screen.getByRole('button', { name: 'Second' });
        expect(second).not.toHaveAttribute('aria-disabled');

        fireEvent.click(first);
        expect(second).toHaveAttribute('aria-expanded', 'true');
        fireEvent.click(first);
        fireEvent.click(second);
        expect(second).toHaveAttribute('aria-expanded', 'false');
    });

    it('accordion: falls back to the panel that was open by default', () => {
        const onExpandedChange = vi.fn();
        render(
            <CollapseGroup>
                <Collapse title="First">First body</Collapse>
                <Collapse title="Second" defaultExpanded onExpandedChange={onExpandedChange}>
                    Second body
                </Collapse>
            </CollapseGroup>,
        );
        const first = screen.getByRole('button', { name: 'First' });
        const second = screen.getByRole('button', { name: 'Second' });
        expect(second).toHaveAttribute('aria-disabled', 'true');

        fireEvent.click(second);
        expect(second).toHaveAttribute('aria-expanded', 'true');
        expect(onExpandedChange).not.toHaveBeenCalled();

        fireEvent.click(first);
        expect(first).toHaveAttribute('aria-expanded', 'true');
        expect(second).toHaveAttribute('aria-expanded', 'false');
        expect(second).not.toHaveAttribute('aria-disabled');

        fireEvent.click(first);
        expect(first).toHaveAttribute('aria-expanded', 'false');
        expect(second).toHaveAttribute('aria-expanded', 'true');
    });

    it('defaultExpanded opens the panel inside a group', () => {
        render(
            <CollapseGroup>
                <Collapse title="Closed">Closed body</Collapse>
                <Collapse title="Open" defaultExpanded>
                    Open body
                </Collapse>
            </CollapseGroup>,
        );
        expect(screen.getByRole('button', { name: /^open/i })).toHaveAttribute(
            'aria-expanded',
            'true',
        );
    });
});
