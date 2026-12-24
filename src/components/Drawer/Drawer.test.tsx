import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Drawer } from './Drawer';

/** jsdom has no scrollTo; the page lock calls it on release. */
const scrollTo = vi.fn();
window.scrollTo = scrollTo;

/** Lets Base UI's animation frames and timers run. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 60)));

describe('Drawer', () => {
    it('renders nothing while closed', () => {
        render(<Drawer onDismiss={() => {}}>Body</Drawer>);
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('renders its children in a Base UI drawer when shown', () => {
        render(
            <Drawer className="mine" onDismiss={() => {}} show>
                Body
            </Drawer>,
        );
        const dialog = screen.getByRole('dialog');
        expect(dialog).toHaveTextContent('Body');
        expect(dialog).toHaveAttribute('data-drawer-content');
        expect(dialog.className).toContain('popup');
        expect(dialog.className).toContain('scroll');
        expect(dialog.className).toContain('mine');
    });

    it('takes a number, a CSS length or "max" as height', () => {
        const { rerender } = render(<Drawer height={200} onDismiss={() => {}} show />);
        expect(screen.getByRole('dialog').style.height).toBe('200px');
        rerender(<Drawer height="80vh" onDismiss={() => {}} show />);
        expect(screen.getByRole('dialog').style.height).toBe('80vh');
        rerender(<Drawer height="max" onDismiss={() => {}} show />);
        expect(screen.getByRole('dialog').style.height).toBe('100dvh');
        expect(screen.getByRole('dialog').style.maxHeight).toBe('100dvh');
    });

    it('does not scroll inside when verticalScroll is off', () => {
        render(<Drawer onDismiss={() => {}} show verticalScroll={false} />);
        expect(screen.getByRole('dialog').className).not.toContain('scroll');
    });

    it('asks to be dismissed on Escape, but only once it has finished opening', async () => {
        // jsdom has no animations, so the opening one is played by hand.
        let finish = () => {};
        const finished = new Promise<void>((resolve) => {
            finish = resolve;
        });
        Object.defineProperty(HTMLElement.prototype, 'getAnimations', {
            configurable: true,
            value: () => [{ finished }],
        });
        try {
            const onDismiss = vi.fn();
            render(<Drawer onDismiss={onDismiss} show />);
            await settle();
            fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
            expect(onDismiss).not.toHaveBeenCalled();
            finish();
            await settle();
            fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
            expect(onDismiss).toHaveBeenCalledTimes(1);
        } finally {
            Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations');
        }
    });

    it('unmounts and reports when the closing animation is done', async () => {
        const onAnimationDone = vi.fn();
        const { rerender } = render(<Drawer onAnimationDone={onAnimationDone} onDismiss={() => {}} show />);
        await settle();
        expect(onAnimationDone).not.toHaveBeenCalled();
        rerender(<Drawer onAnimationDone={onAnimationDone} onDismiss={() => {}} />);
        await waitFor(() => expect(onAnimationDone).toHaveBeenCalledTimes(1));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('locks the page while shown and puts it back where it was afterwards', async () => {
        const position = vi.spyOn(window, 'scrollY', 'get').mockReturnValue(300);
        const { rerender } = render(<Drawer onDismiss={() => {}} show />);
        expect(document.documentElement.style.overflow).toBe('clip');
        position.mockReturnValue(480);
        fireEvent.scroll(window);
        scrollTo.mockClear();
        rerender(<Drawer onDismiss={() => {}} />);
        await waitFor(() => expect(document.documentElement.style.overflow).toBe(''));
        expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ left: 0, top: 300, behavior: 'instant' });
        position.mockRestore();
    });

    it('scrolls back to the top when resetScroll changes', () => {
        const { rerender } = render(<Drawer onDismiss={() => {}} resetScroll="a" show />);
        const dialog = screen.getByRole('dialog');
        dialog.scrollTop = 40;
        rerender(<Drawer onDismiss={() => {}} resetScroll="a" show />);
        expect(dialog.scrollTop).toBe(40);
        rerender(<Drawer onDismiss={() => {}} resetScroll="b" show />);
        expect(dialog.scrollTop).toBe(0);
    });

    it('stacks above a modal inside another drawer, or when told to', async () => {
        render(
            <Drawer onDismiss={() => {}} show>
                <Drawer onDismiss={() => {}} show>
                    Inner
                </Drawer>
            </Drawer>,
        );
        await settle();
        const viewports = [...document.querySelectorAll('[class*="viewport"]')];
        expect(viewports.map((v) => v.className.includes('nested'))).toEqual([false, true]);
    });
});
