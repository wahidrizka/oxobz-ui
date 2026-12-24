import { fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useScrollLock } from './scroll-lock';

function Lock({ restoresScroll }: { restoresScroll?: boolean }) {
    useScrollLock(true, restoresScroll);
    return null;
}

describe('useScrollLock', () => {
    afterEach(() => vi.restoreAllMocks());

    it('puts the scroll position back, but not on another page', () => {
        const scrollTo = vi.spyOn(window, 'scrollTo');
        const y = vi.spyOn(window, 'scrollY', 'get').mockReturnValue(900);
        const moveAndClose = (address?: string, restoresScroll?: boolean) => {
            y.mockReturnValue(900);
            const { unmount } = render(<Lock restoresScroll={restoresScroll} />);
            y.mockReturnValue(1000);
            fireEvent.scroll(window);
            if (address) window.history.pushState(null, '', address);
            unmount();
        };
        moveAndClose();
        expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ left: 0, top: 900, behavior: 'instant' });
        moveAndClose('#list');
        moveAndClose(undefined, false);
        expect(scrollTo).toHaveBeenCalledOnce();
    });

    it('leaves the page where the callback that closes the layer has put it', () => {
        const scrollTo = vi.spyOn(window, 'scrollTo');
        const { unmount } = render(<Lock />);
        // The event for a move comes a frame later.
        vi.spyOn(window, 'scrollY', 'get').mockReturnValue(2592);
        unmount();
        expect(scrollTo).not.toHaveBeenCalled();
    });

    it("wins over the lock of Radix, whose `hidden` on <body> takes a sticky header off the screen", () => {
        const { unmount } = render(<Lock />);
        expect(document.body.style.overflow).toBe('clip');
        expect(document.body.style.getPropertyPriority('overflow')).toBe('important');
        unmount();
        expect(document.body.style.overflow).toBe('');
    });

    it('does not cut off a <body> that is only as high as the window', () => {
        vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(3000);
        vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(700);
        const { unmount } = render(<Lock />);
        expect(document.body.style.overflow).toBe('hidden');
        expect(document.documentElement.style.overflow).toBe('');
        unmount();
        expect(document.body.style.overflow).toBe('');
    });
});
