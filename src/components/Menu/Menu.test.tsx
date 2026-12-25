import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRef, useRef, type ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DialogContext } from '../../utils/dialog-context';
import {
    Menu,
    MenuButton,
    MenuContainer,
    MenuDivider,
    MenuItem,
    MenuItemLocked,
    MenuLink,
    MenuSection,
} from './Menu';

type ContainerProps = Omit<ComponentProps<typeof MenuContainer>, 'children'>;

/** Five items, of which the third one is disabled. */
function renderMenu(props: ContainerProps = {}, menuProps: ComponentProps<typeof Menu> = {}) {
    const onSelect = vi.fn();
    const result = render(
        <MenuContainer {...props}>
            <MenuButton>Actions</MenuButton>
            <Menu {...menuProps}>
                <MenuItem onClick={() => onSelect('One')}>One</MenuItem>
                <MenuItem onClick={() => onSelect('Two')}>Two</MenuItem>
                <MenuItem disabled onClick={() => onSelect('Three')}>
                    Three
                </MenuItem>
                <MenuItem href="https://vercel.com">Test for Link</MenuItem>
                <MenuItem type="error">Delete</MenuItem>
            </Menu>
        </MenuContainer>,
    );
    return { ...result, onSelect };
}

const trigger = () => screen.getByRole('button');
const menu = () => screen.getByRole('menu');
const popper = () => menu().parentElement as HTMLElement;
const selected = () => document.querySelector('[data-selected]')?.textContent;
const press = (key: string, element: Element = menu()) => fireEvent.keyDown(element, { key });

/** Opens or closes the menu the way a finger or a screen reader does. */
const click = () => fireEvent.click(trigger());

const nextFrame = () => act(() => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))));

/** Answers the media queries of a phone, or of a visitor who wants less motion. */
const stubMedia = (matching: string) =>
    vi.stubGlobal('matchMedia', (media: string) => ({
        matches: media.includes(matching),
        media,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    }));

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('Menu', () => {
    // ── The trigger ──

    it('ties the trigger and the menu together', () => {
        renderMenu();
        const button = screen.getByRole('button', { name: 'Actions' });
        expect(button).toHaveAttribute('data-oxobz-button');
        expect(button).toHaveAttribute('data-oxobz-menu-button');
        expect(button).toHaveAttribute('aria-haspopup', 'true');
        expect(button).toHaveAttribute('aria-expanded', 'false');
        click();
        expect(button).toHaveAttribute('aria-expanded', 'true');
        expect(button).toHaveAttribute('data-is-open', 'true');
        expect(button.getAttribute('aria-controls')).toBe(menu().id);
        expect(menu().getAttribute('aria-labelledby')).toBe(button.id);
    });

    it('takes the ids from the container', () => {
        renderMenu({ id: 'row' });
        click();
        expect(menu()).toHaveAttribute('id', 'row');
        expect(trigger()).toHaveAttribute('id', 'row-button');
    });

    it('keeps an id of its own', () => {
        render(
            <MenuContainer>
                <MenuButton id="mine">Actions</MenuButton>
                <Menu />
            </MenuContainer>,
        );
        click();
        expect(trigger()).toHaveAttribute('id', 'mine');
        expect(menu()).toHaveAccessibleName('Actions');
    });

    it('does not send the form around it', () => {
        renderMenu();
        expect(trigger()).toHaveAttribute('type', 'button');
    });

    it('is called "Menu" when it only holds an icon', () => {
        const { rerender } = render(
            <MenuContainer>
                <MenuButton>
                    <svg />
                </MenuButton>
            </MenuContainer>,
        );
        expect(screen.getByRole('button', { name: 'Menu' })).toBeInTheDocument();
        rerender(
            <MenuContainer>
                <MenuButton aria-label="Row actions">
                    <svg />
                </MenuButton>
            </MenuContainer>,
        );
        expect(screen.getByRole('button', { name: 'Row actions' })).toBeInTheDocument();
    });

    it('keeps its own text as the name when that is in an element', () => {
        render(
            <MenuContainer>
                <MenuButton type="unstyled">
                    <b>Account</b>
                </MenuButton>
            </MenuContainer>,
        );
        const button = screen.getByRole('button', { name: 'Account' });
        expect(button.className).toContain('unstyled');
        expect(button).toHaveAttribute('data-oxobz-button');
    });

    it('turns its chevron while the menu is open', () => {
        render(
            <MenuContainer>
                <MenuButton showChevron>Actions</MenuButton>
                <Menu />
            </MenuContainer>,
        );
        const chevron = trigger().querySelector('[data-open]');
        expect(chevron).toHaveAttribute('data-open', 'false');
        expect(chevron?.querySelector('svg')).toBeInTheDocument();
        click();
        expect(chevron).toHaveAttribute('data-open', 'true');
    });

    // ── Opening and closing ──

    it('is not in the page until it is opened', () => {
        renderMenu();
        expect(screen.queryByRole('menu')).not.toBeInTheDocument();
        click();
        expect(menu()).toHaveAttribute('data-oxobz-menu');
        expect(menu()).toHaveAttribute('data-version', 'v1');
        expect(popper()).toHaveAttribute('data-phase', 'entered');
        expect(popper().parentElement?.parentElement).toBe(document.body);
    });

    it('opens and closes with the mouse on the way down, and once per click', () => {
        renderMenu();
        const button = trigger();
        const mouse = { button: 0, pointerType: 'mouse' };
        fireEvent.pointerDown(button, mouse);
        expect(button).toHaveAttribute('aria-expanded', 'true');
        fireEvent.click(button, { detail: 1 });
        expect(button).toHaveAttribute('aria-expanded', 'true');
        fireEvent.pointerDown(button, mouse);
        expect(button).toHaveAttribute('aria-expanded', 'false');
        fireEvent.pointerDown(button, { ...mouse, button: 2 });
        expect(button).toHaveAttribute('aria-expanded', 'false');
    });

    it.each(['Enter', ' ', 'ArrowDown', 'ArrowUp'])('opens with %j on the trigger', (key) => {
        renderMenu();
        press(key, trigger());
        expect(menu()).toBeInTheDocument();
    });

    it('calls the onClick of the trigger, which can keep the menu closed', () => {
        const onClick = vi.fn((event) => event.preventDefault());
        render(
            <MenuContainer>
                <MenuButton onClick={onClick}>Actions</MenuButton>
                <Menu />
            </MenuContainer>,
        );
        click();
        fireEvent.pointerDown(trigger(), { button: 0, pointerType: 'mouse' });
        expect(onClick).toHaveBeenCalledTimes(2);
        expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it('opens at once and takes the focus, even when a frame comes before the list', () => {
        vi.spyOn(window, 'requestAnimationFrame').mockImplementation((run) => {
            run(0);
            return 0;
        });
        renderMenu();
        press('Enter', trigger());
        expect(menu()).toHaveFocus();
    });

    it('opens right away with defaultOpen, unless the trigger is hidden', () => {
        const { unmount } = renderMenu({ defaultOpen: true });
        expect(menu()).toBeInTheDocument();
        unmount();
        render(
            <div style={{ display: 'none' }}>
                <MenuContainer defaultOpen>
                    <MenuButton>Actions</MenuButton>
                    <Menu />
                </MenuContainer>
            </div>,
        );
        expect(document.querySelector('[role="menu"]')).toBeNull();
    });

    it('opens under the mouse in hoverMode, and closes a moment after it has left', () => {
        vi.useFakeTimers();
        const { container } = renderMenu({ hoverMode: true, hoverCloseDelay: 80 });
        const area = container.firstElementChild as Element;
        fireEvent.pointerEnter(area, { pointerType: 'mouse' });
        expect(trigger()).toHaveAttribute('aria-expanded', 'true');
        fireEvent.pointerLeave(area, { pointerType: 'mouse' });
        act(() => vi.advanceTimersByTime(79));
        expect(trigger()).toHaveAttribute('aria-expanded', 'true');
        act(() => vi.advanceTimersByTime(1));
        expect(trigger()).toHaveAttribute('aria-expanded', 'false');
        vi.useRealTimers();
    });

    it('opens with the first tap in hoverMode, too', () => {
        const { container } = renderMenu({ hoverMode: true });
        fireEvent.pointerEnter(container.firstElementChild as Element, { pointerType: 'touch' });
        expect(trigger()).toHaveAttribute('aria-expanded', 'false');
        fireEvent.pointerDown(trigger(), { pointerType: 'touch' });
        fireEvent.click(trigger(), { detail: 1 });
        expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    });

    it('fades out before it leaves the page', () => {
        renderMenu();
        click();
        click();
        expect(popper()).toHaveAttribute('data-phase', 'exiting');
        fireEvent.transitionEnd(popper());
        expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it('comes back when it is opened again on its way out', () => {
        renderMenu();
        click();
        click();
        click();
        expect(screen.getAllByRole('menu')).toHaveLength(1);
        expect(popper()).toHaveAttribute('data-phase', 'entered');
    });

    it('leaves at once for a visitor who wants less motion', () => {
        stubMedia('prefers-reduced-motion');
        renderMenu();
        click();
        click();
        expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it('closes with a click that is no mouse, and tells so', async () => {
        const onClose = vi.fn();
        renderMenu({ onClose });
        click();
        fireEvent.pointerDown(trigger(), { pointerType: 'touch' });
        fireEvent.pointerUp(trigger(), { pointerType: 'touch' });
        fireEvent.click(trigger(), { detail: 1 });
        expect(onClose).toHaveBeenLastCalledWith('pointer');
        click();
        await nextFrame();
        // A screen reader clicks without a pointer, and would lose its place with the menu.
        click();
        await nextFrame();
        expect(onClose).toHaveBeenLastCalledWith('keyboard');
        expect(trigger()).toHaveFocus();
    });

    it('closes on Escape and gives the focus back to the trigger', async () => {
        const onClose = vi.fn();
        renderMenu({ onClose });
        click();
        press('Escape');
        await nextFrame();
        expect(trigger()).toHaveFocus();
        expect(onClose).toHaveBeenCalledExactlyOnceWith('keyboard');
    });

    it('keeps Escape from the Drawer or the Modal it is in', () => {
        const onKeyDown = vi.fn();
        render(
            <div onKeyDown={onKeyDown}>
                <MenuContainer>
                    <MenuButton>Actions</MenuButton>
                    <Menu />
                </MenuContainer>
            </div>,
        );
        click();
        press('Escape');
        expect(trigger()).toHaveAttribute('aria-expanded', 'false');
        expect(onKeyDown).not.toHaveBeenCalled();
    });

    it('lets onEscapePressed keep it open', () => {
        renderMenu({ onEscapePressed: (event) => event.preventDefault() });
        click();
        press('Escape');
        expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    });

    it('closes on a click beside it, unless that is switched off', () => {
        const onClose = vi.fn();
        const { unmount } = renderMenu({ onClose });
        click();
        fireEvent.pointerDown(document.body);
        fireEvent.click(document.body);
        expect(trigger()).toHaveAttribute('aria-expanded', 'false');
        expect(onClose).toHaveBeenCalledExactlyOnceWith('pointer');
        unmount();
        renderMenu({ disableInteractOutside: true });
        click();
        fireEvent.pointerDown(document.body);
        fireEvent.click(document.body);
        expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    });

    // ── The keyboard ──

    it('goes through the items with the arrow keys, past the disabled ones', () => {
        renderMenu();
        click();
        expect(selected()).toBeUndefined();
        const seen = ['ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowLeft'].map((key) => {
            press(key);
            return selected();
        });
        expect(seen).toEqual(['One', 'Two', 'Test for Link', 'Two', 'One', 'One']);
        expect(menu().getAttribute('aria-activedescendant')).toBe(screen.getByRole('menuitem', { name: 'One' }).id);
    });

    it('stops at the ends of the list, or goes round with rotate', () => {
        const { unmount } = renderMenu();
        click();
        press('End');
        press('ArrowDown');
        expect(selected()).toBe('Delete');
        press('Home');
        press('ArrowUp');
        expect(selected()).toBe('One');
        unmount();
        renderMenu({ rotate: true });
        click();
        press('ArrowUp');
        expect(selected()).toBe('Delete');
        press('ArrowDown');
        expect(selected()).toBe('One');
    });

    it.each(['Enter', ' '])('uses the selected item with %j and closes', (key) => {
        const { onSelect } = renderMenu();
        click();
        press('ArrowDown');
        press(key);
        expect(onSelect).toHaveBeenCalledExactlyOnceWith('One');
        expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    });

    it('follows the selected link with Enter', () => {
        const onClick = vi.fn((event) => event.preventDefault());
        render(
            <MenuContainer>
                <MenuButton>Actions</MenuButton>
                <Menu>
                    <MenuLink href="/docs" onClick={onClick}>
                        Docs
                    </MenuLink>
                    <MenuItem>Last</MenuItem>
                </Menu>
            </MenuContainer>,
        );
        click();
        press('ArrowDown');
        press('Enter');
        expect(onClick).toHaveBeenCalledOnce();
        press('ArrowDown');
        expect(selected()).toBe('Last');
    });

    it('goes to the item that starts with what is typed', () => {
        vi.useFakeTimers();
        renderMenu();
        click();
        press('t');
        expect(selected()).toBe('Two');
        press('e');
        expect(selected()).toBe('Test for Link');
        act(() => vi.advanceTimersByTime(1000));
        press('o');
        expect(selected()).toBe('One');
        vi.useRealTimers();
    });

    it.each([
        [true, 'Edit name'],
        [false, undefined],
    ])('finds an item by its value, with enableTypeahead={%s}', (enableTypeahead, found) => {
        render(
            <MenuContainer enableTypeahead={enableTypeahead}>
                <MenuButton>Actions</MenuButton>
                <Menu>
                    <MenuItem value="rename">
                        <b>Edit name</b>
                    </MenuItem>
                </Menu>
            </MenuContainer>,
        );
        click();
        press('r');
        expect(selected()).toBe(found);
    });

    it('sends typing to a field in the menu, which keeps its own keys', () => {
        render(
            <MenuContainer>
                <MenuButton>Actions</MenuButton>
                <Menu>
                    <li>
                        <input aria-label="Filter" />
                    </li>
                    <MenuItem>One</MenuItem>
                </Menu>
            </MenuContainer>,
        );
        click();
        press('o');
        const field = screen.getByLabelText('Filter');
        expect(field).toHaveFocus();
        press('ArrowDown', field);
        expect(selected()).toBe('One');
        // Space belongs to the field: it is not taken away, and does not use the item.
        expect(press(' ', field)).toBe(true);
        // Neither does Enter while a word is being put together, in Japanese for example.
        fireEvent.keyDown(field, { key: 'Enter', keyCode: 229 });
        expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    });

    it('keeps the Tab key in the menu', () => {
        renderMenu();
        click();
        expect(press('Tab')).toBe(false);
        expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    });

    // ── The items ──

    it('selects the item under the pointer, but not a disabled one', () => {
        renderMenu();
        click();
        fireEvent.pointerMove(screen.getByRole('menuitem', { name: 'Two' }));
        expect(selected()).toBe('Two');
        fireEvent.pointerLeave(screen.getByRole('menuitem', { name: 'Two' }));
        expect(selected()).toBeUndefined();
        fireEvent.pointerMove(screen.getByRole('menuitem', { name: 'Three' }));
        expect(selected()).toBeUndefined();
    });

    it('uses an item on a click and closes, or stays open without closeOnSelect', () => {
        const onClose = vi.fn();
        const { onSelect, unmount } = renderMenu({ onClose });
        click();
        fireEvent.click(screen.getByText('Two'), { detail: 1 });
        expect(onSelect).toHaveBeenCalledExactlyOnceWith('Two');
        expect(onClose).toHaveBeenCalledExactlyOnceWith('pointer');
        unmount();
        renderMenu({ closeOnSelect: false });
        click();
        fireEvent.click(screen.getByText('Two'));
        expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    });

    it('does nothing on a disabled item', () => {
        const { onSelect } = renderMenu();
        click();
        const item = screen.getByRole('menuitem', { name: 'Three' });
        expect(item).toHaveAttribute('aria-disabled', 'true');
        fireEvent.click(item);
        expect(onSelect).not.toHaveBeenCalled();
        expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    });

    it('stays open when an item prevents the default', () => {
        render(
            <MenuContainer>
                <MenuButton>Actions</MenuButton>
                <Menu>
                    <MenuItem onClick={(event) => event.preventDefault()}>One</MenuItem>
                </Menu>
            </MenuContainer>,
        );
        click();
        fireEvent.click(screen.getByText('One'));
        expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    });

    it('hides the icons of an item from a screen reader', () => {
        render(
            <MenuContainer>
                <MenuButton>Actions</MenuButton>
                <Menu>
                    <MenuItem prefix={<i>before</i>} suffix={<i>after</i>} type="error">
                        Delete
                    </MenuItem>
                </Menu>
            </MenuContainer>,
        );
        click();
        const item = screen.getByRole('menuitem', { name: 'Delete' });
        expect(item.className).toContain('error');
        expect(item).toHaveTextContent('beforeDeleteafter');
        expect(screen.getByText('before').parentElement).toHaveAttribute('aria-hidden', 'true');
        expect(screen.getByText('after').parentElement).toHaveAttribute('aria-hidden', 'true');
    });

    it('renders an item with an address as a link in a plain list item', () => {
        render(
            <MenuContainer>
                <MenuButton>Links</MenuButton>
                <Menu>
                    <MenuItem href="/one">One</MenuItem>
                    <MenuItem href="https://vercel.com">Two</MenuItem>
                    <MenuLink external href="/three">
                        Three
                    </MenuLink>
                </Menu>
            </MenuContainer>,
        );
        click();
        const [one, two, three] = screen.getAllByRole('menuitem');
        expect(one.tagName).toBe('A');
        expect(one).toHaveAttribute('href', '/one');
        expect(one).not.toHaveAttribute('target');
        expect(one.parentElement).toHaveAttribute('role', 'none');
        expect(one.parentElement).toHaveAttribute('data-oxobz-menu-link');
        expect(two).toHaveAttribute('target', '_blank');
        expect(two).toHaveAttribute('rel', 'noopener');
        expect(two.querySelector('svg')).toBeNull();
        expect(three).toHaveAttribute('target', '_blank');
        expect(three.querySelector('svg')).toBeInTheDocument();
    });

    it("takes the link component of a router, and doesn't follow a disabled link", () => {
        const RouterLink = vi.fn(({ external, ...props }) => <a data-router="" {...props} />);
        render(
            <MenuContainer>
                <MenuButton>Links</MenuButton>
                <Menu>
                    <MenuItem disabled href="/one" LinkComponent={RouterLink}>
                        One
                    </MenuItem>
                </Menu>
            </MenuContainer>,
        );
        click();
        const link = screen.getByRole('menuitem');
        expect(link).toHaveAttribute('data-router');
        expect(fireEvent.click(link)).toBe(false);
    });

    it('locks an item that takes a permission', () => {
        const onClick = vi.fn();
        render(
            <MenuContainer>
                <MenuButton>Actions</MenuButton>
                <Menu>
                    <MenuItemLocked onClick={onClick}>Delete</MenuItemLocked>
                </Menu>
            </MenuContainer>,
        );
        click();
        const item = screen.getByRole('menuitem', { name: 'Delete' });
        expect(item).toHaveAttribute('aria-disabled', 'true');
        expect(item.querySelector('svg')).toBeInTheDocument();
        fireEvent.click(item);
        expect(onClick).not.toHaveBeenCalled();
    });

    it('puts items that belong together under a heading', () => {
        render(
            <MenuContainer>
                <MenuButton>Actions</MenuButton>
                <Menu>
                    <MenuSection title="Workspace">
                        <MenuItem>One</MenuItem>
                    </MenuSection>
                    <MenuDivider className="mine" />
                    <MenuSection>
                        <MenuItem>Two</MenuItem>
                    </MenuSection>
                </Menu>
            </MenuContainer>,
        );
        click();
        const [group, nameless] = screen.getAllByRole('group');
        expect(group).toHaveAccessibleName('Workspace');
        expect(group).toContainElement(screen.getByText('One'));
        expect(nameless.parentElement?.children).toHaveLength(1);
        expect(screen.getByRole('separator')).toHaveAttribute('data-oxobz-menu-divider');
        expect(screen.getByRole('separator').className).toContain('mine');
    });

    // ── The place of the menu ──

    describe('in a window of 1000 by 600', () => {
        /** A trigger of 100 by 40, and a menu of 200 by 150. */
        const place = (left: number, top: number, position?: ContainerProps['position']) => {
            vi.spyOn(HTMLButtonElement.prototype, 'getBoundingClientRect').mockReturnValue(
                new DOMRect(left, top, 100, 40),
            );
            renderMenu({ position });
            click();
            return [popper().getAttribute('data-popper-placement'), popper().style.transform];
        };

        beforeEach(() => {
            vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200);
            vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(150);
            vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1000);
            vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
            const view = { offsetLeft: 0, offsetTop: 0, width: 1000, height: 600 };
            vi.stubGlobal('visualViewport', Object.assign(new EventTarget(), view));
        });

        it('hangs 10px below the start of the trigger', () => {
            expect(place(300, 200)).toEqual(['bottom-start', 'translate(300px, 250px)']);
        });

        it.each([
            ['bottom', 'translate(250px, 250px)'],
            ['bottom-end', 'translate(200px, 250px)'],
            ['right-start', 'translate(410px, 200px)'],
            ['right', 'translate(410px, 145px)'],
            // These two hang on their other edge, so that they grow away from the trigger.
            ['top-start', 'translate(300px, -410px)'],
            ['left-end', 'translate(-710px, 90px)'],
        ] as const)('opens at %s', (position, transform) => {
            expect(place(300, 200, position)).toEqual([position, transform]);
        });

        it('takes the other side, or the other edge, when there is no room', () => {
            expect(place(850, 500)).toEqual(['top-end', 'translate(750px, -110px)']);
        });

        it('stays in the window where no side has room', () => {
            expect(place(-60, 200, 'bottom')).toEqual(['bottom', 'translate(0px, 250px)']);
        });

        it.each([
            ['bottom-start', 'translate(300px, 32px)'],
            ['top-start', 'translate(300px, -32px)'],
        ] as const)('goes over the trigger when it is too high for %s and for the other side', (position, transform) => {
            vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(560);
            expect(place(300, 250, position)).toEqual([position, transform]);
        });

        it('hangs from its trigger in an element with a transform as well', () => {
            const box = document.body.appendChild(document.createElement('div'));
            box.style.cssText = 'position: static; transform: translate(100px, 50px)';
            vi.spyOn(box, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 50, 800, 500));
            // jsdom knows no offsetParent.
            vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(box);
            vi.spyOn(HTMLButtonElement.prototype, 'getBoundingClientRect').mockReturnValue(
                new DOMRect(300, 200, 100, 40),
            );
            render(
                <MenuContainer>
                    <MenuButton>Actions</MenuButton>
                    <Menu containerRef={{ current: box }}>
                        <MenuItem>One</MenuItem>
                    </Menu>
                </MenuContainer>,
            );
            click();
            expect(popper().style.transform).toBe('translate(200px, 200px)');
            box.remove();
        });

        it('follows the trigger while the page scrolls', async () => {
            place(300, 200);
            vi.spyOn(HTMLButtonElement.prototype, 'getBoundingClientRect').mockReturnValue(
                new DOMRect(300, -80, 100, 40),
            );
            await act(async () => fireEvent.scroll(window));
            expect(popper().style.transform).toBe('translate(300px, -30px)');
            expect(popper()).toHaveAttribute('data-popper-reference-hidden', 'true');
        });
    });

    // ── On a phone ──

    describe('on a phone', () => {
        beforeEach(() => stubMedia('max-width: 600px'));

        it('comes up from the bottom in a drawer', async () => {
            renderMenu({}, { mobileContainerClassName: 'mine' });
            click();
            const drawer = screen.getByRole('dialog', { name: 'Menu' });
            expect(drawer.className).toContain('mine');
            expect(drawer).toContainElement(menu());
            await waitFor(() => expect(menu()).toHaveFocus());
        });

        it('closes after an item was used', async () => {
            const { onSelect } = renderMenu();
            click();
            fireEvent.click(screen.getByText('One'));
            expect(onSelect).toHaveBeenCalledOnce();
            await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        });
    });

    // ── The list ──

    it('takes a width, a height and room around the items', () => {
        const { unmount } = renderMenu();
        click();
        expect(menu()).toHaveStyle({ width: '150px' });
        unmount();
        renderMenu({}, { height: '50vh', variant: 'loose', width: 200 });
        click();
        expect(menu()).toHaveStyle({ maxHeight: '50vh', width: '200px' });
        expect(menu().className).toContain('loose');
    });

    it('renders into another element with containerRef', () => {
        function Page() {
            const ref = useRef<HTMLDivElement>(null);
            return (
                <>
                    <div ref={ref} data-testid="box" />
                    <MenuContainer>
                        <MenuButton>Actions</MenuButton>
                        <Menu className="list" containerRef={ref} portalClassName="around" />
                    </MenuContainer>
                </>
            );
        }
        render(<Page />);
        click();
        expect(screen.getByTestId('box')).toContainElement(menu());
        expect(menu().className).toContain('list');
        expect(popper().className).toContain('around');
    });

    it('renders into the modal Sheet around it, which takes no clicks anywhere else', () => {
        const portalContainer = { current: document.body.appendChild(document.createElement('div')) };
        render(
            <DialogContext.Provider value={{ portalContainer }}>
                <MenuContainer>
                    <MenuButton>Actions</MenuButton>
                    <Menu />
                </MenuContainer>
            </DialogContext.Provider>,
        );
        click();
        expect(portalContainer.current).toContainElement(menu());
        portalContainer.current.remove();
    });

    it('passes on the refs of the trigger, the list, an item and a link', () => {
        const button = createRef<HTMLButtonElement>();
        const list = createRef<HTMLUListElement>();
        const item = createRef<HTMLLIElement>();
        const link = createRef<HTMLAnchorElement>();
        render(
            <MenuContainer>
                <MenuButton ref={button}>Actions</MenuButton>
                <Menu ref={list}>
                    <MenuItem ref={item}>One</MenuItem>
                    <MenuLink ref={link} href="/two">
                        Two
                    </MenuLink>
                </Menu>
            </MenuContainer>,
        );
        click();
        expect(button.current).toBe(trigger());
        expect(list.current).toBe(menu());
        expect(item.current).toBe(screen.getByRole('menuitem', { name: 'One' }));
        expect(link.current).toBe(screen.getByRole('menuitem', { name: 'Two' }));
    });

    it('says which part is used outside of a MenuContainer', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        expect(() => render(<MenuItem>One</MenuItem>)).toThrow('MenuItem must be used within a <MenuContainer>.');
    });

    it('exposes sub-components as compound members', () => {
        expect(Menu.Container).toBe(MenuContainer);
        expect(Menu.Button).toBe(MenuButton);
        expect(Menu.Item).toBe(MenuItem);
        expect(Menu.ItemLocked).toBe(MenuItemLocked);
        expect(Menu.Link).toBe(MenuLink);
        expect(Menu.Section).toBe(MenuSection);
        expect(Menu.Divider).toBe(MenuDivider);
    });

    it('has the expected displayNames', () => {
        expect(Menu.displayName).toBe('Menu');
        expect(MenuContainer.displayName).toBe('MenuContainer');
        expect(MenuButton.displayName).toBe('MenuButton');
        expect(MenuItem.displayName).toBe('MenuItem');
        expect(MenuItemLocked.displayName).toBe('MenuItemLocked');
        expect(MenuLink.displayName).toBe('MenuLink');
        expect(MenuSection.displayName).toBe('MenuSection');
        expect(MenuDivider.displayName).toBe('MenuDivider');
    });
});
