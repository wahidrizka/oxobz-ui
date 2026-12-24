import { createRef } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContextCardProvider, ContextCardTrigger, type ContextCardTriggerProps } from './ContextCard';

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const card = () => document.querySelector<HTMLElement>('[data-context-card-root]');
const isShown = () => card()?.parentElement?.style.opacity === '1';
const tip = () => card()?.querySelector<HTMLElement>('[data-side]');

/** Where each element stands. jsdom has no layout of its own. */
let boxes: Record<string, [x: number, y: number, width: number, height: number]>;

function Page(props: Partial<ContextCardTriggerProps>) {
    return (
        <ContextCardProvider>
            <ContextCardTrigger content="First card" data-testid="first" {...props}>
                One
            </ContextCardTrigger>
            <ContextCardTrigger content="Second card" data-testid="second" side="bottom">
                <a href="#there">Two</a>
            </ContextCardTrigger>
        </ContextCardProvider>
    );
}

function open(props: Partial<ContextCardTriggerProps> = {}) {
    const page = render(<Page {...props} />);
    wait(20);
    fireEvent.mouseEnter(screen.getByTestId('first'));
    wait(150);
    return page;
}

describe('ContextCard', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        boxes = { first: [500, 300, 100, 20], second: [500, 330, 100, 20], content: [0, 0, 200, 60] };
        vi.stubGlobal(
            'ResizeObserver',
            class {
                constructor(private report: (entries: { borderBoxSize: { inlineSize: number; blockSize: number }[] }[]) => void) {}
                observe() {
                    this.report([{ borderBoxSize: [{ inlineSize: 200, blockSize: 60 }] }]);
                }
                disconnect() {}
            },
        );
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
            return new DOMRect(...(boxes[this.dataset.testid ?? 'content'] ?? boxes.content));
        });
        vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1000);
        vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(800);
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('opens to the right of its trigger after a moment, and closes after the pointer has left', () => {
        const page = render(<Page />);
        wait(20);
        expect(card()).not.toBeNull();
        fireEvent.mouseEnter(screen.getByTestId('first'));
        wait(149);
        expect(isShown()).toBe(false);
        wait(1);
        expect(isShown()).toBe(true);
        expect(card()).toHaveTextContent('First card');
        // 16px from the trigger, middle to middle, with a pixel of room on each side.
        expect(card()?.style.transform).toBe('translate(616px,280px)');
        expect(card()?.style.width).toBe('202px');
        expect(tip()?.dataset.side).toBe('right');
        fireEvent.mouseLeave(screen.getByTestId('first'));
        wait(249);
        expect(isShown()).toBe(true);
        wait(1);
        expect(isShown()).toBe(false);
        wait(1000);
        expect(card()).not.toHaveTextContent('First card');
        page.unmount();
        expect(card()).toBeNull();
    });

    it('slides to the next trigger at once', () => {
        open();
        fireEvent.mouseLeave(screen.getByTestId('first'));
        fireEvent.mouseEnter(screen.getByTestId('second'));
        wait(0);
        expect(screen.getByText('Second card')).toHaveStyle({ visibility: 'visible' });
        expect(screen.getByText('First card')).toHaveStyle({ visibility: 'hidden' });
        expect(card()?.style.transform).toBe('translate(450px,366px)');
    });

    it('stays while the pointer is in the card, unless the pointer goes through it', () => {
        const { unmount } = open();
        const content = screen.getByText('First card').parentElement as HTMLElement;
        expect(content).toHaveStyle({ pointerEvents: 'all' });
        fireEvent.mouseLeave(screen.getByTestId('first'));
        fireEvent.mouseEnter(content);
        wait(2000);
        expect(isShown()).toBe(true);
        unmount();
        open({ ignoreCardPointerEvents: true });
        expect(screen.getByText('First card').parentElement).toHaveStyle({ pointerEvents: 'none' });
    });

    it('turns to another side when there is no room, and stays inside the window', () => {
        const placed = (box: [number, number, number, number], props: Partial<ContextCardTriggerProps>) => {
            boxes.first = box;
            const { unmount } = open(props);
            const found = [tip()?.dataset.side, card()?.style.transform];
            unmount();
            return found;
        };
        expect(placed([500, 10, 100, 20], { side: 'top' })).toEqual(['bottom', 'translate(450px,46px)']);
        expect(placed([500, 770, 100, 20], { side: 'bottom' })).toEqual(['top', 'translate(450px,694px)']);
        expect(placed([880, 300, 100, 20], { side: 'right' })).toEqual(['left', 'translate(664px,280px)']);
        expect(placed([10, 300, 100, 20], { side: 'left' })).toEqual(['right', 'translate(126px,280px)']);
        expect(placed([10, 300, 20, 20], { side: 'top' })).toEqual(['right', 'translate(46px,280px)']);
        expect(placed([500, 790, 100, 20], { side: 'right' })).toEqual(['top', 'translate(450px,714px)']);
    });

    it('lines up with an edge of the trigger and moves along it', () => {
        open({ side: 'bottom', align: 'start', alignOffset: 5, sideOffset: 4 });
        expect(card()?.style.transform).toBe('translate(505px,324px)');
        // The tip still points at the middle of the trigger.
        expect(tip()?.style.left).toBe('calc(50% - 55px)');
    });

    it('follows the trigger while the page scrolls', () => {
        open();
        boxes.first = [500, 200, 100, 20];
        fireEvent.scroll(document);
        expect(card()?.style.transform).toBe('translate(616px,180px)');
        expect(card()?.dataset.skipTransition).toBe('true');
    });

    it('goes when a link in the trigger is followed', () => {
        render(<Page />);
        wait(20);
        fireEvent.mouseEnter(screen.getByTestId('second'));
        wait(150);
        fireEvent.click(screen.getByText('Two'));
        wait(250);
        expect(isShown()).toBe(false);
    });

    it('opens for the keyboard too, and closes with Escape and when the focus goes on', () => {
        // jsdom can not tell how the focus came.
        let isFromKeyboard = false;
        const matches = Element.prototype.matches;
        vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector: string) {
            return selector === ':focus-visible' ? isFromKeyboard : matches.call(this, selector);
        });
        render(<Page />);
        wait(20);
        const link = screen.getByText('Two');
        act(() => link.focus());
        wait(150);
        expect(isShown()).toBe(false);
        act(() => link.blur());
        isFromKeyboard = true;
        act(() => link.focus());
        wait(150);
        expect(isShown()).toBe(true);
        fireEvent.keyDown(link, { key: 'Escape' });
        expect(isShown()).toBe(false);
        act(() => link.blur());
        act(() => link.focus());
        wait(150);
        act(() => link.blur());
        wait(249);
        expect(isShown()).toBe(true);
        wait(1);
        expect(isShown()).toBe(false);
    });

    it('has no card without content, and closes at once when it becomes hidden', () => {
        const { rerender } = open({ content: null });
        expect(isShown()).toBe(false);
        rerender(<Page />);
        wait(150);
        expect(isShown()).toBe(true);
        rerender(<Page hide />);
        expect(isShown()).toBe(false);
        expect(card()).not.toHaveTextContent('First card');
    });

    it('passes on the props, handlers and ref, and can be another element', () => {
        const ref = createRef<HTMLElement>();
        const onMouseEnter = vi.fn();
        render(
            <ContextCardProvider>
                <ContextCardTrigger ref={ref} className="mine" content="More" onMouseEnter={onMouseEnter} render={<a href="#more" />}>
                    Link
                </ContextCardTrigger>
            </ContextCardProvider>,
        );
        wait(20);
        const link = screen.getByRole('link', { name: 'Link' });
        expect(ref.current).toBe(link);
        expect(link).toHaveClass('trigger', 'mine');
        fireEvent.mouseEnter(link);
        wait(150);
        expect(onMouseEnter).toHaveBeenCalledOnce();
        expect(isShown()).toBe(true);
    });

    it('renders on the server, and stays quiet without a provider', () => {
        expect(renderToString(<Page />)).toContain('One');
        render(
            <ContextCardTrigger content="More" data-testid="alone">
                Alone
            </ContextCardTrigger>,
        );
        fireEvent.mouseEnter(screen.getByTestId('alone'));
        wait(500);
        expect(screen.queryByText('More')).toBeNull();
    });
});
