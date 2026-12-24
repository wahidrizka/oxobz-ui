import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useScrollLock } from './scroll-lock';

function Lock() {
    useScrollLock(true);
    return null;
}

describe('useScrollLock', () => {
    afterEach(() => vi.restoreAllMocks());

    it('puts the scroll position back, but not on another page', () => {
        const scrollTo = vi.spyOn(window, 'scrollTo');
        render(<Lock />).unmount();
        expect(scrollTo).toHaveBeenCalledOnce();

        const { unmount } = render(<Lock />);
        window.history.pushState(null, '', '#list');
        unmount();
        expect(scrollTo).toHaveBeenCalledOnce();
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
