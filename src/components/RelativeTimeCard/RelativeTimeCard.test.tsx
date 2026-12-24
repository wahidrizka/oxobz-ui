import { createRef } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContextCardProvider } from '../ContextCard';
import { RelativeTimeCard } from './RelativeTimeCard';

const NOW = Date.UTC(2026, 11, 24, 15, 0, 0);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const text = (date: number) => {
    const { container, unmount } = render(<RelativeTimeCard date={date} />);
    const shown = container.textContent;
    unmount();
    return shown;
};

describe('RelativeTimeCard', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: NOW });
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('says how long ago it was, or how long it still takes, in the largest unit', () => {
        expect(text(NOW - 20_000)).toBe('Just now');
        expect(text(NOW - MINUTE)).toBe('1 minute ago');
        expect(text(NOW - 5 * HOUR - 59 * MINUTE)).toBe('5 hours ago');
        expect(text(NOW - 400 * DAY)).toBe('400 days ago');
        expect(text(NOW + 2 * DAY)).toBe('in 2 days');
    });

    it('keeps the text up to date', () => {
        const { container } = render(<RelativeTimeCard date={NOW} />);
        act(() => vi.advanceTimersByTime(3 * MINUTE));
        expect(container).toHaveTextContent('3 minutes ago');
    });

    it('leaves the text to the browser, whose clock is another one than the server’s', () => {
        expect(renderToString(<RelativeTimeCard date={NOW - DAY} />)).not.toContain('ago');
    });

    it('shows the exact time in a card, counting along', () => {
        // jsdom measures nothing: the card opens as soon as its content has a size.
        vi.stubGlobal(
            'ResizeObserver',
            class {
                constructor(private report: (entries: { borderBoxSize: { inlineSize: number; blockSize: number }[] }[]) => void) {}
                observe() {
                    const size = [{ inlineSize: 300, blockSize: 80 }];
                    this.report([{ borderBoxSize: size }]);
                }
                disconnect() {}
            },
        );
        const ref = createRef<HTMLElement>();
        render(
            <ContextCardProvider>
                <RelativeTimeCard ref={ref} date={NOW - DAY - 5 * MINUTE} data-testid="time">
                    <button type="button">Hover Me</button>
                </RelativeTimeCard>
            </ContextCardProvider>,
        );
        act(() => vi.runOnlyPendingTimers());
        expect(screen.getByTestId('time')).toBe(ref.current);
        fireEvent.mouseEnter(screen.getByTestId('time'));
        act(() => vi.advanceTimersByTime(1000));
        expect(document.body).toHaveTextContent('1 day, 0 hours, 5 minutes ago');
        expect(document.body).toHaveTextContent('UTCDecember 23, 202602:55:00 PM');
        vi.unstubAllGlobals();
    });

    it('is only its children without a date, and without them says nothing', () => {
        const { container } = render(<RelativeTimeCard date={0}>Never</RelativeTimeCard>);
        expect(container.innerHTML).toBe('Never');
        expect(text(0)).toBe('');
    });
});
