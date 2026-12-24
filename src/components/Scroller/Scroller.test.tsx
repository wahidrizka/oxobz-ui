import { act, render, screen, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { createRef } from 'react';
import { Scroller, type ScrollerOverflow } from './Scroller';

/** Selects the Scroller root (overlayContainer). */
function getRoot(container: HTMLElement) {
    return container.querySelector('[data-oxobz-scroller]');
}

/** Selects the scrollable inner container. */
function getScrollContainer(container: HTMLElement) {
    const element = container.querySelector<HTMLElement>('[data-oxobz-scroller-container]');
    if (!element) throw new Error('no scroll container');
    return element;
}

/** The edges that fade out. */
function getEdges(container: HTMLElement) {
    const { className } = container.querySelector('[data-oxobz-scroller-overlay]') as HTMLElement;
    return ['top', 'right', 'bottom', 'left'].filter((edge) => new RegExp(`(^|_| )${edge}(_| |$)`).test(className));
}

/** jsdom lays nothing out: gives an element the sizes and places that a browser would. */
function measure(element: HTMLElement, values: Record<string, number>) {
    for (const [name, value] of Object.entries(values)) {
        Object.defineProperty(element, name, { configurable: true, value });
    }
}

/** A scroller of 200px with four items of 150px in a row or a column. */
function renderFour(overflow: ScrollerOverflow) {
    const view = render(
        <Scroller withButtons overflow={overflow}>
            <div>a</div>
            <div>b</div>
            <div>c</div>
            <div>d</div>
        </Scroller>,
    );
    const box = getScrollContainer(view.container);
    measure(box, { clientWidth: 200, clientHeight: 200, scrollWidth: 600, scrollHeight: 600 });
    [...box.firstElementChild!.children].forEach((item, i) =>
        measure(item as HTMLElement, { offsetTop: i * 150, offsetLeft: i * 150 }),
    );
    const scrollTo = vi.fn();
    box.scrollTo = scrollTo;
    const scroll = (top: number, left: number) => {
        act(() => {
            vi.advanceTimersByTime(1000);
        });
        box.scrollTop = top;
        box.scrollLeft = left;
        fireEvent.scroll(box);
    };
    return { ...view, scrollTo, scroll };
}

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('Scroller', () => {
    // ── Rendering ──

    it('renders the root with data-oxobz-scroller and data-version="v1"', () => {
        const { container } = render(
            <Scroller>
                <div>item</div>
            </Scroller>,
        );
        const root = getRoot(container);
        expect(root).toBeInTheDocument();
        expect(root).toHaveAttribute('data-version', 'v1');
        expect(root?.className).toContain('overlayContainer');
    });

    it('puts the children into the scroll container, and that into the overlay', () => {
        const { container } = render(
            <Scroller>
                <div>hello world</div>
            </Scroller>,
        );
        const box = getScrollContainer(container);
        expect(box.firstElementChild).toContainElement(screen.getByText('hello world'));
        expect(box.parentElement).toHaveAttribute('data-oxobz-scroller-overlay');
        expect(box.parentElement?.parentElement).toBe(getRoot(container));
    });

    // ── overflow variants ──

    it.each([
        ['y', false] as const,
        ['x', true] as const,
        ['both', true] as const,
    ])('sets data-overflow="%s" and toggles isHorizontal', (overflow, isHorizontal) => {
        const { container } = render(
            <Scroller overflow={overflow}>
                <div>item</div>
            </Scroller>,
        );
        expect(getScrollContainer(container)).toHaveAttribute('data-overflow', overflow);
        expect(getRoot(container)?.className.includes('isHorizontal')).toBe(isHorizontal);
    });

    it('scrolls both ways by default', () => {
        const { container } = render(
            <Scroller>
                <div>item</div>
            </Scroller>,
        );
        expect(getScrollContainer(container)).toHaveAttribute('data-overflow', 'both');
    });

    // ── height / width ──

    it('defaults height and width to 100%', () => {
        const { container } = render(
            <Scroller>
                <div>item</div>
            </Scroller>,
        );
        const root = getRoot(container) as HTMLElement;
        expect(root.style.width).toBe('100%');
        expect(root.style.height).toBe('100%');
    });

    it('converts a numeric height/width to pixels', () => {
        const { container } = render(
            <Scroller height={220} width={300}>
                <div>item</div>
            </Scroller>,
        );
        const root = getRoot(container) as HTMLElement;
        expect(root.style.height).toBe('220px');
        expect(root.style.width).toBe('300px');
    });

    // ── Fading edges ──

    it('fades the edges that hide something, on the axes that scroll', () => {
        const { container, scroll } = renderFour('y');
        scroll(5, 0);
        expect(getEdges(container)).toEqual(['bottom']);
        expect(getScrollContainer(container)).toHaveAttribute('data-oxobz-scroller-overflowing');
        scroll(6, 50);
        expect(getEdges(container)).toEqual(['top', 'bottom']);
        scroll(395, 0);
        expect(getEdges(container)).toEqual(['top']);
    });

    it('fades all four edges with overflow="both"', () => {
        const { container, scroll } = renderFour('both');
        scroll(100, 100);
        expect(getEdges(container)).toEqual(['top', 'right', 'bottom', 'left']);
    });

    it('fades nothing while everything fits', () => {
        const { container } = render(
            <Scroller>
                <div>item</div>
            </Scroller>,
        );
        expect(getEdges(container)).toEqual([]);
        expect(getScrollContainer(container)).not.toHaveAttribute('data-oxobz-scroller-overflowing');
    });

    it('looks at the edges every 100ms at most while scrolling, and once more at the end', () => {
        const { container, scroll } = renderFour('y');
        const box = getScrollContainer(container);
        scroll(0, 0);
        box.scrollTop = 100;
        fireEvent.scroll(box);
        expect(getEdges(container)).toEqual(['bottom']);
        act(() => {
            vi.advanceTimersByTime(100);
        });
        expect(getEdges(container)).toEqual(['top', 'bottom']);
    });

    it('looks again when the scroller or its content changes its size', () => {
        const observed: Element[] = [];
        let changed = () => {};
        vi.stubGlobal(
            'ResizeObserver',
            class {
                constructor(callback: () => void) {
                    changed = callback;
                }
                observe(element: Element) {
                    observed.push(element);
                }
                disconnect() {}
            },
        );
        const { container } = renderFour('y');
        const box = getScrollContainer(container);
        expect(observed).toEqual([box, box.firstElementChild]);
        act(() => {
            vi.advanceTimersByTime(100);
            changed();
        });
        expect(getEdges(container)).toEqual(['bottom']);
    });

    // ── withButtons ──

    it.each(['x', 'y'] as const)('renders no buttons by default (overflow="%s")', (overflow) => {
        render(
            <Scroller overflow={overflow}>
                <div>item</div>
            </Scroller>,
        );
        expect(screen.queryByRole('button')).toBeNull();
    });

    it('has no buttons for two axes', () => {
        render(
            <Scroller withButtons overflow="both">
                <div>item</div>
            </Scroller>,
        );
        expect(screen.queryByRole('button')).toBeNull();
    });

    it.each([
        ['y', ['scroll top', 'scroll bottom'], ['buttons', 'overlayContainer']] as const,
        ['x', ['scroll left', 'scroll right'], ['overlayContainer', 'buttons']] as const,
    ])('places the two buttons for overflow="%s"', (overflow, names, order) => {
        const { container } = render(
            <Scroller withButtons overflow={overflow}>
                <div>item</div>
            </Scroller>,
        );
        expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(names);
        [...container.children].forEach((child, i) => expect(child.className).toContain(order[i]));
    });

    it('goes from child to child, and stops at both ends', () => {
        const { scrollTo } = renderFour('y');
        const click = (name: string) => {
            fireEvent.click(screen.getByRole('button', { name }));
            act(() => {
                vi.advanceTimersByTime(400);
            });
        };
        click('scroll top');
        expect(scrollTo).not.toHaveBeenCalled();
        for (let i = 0; i < 4; i++) click('scroll bottom');
        click('scroll top');
        expect(scrollTo.mock.calls).toEqual(
            [150, 300, 450, 300].map((top) => [{ behavior: 'smooth', top }]),
        );
    });

    it('scrolls sideways with overflow="x"', () => {
        const { scrollTo } = renderFour('x');
        fireEvent.click(screen.getByRole('button', { name: 'scroll right' }));
        expect(scrollTo).toHaveBeenCalledWith({ behavior: 'smooth', left: 150 });
    });

    it('starts from the first child in view after a scroll by hand', () => {
        const { scroll, scrollTo } = renderFour('y');
        scroll(200, 0);
        fireEvent.click(screen.getByRole('button', { name: 'scroll bottom' }));
        expect(scrollTo).toHaveBeenCalledWith({ behavior: 'smooth', top: 450 });
    });

    it('has buttons that do not send the form around it', () => {
        const onSubmit = vi.fn((event) => event.preventDefault());
        render(
            <form onSubmit={onSubmit}>
                <Scroller withButtons overflow="y">
                    <div>item</div>
                </Scroller>
            </form>,
        );
        screen.getAllByRole('button').forEach((button) => fireEvent.click(button));
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it('counts the items that are in the page, not the children it is given', () => {
        const { container } = render(
            <Scroller withButtons overflow="y">
                <>
                    <div>a</div>
                    <div>b</div>
                </>
                {null}
            </Scroller>,
        );
        const scrollTo = vi.fn();
        getScrollContainer(container).scrollTo = scrollTo;
        for (const name of ['scroll bottom', 'scroll bottom', 'scroll top']) {
            fireEvent.click(screen.getByRole('button', { name }));
            act(() => {
                vi.advanceTimersByTime(400);
            });
        }
        // To the second item, no further, and back to the first one.
        expect(scrollTo).toHaveBeenCalledTimes(2);
    });

    it('takes no second click while it is still scrolling', () => {
        const { scrollTo } = renderFour('y');
        const button = screen.getByRole('button', { name: 'scroll bottom' });
        fireEvent.click(button);
        fireEvent.click(button);
        expect(scrollTo).toHaveBeenCalledTimes(1);
    });

    // ── Accessibility ──

    it('names the scrolling area and puts it in the tab order with scrollRegionLabel', () => {
        const { container, rerender } = render(<Scroller scrollRegionLabel="Activity">item</Scroller>);
        const box = getScrollContainer(container);
        expect(screen.getByRole('region', { name: 'Activity' })).toBe(box);
        expect(box).toHaveAttribute('tabindex', '0');
        rerender(<Scroller>item</Scroller>);
        expect(box).not.toHaveAttribute('role');
        expect(box).not.toHaveAttribute('tabindex');
    });

    // ── Class names, refs and props ──

    it('gives every part the class it is asked to', () => {
        const { container } = render(
            <Scroller
                buttonContainerClassName="b"
                childrenContainerClassName="c"
                className="r"
                mobileGrid
                overflow="x"
                overlayClassName="o"
                scrollerClassName="s"
                withButtons
            >
                <div>item</div>
            </Scroller>,
        );
        const box = getScrollContainer(container);
        const last = (element: Element | null | undefined) => element?.className.split(' ').at(-1);
        expect(last(getRoot(container))).toBe('r');
        expect(last(box.parentElement)).toBe('o');
        expect(last(box)).toBe('s');
        expect(box.firstElementChild?.className.split(' ')).toEqual(['c', expect.stringContaining('mobileGrid')]);
        expect(last(getRoot(container)?.nextElementSibling)).toBe('b');
    });

    it('forwards ref to the root element, and gives setContainerRef the one that scrolls', () => {
        const ref = createRef<HTMLDivElement>();
        const setContainerRef = vi.fn();
        const { container } = render(
            <Scroller ref={ref} setContainerRef={setContainerRef}>
                <div>item</div>
            </Scroller>,
        );
        expect(ref.current).toBe(getRoot(container));
        expect(setContainerRef.mock.calls).toEqual([[getScrollContainer(container)]]);
    });

    it('reports to onScroll', () => {
        const onScroll = vi.fn();
        const { container } = render(<Scroller onScroll={onScroll}>item</Scroller>);
        fireEvent.scroll(getScrollContainer(container));
        expect(onScroll).toHaveBeenCalledOnce();
    });

    it('forwards extra HTML attributes (id, aria-label, style)', () => {
        const { container } = render(
            <Scroller aria-label="activity list" id="scroller-1" style={{ margin: 4 }}>
                <div>item</div>
            </Scroller>,
        );
        const root = getRoot(container) as HTMLElement;
        expect(root).toHaveAttribute('id', 'scroller-1');
        expect(root).toHaveAttribute('aria-label', 'activity list');
        expect(root.style.margin).toBe('4px');
        expect(root.style.height).toBe('100%');
    });

    // ── displayName ──

    it('has the correct displayName', () => {
        expect(Scroller.displayName).toBe('Scroller');
    });
});
