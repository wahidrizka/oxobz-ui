import { createRef } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toasts } from '../Toast';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from './ContextMenu';

const rightClick = (element: Element) => fireEvent.contextMenu(element, { button: 2, clientX: 5, clientY: 5 });

describe('ContextMenu', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('opens on a right click, hands the value to the chosen item and closes', async () => {
        const onClick = vi.fn();
        const onOpenChange = vi.fn();
        render(
            <ContextMenu onOpenChange={onOpenChange}>
                <ContextMenuTrigger>Here</ContextMenuTrigger>
                <ContextMenuContent>
                    <ContextMenuItem onClick={onClick} value="one">
                        Item one
                    </ContextMenuItem>
                </ContextMenuContent>
            </ContextMenu>,
        );
        expect(screen.queryByRole('menu')).toBeNull();
        rightClick(screen.getByText('Here'));
        expect(screen.getByRole('menu')).toHaveStyle({ width: '160px' });
        fireEvent.click(screen.getByRole('menuitem', { name: 'Item one' }));
        expect(onClick).toHaveBeenCalledWith('one');
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
        expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
    });

    it('has links, disabled items, a prefix and a suffix', () => {
        const onClick = vi.fn();
        const link = createRef<HTMLAnchorElement>();
        const menu = createRef<HTMLDivElement>();
        render(
            <ContextMenu>
                <ContextMenuTrigger>Here</ContextMenuTrigger>
                <ContextMenuContent ref={menu} className="mine" width={240}>
                    <ContextMenuItem ref={link} href="/docs" prefix="→" suffix="⌘D" target="_blank">
                        Docs
                    </ContextMenuItem>
                    <ContextMenuItem className="off" disabled onClick={onClick}>
                        Delete
                    </ContextMenuItem>
                </ContextMenuContent>
            </ContextMenu>,
        );
        rightClick(screen.getByText('Here'));
        expect(menu.current).toHaveClass('menu', 'mine');
        expect(menu.current).toHaveStyle({ width: '240px' });
        expect(link.current).toHaveAttribute('href', '/docs');
        expect(link.current).toHaveAttribute('target', '_blank');
        expect(link.current).toHaveTextContent('→Docs⌘D');
        const off = screen.getByRole('menuitem', { name: 'Delete' });
        expect(off).toHaveAttribute('aria-disabled', 'true');
        expect(off).toHaveClass('off');
    });

    it('starts with what the browser offers for the link that was clicked', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
        const message = vi.spyOn(toasts, 'message').mockImplementation(() => {});
        render(
            <ContextMenu>
                <ContextMenuTrigger>
                    <a href="/project">Project</a> and text
                </ContextMenuTrigger>
                <ContextMenuContent>
                    <ContextMenuItem>Rename</ContextMenuItem>
                </ContextMenuContent>
            </ContextMenu>,
        );
        rightClick(screen.getByRole('link', { name: 'Project' }));
        expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
            'Open in New Tab',
            'Copy Link Address',
            'Rename',
        ]);
        expect(screen.getByRole('menuitem', { name: 'Open in New Tab' })).toHaveAttribute('target', '_blank');
        await act(async () => {
            fireEvent.click(screen.getByRole('menuitem', { name: 'Copy Link Address' }));
        });
        expect(writeText).toHaveBeenCalledWith(`${location.origin}/project`);
        expect(message).toHaveBeenCalledWith('Copied');
    });

    it('says so when the address can not be copied, as on a page over http', async () => {
        vi.stubGlobal('navigator', { ...navigator, clipboard: undefined });
        const error = vi.spyOn(toasts, 'error').mockImplementation(() => {});
        render(
            <ContextMenu>
                <ContextMenuTrigger>
                    <a href="/project">Project</a>
                </ContextMenuTrigger>
                <ContextMenuContent />
            </ContextMenu>,
        );
        rightClick(screen.getByRole('link'));
        await act(async () => {
            fireEvent.click(screen.getByRole('menuitem', { name: 'Copy Link Address' }));
        });
        expect(error).toHaveBeenCalledWith('Failed to copy to clipboard');
    });

    it('gives the focus back when it closes, unless an item has opened something that has it by then', async () => {
        const field = createRef<HTMLInputElement>();
        for (const onClick of [undefined, () => setTimeout(() => field.current?.focus())]) {
            const { unmount } = render(
                <>
                    <ContextMenu>
                        <ContextMenuTrigger>
                            <button>Row</button>
                        </ContextMenuTrigger>
                        <ContextMenuContent>
                            <ContextMenuItem onClick={onClick}>Rename</ContextMenuItem>
                        </ContextMenuContent>
                    </ContextMenu>
                    <input ref={field} />
                </>,
            );
            const row = screen.getByRole('button');
            act(() => row.focus());
            rightClick(row);
            expect(screen.getByRole('menu')).toHaveFocus();
            fireEvent.click(screen.getByRole('menuitem'));
            await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
            expect(onClick ? field.current : row).toHaveFocus();
            unmount();
        }
    });

    it('offers nothing for a link when the click lands beside it', () => {
        render(
            <ContextMenu>
                <ContextMenuTrigger>
                    <a href="/project">Project</a> and text
                </ContextMenuTrigger>
                <ContextMenuContent>
                    <ContextMenuItem>Rename</ContextMenuItem>
                </ContextMenuContent>
            </ContextMenu>,
        );
        rightClick(screen.getByText(/and text/));
        expect(screen.getAllByRole('menuitem')).toHaveLength(1);
    });

    it('leaves the second of two quick right clicks to the browser', () => {
        const ref = createRef<HTMLSpanElement>();
        const onContextMenu = vi.fn();
        render(
            <ContextMenu>
                <ContextMenuTrigger ref={ref} onContextMenu={onContextMenu}>
                    Here
                </ContextMenuTrigger>
                <ContextMenuContent>
                    <ContextMenuItem>One</ContextMenuItem>
                </ContextMenuContent>
            </ContextMenu>,
        );
        // fireEvent says whether the browser may go on: ours stops the first one, not the second.
        expect(rightClick(ref.current as HTMLElement)).toBe(false);
        expect(rightClick(ref.current as HTMLElement)).toBe(true);
        expect(onContextMenu).toHaveBeenCalledOnce();
    });
});
