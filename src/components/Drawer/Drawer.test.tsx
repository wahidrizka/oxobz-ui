import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Drawer as BaseDrawer } from '@base-ui/react';
import * as Popover from '@radix-ui/react-popover';
import { describe, expect, it, vi } from 'vitest';
import { DialogContext } from '../../utils/dialog-context';
import { InModalContext } from '../Modal/in-modal-context';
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

    it('has the name it is given, or that of a title in it', async () => {
        const { rerender } = render(<Drawer aria-label="Filters" onDismiss={() => {}} show />);
        expect(screen.getByRole('dialog')).toHaveAccessibleName('Filters');
        rerender(
            <Drawer onDismiss={() => {}} show>
                <BaseDrawer.Title>Menu</BaseDrawer.Title>
            </Drawer>,
        );
        await settle();
        expect(screen.getByRole('dialog')).toHaveAccessibleName('Menu');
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

    it('leaves the Escape key to what is open in it', async () => {
        const onDismiss = vi.fn();
        render(
            <Drawer onDismiss={onDismiss} show>
                <Popover.Root>
                    <Popover.Trigger>Dates</Popover.Trigger>
                    <Popover.Portal>
                        <Popover.Content>Calendar</Popover.Content>
                    </Popover.Portal>
                </Popover.Root>
            </Drawer>,
        );
        await settle();
        fireEvent.click(screen.getByText('Dates'));
        expect(screen.getByText('Calendar')).toBeInTheDocument();
        fireEvent.keyDown(document.activeElement as Element, { key: 'Escape' });
        expect(screen.queryByText('Calendar')).toBeNull();
        expect(onDismiss).not.toHaveBeenCalled();
        await settle();
        fireEvent.keyDown(document.activeElement as Element, { key: 'Escape' });
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it('stays open when a field in it answers the Escape key', async () => {
        const onDismiss = vi.fn();
        render(
            <Drawer onDismiss={onDismiss} show>
                <input onKeyDown={(event) => event.preventDefault()} />
            </Drawer>,
        );
        await settle();
        fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
        expect(onDismiss).not.toHaveBeenCalled();
    });

    it('closes with an Escape key that a Sheet around it has prevented', async () => {
        const prevent = (event: KeyboardEvent) => event.preventDefault();
        document.addEventListener('keydown', prevent, true);
        const onDismiss = vi.fn();
        render(<Drawer onDismiss={onDismiss} show />);
        await settle();
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
        document.removeEventListener('keydown', prevent, true);
        expect(onDismiss).toHaveBeenCalledTimes(1);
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

    it('stacks above the Modal or the modal Sheet it opens from', () => {
        const drawer = <Drawer onDismiss={() => {}} show />;
        const { rerender } = render(<InModalContext.Provider value={true}>{drawer}</InModalContext.Provider>);
        const viewport = () => document.querySelector('[class*="viewport"]');
        expect(viewport()?.className).toContain('nested');
        const portalContainer = { current: document.body.appendChild(document.createElement('div')) };
        rerender(<DialogContext.Provider value={{ portalContainer }}>{drawer}</DialogContext.Provider>);
        expect(viewport()?.className).toContain('nested');
        // In the Sheet itself, which takes the focus back from the rest of the page.
        expect(portalContainer.current).toContainElement(screen.getByRole('dialog'));
        portalContainer.current.remove();
    });

    it('has a backdrop inside another drawer, too, so that a tap beside it closes only this one', async () => {
        const onOuter = vi.fn();
        const onInner = vi.fn();
        render(
            <Drawer onDismiss={onOuter} show>
                <Drawer onDismiss={onInner} show>
                    Inner
                </Drawer>
            </Drawer>,
        );
        await settle();
        const backdrops = document.querySelectorAll('[class*="backdrop"]');
        expect(backdrops).toHaveLength(2);
        const inner = [...backdrops].find((backdrop) => backdrop.className.includes('nested')) as Element;
        fireEvent.pointerDown(inner);
        fireEvent.mouseDown(inner);
        fireEvent.mouseUp(inner);
        fireEvent.click(inner);
        await settle();
        expect(onInner).toHaveBeenCalledTimes(1);
        expect(onOuter).not.toHaveBeenCalled();
    });
});
