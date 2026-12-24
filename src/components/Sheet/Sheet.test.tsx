import { createRef, useContext, useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DialogContext, useDialogContainer } from '../../utils/dialog-context';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from '../ContextMenu';
import { Menu, MenuButton, MenuContainer, MenuItem } from '../Menu';
import { Modal } from '../Modal';
import { Toasts, toasts } from '../Toast';
import {
    Sheet,
    SheetClose,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
    type SheetContentProps,
    type SheetProps,
} from './Sheet';

function Example({ content, ...props }: SheetProps & { content?: SheetContentProps }) {
    return (
        <Sheet {...props}>
            <SheetTrigger>Open</SheetTrigger>
            <SheetContent {...content}>
                <SheetHeader className="head">
                    <SheetTitle>Details</SheetTitle>
                </SheetHeader>
                <SheetDescription>About it.</SheetDescription>
                <SheetFooter className="foot">
                    <SheetClose>Close</SheetClose>
                </SheetFooter>
                {content?.children}
            </SheetContent>
        </Sheet>
    );
}

const overlay = () => document.querySelector('[data-slot=sheet-overlay]');

describe('Sheet', () => {
    it('opens, is named and described, and closes with its button and with Escape', async () => {
        render(<Example />);
        const trigger = screen.getByRole('button', { name: 'Open' });
        fireEvent.click(trigger);
        const sheet = screen.getByRole('dialog', { name: 'Details' });
        expect(sheet).toHaveAccessibleDescription('About it.');
        expect(sheet).toHaveClass('content', 'right', 'inset');
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        fireEvent.click(trigger);
        fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    it('covers the page only when it is modal', () => {
        const { unmount } = render(<Example defaultOpen />);
        expect(overlay()).toBeNull();
        unmount();
        const { unmount: next } = render(<Example defaultOpen modal />);
        expect(overlay()).not.toBeNull();
        next();
        render(<Example defaultOpen modal content={{ noOverlay: true }} />);
        expect(overlay()).toBeNull();
    });

    it('takes a side, a variant, a class, a style and a ref', () => {
        const ref = createRef<HTMLDivElement>();
        render(
            <Sheet open>
                <SheetContent ref={ref} className="mine" side="left" style={{ zIndex: 5 }} variant="edge">
                    <SheetTitle>Menu</SheetTitle>
                </SheetContent>
            </Sheet>,
        );
        expect(ref.current).toHaveClass('left', 'edge', 'mine');
        expect(ref.current).toHaveStyle({ zIndex: 5 });
    });

    it.each([true, false])('leaves Escape to a menu that was opened from it (modal: %s)', async (modal) => {
        const onOpenChange = vi.fn();
        render(
            <Example
                open
                modal={modal}
                onOpenChange={onOpenChange}
                content={{
                    children: (
                        <MenuContainer>
                            <MenuButton>Actions</MenuButton>
                            <Menu>
                                <MenuItem>Rename</MenuItem>
                            </Menu>
                        </MenuContainer>
                    ),
                }}
            />,
        );
        fireEvent.keyDown(screen.getByRole('button', { name: 'Actions' }), { key: 'Enter' });
        fireEvent.keyDown(await screen.findByRole('menu'), { key: 'Escape' });
        expect(onOpenChange).not.toHaveBeenCalled();
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
        fireEvent.keyDown(document.body, { key: 'Escape' });
        expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it.each([true, false])('leaves Escape to a Modal that was opened from it (modal: %s)', async (modal) => {
        const onOpenChange = vi.fn();
        const page = (isDeleting: boolean) => (
            <Example
                open
                modal={modal}
                onOpenChange={onOpenChange}
                content={{
                    children: (
                        <Modal active={isDeleting}>
                            <input aria-label="Name" />
                        </Modal>
                    ),
                }}
            />
        );
        const { rerender } = render(page(true));
        fireEvent.keyDown(screen.getByLabelText('Name'), { key: 'Escape' });
        // The focus drops to the page with a button that was just disabled.
        fireEvent.keyDown(document.body, { key: 'Escape' });
        expect(onOpenChange).not.toHaveBeenCalled();
        rerender(page(false));
        await waitFor(() => expect(screen.queryByLabelText('Name')).toBeNull());
        fireEvent.keyDown(document.body, { key: 'Escape' });
        expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('tells what opens inside a modal one where to go', () => {
        const found: (HTMLElement | null | undefined)[] = [];
        function Inner() {
            const dialog = useContext(DialogContext);
            return <button onClick={() => found.push(dialog?.portalContainer.current)}>Look</button>;
        }
        const { unmount } = render(<Example open modal content={{ children: <Inner /> }} />);
        fireEvent.click(screen.getByRole('button', { name: 'Look' }));
        expect(found[0]).toHaveAttribute('data-slot', 'sheet-nested-portal');
        unmount();
        render(<Example open content={{ children: <Inner /> }} />);
        fireEvent.click(screen.getByRole('button', { name: 'Look' }));
        expect(found[1]).toBeUndefined();
    });

    it('stays open when the visitor presses a toast', async () => {
        const onOpenChange = vi.fn();
        render(
            <>
                <p>Beside</p>
                <Toasts />
                <Example open onOpenChange={onOpenChange} />
            </>,
        );
        await act(async () => {
            toasts.message('Saved');
            await new Promise((resolve) => setTimeout(resolve, 10));
        });
        fireEvent.pointerDown(screen.getByText('Saved'));
        expect(onOpenChange).not.toHaveBeenCalled();
        fireEvent.pointerDown(screen.getByText('Beside'));
        expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('leaves the focus with what has it by the time that it is gone', async () => {
        render(
            <>
                <Example modal />
                <input />
            </>,
        );
        act(() => screen.getByRole('button', { name: 'Open' }).focus());
        fireEvent.click(screen.getByRole('button', { name: 'Open' }));
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        act(() => screen.getByRole('textbox').focus());
        await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
        expect(screen.getByRole('textbox')).toHaveFocus();
    });

    it('gives the focus back in the sheet that it was opened from', async () => {
        const inner = (
            <Sheet>
                <SheetTrigger>More</SheetTrigger>
                <SheetContent aria-describedby={undefined}>
                    <SheetTitle>More details</SheetTitle>
                </SheetContent>
            </Sheet>
        );
        render(<Example modal defaultOpen content={{ children: inner }} />);
        const more = screen.getByRole('button', { name: 'More' });
        act(() => more.focus());
        fireEvent.click(more);
        await waitFor(() => expect(screen.getByRole('dialog', { name: 'More details' })).toHaveFocus());
        fireEvent.keyDown(screen.getByRole('dialog', { name: 'More details' }), { key: 'Escape' });
        await waitFor(() => expect(more).toHaveFocus());
    });

    it('gives the focus back to what the page opened it from, without a trigger', async () => {
        function Rows({ modal }: { modal: boolean }) {
            const [row, setRow] = useState<string>();
            return (
                <>
                    <button onClick={() => setRow('One')}>One</button>
                    <p>Beside</p>
                    <Sheet modal={modal} open={row !== undefined} onOpenChange={() => setRow(undefined)}>
                        <SheetContent aria-describedby={undefined}>
                            <SheetTitle>{row}</SheetTitle>
                            <input aria-label="Name" autoFocus />
                        </SheetContent>
                    </Sheet>
                </>
            );
        }
        for (const modal of [true, false]) {
            const { unmount } = render(<Rows modal={modal} />);
            const opener = screen.getByRole('button', { name: 'One' });
            act(() => opener.focus());
            fireEvent.click(opener);
            expect(screen.getByLabelText('Name')).toHaveFocus();
            fireEvent.keyDown(screen.getByLabelText('Name'), { key: 'Escape' });
            await waitFor(() => expect(opener).toHaveFocus());
            unmount();
        }
        // A press beside a sheet that is not modal: the visitor is there now.
        render(<Rows modal={false} />);
        const opener = screen.getByRole('button', { name: 'One' });
        act(() => opener.focus());
        fireEvent.click(opener);
        await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
        fireEvent.pointerDown(screen.getByText('Beside'));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
        expect(opener).not.toHaveFocus();
    });

    it('stays open when a menu gives the focus back to the page just after, but not later on', async () => {
        render(
            <>
                <button>Row</button>
                <Example defaultOpen />
            </>,
        );
        const row = screen.getByRole('button', { name: 'Row' });
        const close = screen.getByRole('button', { name: 'Close' });
        await waitFor(() => expect(close).toHaveFocus());
        act(() => row.focus());
        expect(close).toHaveFocus();
        fireEvent.keyDown(close, { key: 'Escape' });
        await waitFor(() => expect(row).toHaveFocus());

        fireEvent.click(screen.getByRole('button', { name: 'Open' }));
        await act(() => new Promise((resolve) => setTimeout(resolve, 520)));
        act(() => row.focus());
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(row).toHaveFocus();
    });

    it('gives the focus back to where it was before the menu that it was opened from', async () => {
        function Page() {
            const [isOpen, setIsOpen] = useState(false);
            return (
                <>
                    <ContextMenu>
                        <ContextMenuTrigger>
                            <button>Row</button>
                        </ContextMenuTrigger>
                        <ContextMenuContent>
                            <ContextMenuItem onClick={() => setIsOpen(true)}>Details</ContextMenuItem>
                        </ContextMenuContent>
                    </ContextMenu>
                    <Example modal open={isOpen} onOpenChange={setIsOpen} />
                </>
            );
        }
        render(<Page />);
        const row = screen.getByRole('button', { name: 'Row' });
        act(() => row.focus());
        fireEvent.contextMenu(row, { button: 2, clientX: 5, clientY: 5 });
        act(() => screen.getByRole('menuitem').focus());
        fireEvent.click(screen.getByRole('menuitem'));
        const close = await screen.findByRole('button', { name: 'Close' });
        await waitFor(() => expect(close).toHaveFocus());
        fireEvent.keyDown(close, { key: 'Escape' });
        await waitFor(() => expect(row).toHaveFocus());
    });

    describe('and a dialog that the page renders beside it', () => {
        const slot = () => screen.getByTestId('place').textContent;
        function Page({ modal = true }: { modal?: boolean }) {
            const [isSheetOpen, setIsSheetOpen] = useState(true);
            const [isDialogOpen, setIsDialogOpen] = useState(false);
            const container = useDialogContainer(isDialogOpen);
            return (
                <>
                    <Example open={isSheetOpen} modal={modal} onOpenChange={setIsSheetOpen} />
                    <button onClick={() => setIsDialogOpen(true)}>Dialog</button>
                    <button onClick={() => setIsSheetOpen(false)}>No sheet</button>
                    <button
                        onClick={() => {
                            setIsSheetOpen(false);
                            setIsDialogOpen(true);
                        }}
                    >
                        Dialog instead
                    </button>
                    <p data-testid="place">{container?.dataset.slot ?? 'page'}</p>
                </>
            );
        }
        const press = (name: string) => fireEvent.click(screen.getByText(name));

        it('takes it in, and lets it go when it closes', () => {
            render(<Page />);
            press('Dialog');
            expect(slot()).toBe('sheet-nested-portal');
            press('No sheet');
            expect(slot()).toBe('page');
        });

        it('leaves it alone when it is not modal', () => {
            render(<Page modal={false} />);
            press('Dialog');
            expect(slot()).toBe('page');
        });

        it('leaves it alone from the moment it closes, not only once it is gone', () => {
            // jsdom knows no animations: without one Radix takes the sheet away at once.
            const getStyle = window.getComputedStyle.bind(window);
            const styles = vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
                const style = getStyle(element, pseudo);
                Object.defineProperty(style, 'animationName', { get: () => element.getAttribute('data-state') });
                return style;
            });
            render(<Page />);
            press('Dialog instead');
            expect(document.querySelector('[data-slot=sheet-content]')).toHaveAttribute('data-state', 'closed');
            expect(slot()).toBe('page');
            styles.mockRestore();
        });

        it('leaves the Modal alone that it was opened from, and lies over it', () => {
            render(
                <Modal active>
                    <input aria-label="Name" />
                    <Example modal />
                </Modal>,
            );
            const field = screen.getByLabelText('Name');
            fireEvent.click(screen.getByText('Open'));
            expect(screen.getByRole('dialog', { name: 'Details' })).toHaveClass('overModal');
            expect(field).toBeInTheDocument();
        });
    });

    it('lies over a Modal of the page that stays open below it, and closes before that one', async () => {
        function Page() {
            const [isAsking, setIsAsking] = useState(true);
            const [isOpen, setIsOpen] = useState(false);
            return (
                <>
                    <Modal active={isAsking} onClickOutside={() => setIsAsking(false)}>
                        <button onClick={() => setIsOpen(true)}>Look</button>
                        <button
                            onClick={() => {
                                setIsAsking(false);
                                setIsOpen(true);
                            }}
                        >
                            Go there
                        </button>
                    </Modal>
                    <Example open={isOpen} onOpenChange={setIsOpen} />
                </>
            );
        }
        render(<Page />);
        const look = screen.getByText('Look');
        await waitFor(() => expect(look).toHaveFocus());
        fireEvent.click(look);
        const sheet = screen.getByRole('dialog', { name: 'Details' });
        expect(sheet).toHaveClass('overModal');
        await waitFor(() => expect(sheet).toContainElement(document.activeElement as HTMLElement));
        fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Escape' });
        await waitFor(() => expect(sheet).not.toBeInTheDocument());
        await waitFor(() => expect(look).toHaveFocus());
        fireEvent.click(screen.getByText('Go there'));
        expect(screen.getByRole('dialog', { name: 'Details' })).not.toHaveClass('overModal');
    });

    it('closes on an Escape of its own, whatever else is open', () => {
        const onOpenChange = vi.fn();
        render(
            <>
                <Modal active>Beside</Modal>
                <Example open onOpenChange={onOpenChange} />
            </>,
        );
        fireEvent.keyDown(screen.getByRole('button', { name: 'Close' }), { key: 'Escape' });
        expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('renders its trigger on the server', () => {
        expect(renderToString(<Example defaultOpen />)).toContain('Open');
    });
});
