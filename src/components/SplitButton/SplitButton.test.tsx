import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRef, type ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ButtonLink } from '../Button';
import { SplitButton, SplitButtonMenuItem } from './SplitButton';

function renderSplitButton(props: Partial<ComponentProps<typeof SplitButton>> = {}) {
    const onRedeploy = vi.fn();
    const result = render(
        <SplitButton
            menuButtonLabel="Select save method"
            menuItems={
                <>
                    <SplitButtonMenuItem description="Save changes" title="Save" />
                    <SplitButtonMenuItem
                        description="Save changes and create a new production deployment"
                        menuItemProps={{ onClick: onRedeploy }}
                        title="Save + Redeploy"
                    />
                </>
            }
            {...props}
        >
            Save
        </SplitButton>,
    );
    return { ...result, onRedeploy };
}

const toggle = () => screen.getByRole('button', { name: 'Select save method' });
const primary = () => screen.getByRole('button', { name: 'Save' });
const openMenu = () => fireEvent.click(toggle());

afterEach(() => {
    vi.restoreAllMocks();
});

describe('SplitButton', () => {
    it('puts a button and the toggle of a menu next to each other', () => {
        const { container } = renderSplitButton();
        expect(container.firstElementChild?.children).toHaveLength(2);
        expect(primary().className).toContain('primary');
        expect(toggle().className).toContain('toggle');
        expect(toggle()).toHaveAttribute('aria-haspopup', 'true');
        expect(toggle()).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it('calls the onClick of the main button', () => {
        const onClick = vi.fn();
        renderSplitButton({ buttonProps: { onClick } });
        fireEvent.click(primary());
        expect(onClick).toHaveBeenCalledOnce();
        expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it('opens the menu with the toggle, and ties the two together', () => {
        renderSplitButton({ menuProps: { width: 264, className: 'mine' } });
        openMenu();
        const menu = screen.getByRole('menu');
        expect(toggle()).toHaveAttribute('aria-expanded', 'true');
        expect(toggle().getAttribute('aria-controls')).toBe(menu.id);
        expect(menu.getAttribute('aria-labelledby')).toBe(toggle().id);
        expect(menu).toHaveStyle({ width: '264px' });
        expect(menu.className).toContain('mine');
        expect(screen.getAllByRole('menuitem')).toHaveLength(2);
    });

    it('closes after an item was used', async () => {
        const { onRedeploy } = renderSplitButton();
        openMenu();
        fireEvent.click(screen.getByText('Save + Redeploy'));
        expect(onRedeploy).toHaveBeenCalledOnce();
        expect(toggle()).toHaveAttribute('aria-expanded', 'false');
        await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    });

    it('closes on Escape and gives the focus back to the toggle', async () => {
        renderSplitButton();
        openMenu();
        fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
        await waitFor(() => expect(toggle()).toHaveFocus());
        expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    });

    // ── Look ──

    it('gives both buttons the size and the variant', () => {
        renderSplitButton({ buttonProps: { size: 'large', variant: 'secondary' } });
        for (const button of [primary(), toggle()]) {
            expect(button.className).toContain('large');
            expect(button.className).toContain('secondary');
        }
    });

    it('colors the line between the buttons after the variant', () => {
        const { container, rerender } = render(<SplitButton menuButtonLabel="More">Save</SplitButton>);
        const root = container.firstElementChild as HTMLElement;
        expect(root.style.getPropertyValue('--divider-color')).toBe('var(--ds-gray-alpha-900)');
        rerender(
            <SplitButton buttonProps={{ variant: 'secondary' }} menuButtonLabel="More">
                Save
            </SplitButton>,
        );
        expect(root.style.getPropertyValue('--divider-color')).toBe('var(--ds-gray-300)');
    });

    it('disables both buttons, with disabled or through buttonProps', () => {
        const { unmount } = renderSplitButton({ disabled: true });
        expect(primary()).toBeDisabled();
        expect(toggle()).toBeDisabled();
        unmount();
        renderSplitButton({ buttonProps: { disabled: true } });
        expect(primary()).toBeDisabled();
        expect(toggle()).toBeDisabled();
    });

    // ── Main button as a link ──

    it('turns the main button into a link with ButtonLink', () => {
        renderSplitButton({ Component: ButtonLink, buttonProps: { href: '/new', tab: true } });
        const link = screen.getByRole('link', { name: 'Save' });
        expect(link).toHaveAttribute('href', '/new');
        expect(link).toHaveAttribute('target', '_blank');
        expect(link.className).toContain('primary');
        openMenu();
        expect(screen.getByRole('menu')).toBeInTheDocument();
    });

    // ── The place of the menu ──

    it('moves the menu back by the width of the main button', () => {
        vi.spyOn(HTMLButtonElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 72, 36));
        renderSplitButton();
        openMenu();
        const menu = screen.getByRole('menu');
        expect(menu.className).toContain('alignStart');
        expect(menu.style.getPropertyValue('--split-button-menu-offset')).toBe('-72px');
        expect(menu.parentElement?.getAttribute('data-popper-placement')).toMatch(/-start$/);
    });

    it('renders where there is no ResizeObserver, as in a test of the page', () => {
        vi.stubGlobal('ResizeObserver', undefined);
        renderSplitButton();
        expect(primary()).toBeInTheDocument();
        vi.unstubAllGlobals();
    });

    it('lines the menu up with the toggle for bottom-end', () => {
        renderSplitButton({ menuAlignment: 'bottom-end' });
        openMenu();
        const menu = screen.getByRole('menu');
        expect(menu.className).not.toContain('alignStart');
        expect(menu.style.getPropertyValue('--split-button-menu-offset')).toBe('0');
        expect(menu.parentElement?.getAttribute('data-popper-placement')).toMatch(/-end$/);
    });

    // ── className / ref ──

    it('takes a className, a style and a ref', () => {
        const ref = createRef<HTMLDivElement>();
        const { container } = render(
            <SplitButton ref={ref} className="mine" menuButtonLabel="More" style={{ margin: 4 }}>
                Save
            </SplitButton>,
        );
        expect(ref.current).toBe(container.firstElementChild);
        expect(ref.current?.className).toMatch(/ mine$/);
        expect(ref.current).toHaveStyle({ margin: '4px' });
    });

    it('has the correct displayName', () => {
        expect(SplitButton.displayName).toBe('SplitButton');
    });
});

describe('SplitButtonMenuItem', () => {
    it('shows an icon, a title and a line that explains it', () => {
        renderSplitButton({
            menuItems: (
                <SplitButtonMenuItem
                    description="Save changes"
                    descriptionClassName="mine"
                    icon={<svg data-testid="icon" />}
                    title="Save"
                />
            ),
        });
        openMenu();
        const item = screen.getByRole('menuitem');
        expect(item).toHaveStyle({ height: 'fit-content', padding: '8px' });
        expect(screen.getByTestId('icon').parentElement).toHaveTextContent(/^Save$/);
        expect(screen.getByText('Save changes').className).toContain('mine');
    });

    it('leaves out the line without a description', () => {
        renderSplitButton({ menuItems: <SplitButtonMenuItem title="Save" /> });
        openMenu();
        expect(screen.getByRole('menuitem').textContent).toBe('Save');
        expect(screen.getByRole('menuitem').querySelector('.description')).toBeNull();
    });

    it('does nothing while it is disabled', () => {
        const onClick = vi.fn();
        renderSplitButton({
            menuItems: <SplitButtonMenuItem menuItemProps={{ disabled: true, onClick }} title="Save" />,
        });
        openMenu();
        fireEvent.click(screen.getByRole('menuitem'));
        expect(onClick).not.toHaveBeenCalled();
        expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    });

    it('forwards ref to the underlying menu item', () => {
        const ref = createRef<HTMLLIElement>();
        renderSplitButton({ menuItems: <SplitButtonMenuItem ref={ref} title="Save" /> });
        openMenu();
        expect(ref.current).toBe(screen.getByRole('menuitem'));
    });

    it('has the correct displayName', () => {
        expect(SplitButtonMenuItem.displayName).toBe('SplitButtonMenuItem');
    });
});
