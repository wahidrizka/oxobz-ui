import { useState } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import {
    CommandMenu,
    CommandMenuDivider,
    CommandMenuGroup,
    CommandMenuInput,
    CommandMenuItem,
    CommandMenuList,
} from './CommandMenu';

/** The menu of the docs, in small. */
function Harness({ onPick = () => {}, stay = false }: { onPick?: (value: string) => void; stay?: boolean }) {
    const [open, setOpen] = useState(true);
    return (
        <CommandMenu description="Test description" open={open} setOpen={setOpen}>
            <CommandMenuInput placeholder="Search..." />
            <CommandMenuList>
                <CommandMenuGroup heading="Foundations">
                    <CommandMenuItem callback={onPick} closeOnCallback={!stay} prefix={<svg data-testid="icon" />}>
                        Introduction
                    </CommandMenuItem>
                    <CommandMenuItem callback={onPick} closeOnCallback={!stay}>
                        Colors
                    </CommandMenuItem>
                </CommandMenuGroup>
                <CommandMenuGroup heading="Components">
                    <CommandMenuItem callback={onPick} suffix={<p>New</p>}>
                        Badge
                    </CommandMenuItem>
                    <CommandMenuItem callback={onPick}>Button</CommandMenuItem>
                </CommandMenuGroup>
            </CommandMenuList>
        </CommandMenu>
    );
}

const field = () => screen.getByPlaceholderText('Search...');
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const labels = () => screen.getAllByRole('option').map((option) => option.textContent);
const gone = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

/** Makes `(max-width: 600px)` match, the way a phone does. */
function onPhone() {
    vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query === '(max-width: 600px)',
        addEventListener: () => {},
        removeEventListener: () => {},
    }));
}

describe('CommandMenu', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('gives the focus back to what opened it, unless a callback has put it somewhere', async () => {
        const page = (open: boolean, callback = () => {}) => (
            <>
                <button>Opener</button>
                <input aria-label="Elsewhere" />
                <CommandMenu open={open} setOpen={setOpen}>
                    <CommandMenuInput autoFocus placeholder="Search..." />
                    <CommandMenuList>
                        <CommandMenuItem callback={callback}>Go</CommandMenuItem>
                    </CommandMenuList>
                </CommandMenu>
            </>
        );
        const setOpen = vi.fn();
        const { rerender } = render(page(false));
        screen.getByText('Opener').focus();
        rerender(page(true));
        expect(field()).toHaveFocus();
        fireEvent.keyDown(field(), { key: 'Escape' });
        expect(setOpen).toHaveBeenLastCalledWith(false);
        rerender(page(false));
        await waitFor(() => expect(screen.getByText('Opener')).toHaveFocus());

        rerender(page(true, () => screen.getByLabelText('Elsewhere').focus()));
        fireEvent.click(screen.getByRole('option'));
        rerender(page(false));
        await gone();
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(screen.getByLabelText('Elsewhere')).toHaveFocus();
    });

    it('is a named and described dialog with the cmdk markers', () => {
        render(<Harness />);
        const dialog = screen.getByRole('dialog', { name: 'Command Menu' });
        expect(dialog).toHaveAttribute('cmdk-dialog');
        expect(dialog).toHaveAttribute('oxobz-dialog');
        expect(dialog).toHaveAccessibleDescription('Test description');
    });

    it('shows headings, items, prefix and suffix', () => {
        render(<Harness />);
        expect(screen.getByText('Foundations')).toBeInTheDocument();
        expect(screen.getByText('Components')).toBeInTheDocument();
        expect(labels()).toEqual(['Introduction', 'Colors', 'BadgeNew', 'Button']);
        expect(screen.getByTestId('icon').parentElement).toHaveClass('itemPrefix');
        expect(screen.getByText('New').parentElement).toHaveClass('itemSuffix');
    });

    it('has its parts under its own name as well', () => {
        expect(CommandMenu.Input).toBe(CommandMenuInput);
        expect(CommandMenu.List).toBe(CommandMenuList);
        expect(CommandMenu.Group).toBe(CommandMenuGroup);
        expect(CommandMenu.Item).toBe(CommandMenuItem);
        expect(CommandMenu.Divider).toBe(CommandMenuDivider);
    });

    it('filters the items by what is typed', () => {
        render(<Harness />);
        type('badg');
        expect(labels()).toEqual(['BadgeNew']);
    });

    it('puts the group with the best match first, and keeps the items in their own order', () => {
        const items = (...names: string[]) =>
            names.map((name) => (
                <CommandMenuItem callback={() => {}} key={name}>
                    {name}
                </CommandMenuItem>
            ));
        render(
            <CommandMenu open setOpen={() => {}}>
                <CommandMenuInput placeholder="Search..." />
                <CommandMenuList>
                    <CommandMenuGroup heading="Icons">{items('Eye')}</CommandMenuGroup>
                    <CommandMenuGroup heading="Brands">{items('Turbo')}</CommandMenuGroup>
                    <CommandMenuGroup heading="Components">{items('Checkbox', 'Code Block', 'Badge')}</CommandMenuGroup>
                </CommandMenuList>
            </CommandMenu>,
        );
        const headings = () => [...document.querySelectorAll('[cmdk-group-heading]')].map((heading) => heading.textContent);
        type('b');
        expect(labels()).toEqual(['Checkbox', 'Code Block', 'Badge', 'Turbo']);
        // The one without a match stays where it is, out of sight.
        expect(headings()).toEqual(['Icons', 'Components', 'Brands']);
        expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Checkbox');
        type('');
        expect(labels()).toEqual(['Eye', 'Turbo', 'Checkbox', 'Code Block', 'Badge']);
    });

    it('puts everything back as it was written once the field is empty again', () => {
        const item = (name: string, disabled = false) => (
            <CommandMenuItem callback={() => {}} disabled={disabled}>
                {name}
            </CommandMenuItem>
        );
        render(
            <CommandMenu open setOpen={() => {}}>
                <CommandMenuInput placeholder="Search..." />
                <CommandMenuList>
                    {item('Toggle theme')}
                    <CommandMenuDivider />
                    <CommandMenuGroup heading="One">
                        {item('Beta')}
                        {item('Bravo', true)}
                        {item('Badge')}
                    </CommandMenuGroup>
                    <CommandMenuDivider />
                    <CommandMenuGroup heading="Two">{item('Turbo')}</CommandMenuGroup>
                    {item('Last')}
                </CommandMenuList>
            </CommandMenu>,
        );
        const order = () =>
            [...document.querySelectorAll('[cmdk-item], [cmdk-separator], [cmdk-group-heading]')].map(
                (part) => part.textContent || '---',
            );
        const written = ['Toggle theme', '---', 'One', 'Beta', 'Bravo', 'Badge', '---', 'Two', 'Turbo', 'Last'];
        expect(order()).toEqual(written);
        for (const typed of [['b', 'ba'], ['t', 'tu', 't'], ['zzz']]) {
            typed.forEach(type);
            expect(order()).not.toEqual(written);
            type('');
            expect(order()).toEqual(written);
            expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Toggle theme');
        }
    });

    it('finds items that come in while something is typed', () => {
        const menu = (names: string[]) => (
            <CommandMenu open setOpen={() => {}}>
                <CommandMenuInput placeholder="Search..." />
                <CommandMenuList>
                    {names.map((name) => (
                        <CommandMenuItem callback={() => {}} key={name}>
                            <b>{name}</b>
                        </CommandMenuItem>
                    ))}
                </CommandMenuList>
            </CommandMenu>
        );
        const { rerender } = render(menu(['Alpha']));
        type('bet');
        expect(screen.queryByRole('option')).not.toBeInTheDocument();
        rerender(menu(['Alpha', 'Beta']));
        expect(screen.getByRole('option')).toHaveTextContent('Beta');
    });

    it('quotes the query when nothing matches', async () => {
        render(<Harness />);
        type('zzzq');
        const query = await screen.findByText('"zzzq"');
        expect(query).toHaveClass('emptyQuery');
        expect(query.closest('p')).toHaveTextContent('No results found for "zzzq".');
    });

    it('forgets the query when it is closed', async () => {
        const menu = (open: boolean) => (
            <CommandMenu open={open} setOpen={() => {}}>
                <CommandMenuInput placeholder="Search..." />
                <CommandMenuList>
                    <CommandMenuGroup heading="Brands">
                        <CommandMenuItem callback={() => {}}>Turbo</CommandMenuItem>
                    </CommandMenuGroup>
                    <CommandMenuGroup heading="Components">
                        <CommandMenuItem callback={() => {}}>Badge</CommandMenuItem>
                    </CommandMenuGroup>
                </CommandMenuList>
            </CommandMenu>
        );
        const { rerender } = render(menu(true));
        type('badge');
        rerender(menu(false));
        await gone();
        rerender(menu(true));
        expect(field()).toHaveValue('');
        expect(labels()).toEqual(['Turbo', 'Badge']);
        expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Turbo');
    });

    it('calls back and closes when an item is picked, unless told to stay', async () => {
        const onPick = vi.fn();
        const { unmount } = render(<Harness onPick={onPick} stay />);
        fireEvent.click(screen.getByText('Colors'));
        expect(onPick).toHaveBeenCalledExactlyOnceWith('Colors');
        expect(screen.getByRole('dialog')).toHaveAttribute('data-state', 'open');
        unmount();
        render(<Harness onPick={onPick} />);
        fireEvent.keyDown(field(), { key: 'End' });
        fireEvent.keyDown(field(), { key: 'Enter' });
        expect(onPick).toHaveBeenLastCalledWith('Button');
        await gone();
    });

    it('closes with the Esc button', async () => {
        render(<Harness />);
        fireEvent.click(screen.getByRole('button', { name: 'Esc' }));
        await gone();
    });

    it('draws a divider only while nothing is typed', () => {
        render(
            <CommandMenu open setOpen={() => {}}>
                <CommandMenuInput placeholder="Search..." />
                <CommandMenuList>
                    <CommandMenuItem callback={() => {}}>Item 1</CommandMenuItem>
                    <CommandMenuDivider />
                    <CommandMenuItem callback={() => {}}>Item 2</CommandMenuItem>
                </CommandMenuList>
            </CommandMenu>,
        );
        expect(screen.getByRole('separator')).toHaveClass('divider');
        type('item');
        expect(screen.queryByRole('separator')).toBeNull();
    });

    it('is a bottom drawer on a phone, with the same items', async () => {
        onPhone();
        const onPick = vi.fn();
        render(<Harness onPick={onPick} />);
        const drawer = screen.getByRole('dialog', { name: 'Command Menu' });
        expect(drawer).toHaveAttribute('data-drawer-content');
        expect(drawer).not.toHaveAttribute('cmdk-dialog');
        expect(drawer.style.height).toBe('80vh');
        fireEvent.click(screen.getByText('Colors'));
        expect(onPick).toHaveBeenCalledWith('Colors');
        await gone();
    });

    it('renders nothing while closed', () => {
        render(<CommandMenu open={false} setOpen={() => {}} />);
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
});
