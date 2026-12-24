import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { createRef, type ComponentProps } from 'react';
import { Tabs, type TabItem } from './Tabs';

const FRUIT_TABS: TabItem[] = [
    { title: 'Apple', value: 'apple' },
    { title: 'Orange', value: 'orange' },
    { title: 'Mango', value: 'mango' },
];

function renderTabs(props: Partial<ComponentProps<typeof Tabs>> = {}) {
    const setSelected = vi.fn();
    const utils = render(
        <Tabs
            selected="apple"
            setSelected={setSelected}
            tabs={FRUIT_TABS}
            {...props}
        />,
    );
    return { setSelected, ...utils };
}

describe('Tabs', () => {
    // ── Rendering ──

    it('renders a tablist with data-oxobz-tabs, role, orientation and version', () => {
        const { container } = renderTabs();
        const tablist = container.querySelector('[data-oxobz-tabs]');
        expect(tablist).toBeInTheDocument();
        expect(tablist).toHaveAttribute('role', 'tablist');
        expect(tablist).toHaveAttribute('aria-orientation', 'horizontal');
        expect(tablist).toHaveAttribute('data-version', 'v1');
        expect(tablist?.className).toContain('tabs');
    });

    it('defaults to the primary variant', () => {
        const { container } = renderTabs();
        expect(container.querySelector('[data-oxobz-tabs]')).toHaveAttribute(
            'data-variant',
            'primary',
        );
    });

    it('renders one button per tab with role, type and value', () => {
        renderTabs();
        const tabs = screen.getAllByRole('tab');
        expect(tabs).toHaveLength(3);
        tabs.forEach((tab) => {
            expect(tab).toHaveAttribute('type', 'button');
            expect(tab).toHaveAttribute('data-oxobz-tab');
            expect(tab).toHaveAttribute('data-show-focus-ring', 'true');
        });
        expect(tabs[0]).toHaveAttribute('value', 'apple');
    });

    it('renders every tab title', () => {
        renderTabs();
        expect(screen.getByText('Apple')).toBeInTheDocument();
        expect(screen.getByText('Orange')).toBeInTheDocument();
        expect(screen.getByText('Mango')).toBeInTheDocument();
    });

    it('points at the panel it is given, and at nothing otherwise', () => {
        renderTabs({
            tabs: [
                { title: 'Apple', value: 'apple', id: 'apple-tab', panelId: 'apple-panel' },
                { title: 'Orange', value: 'orange' },
            ],
        });
        const [apple, orange] = screen.getAllByRole('tab');
        expect(apple.id).toBe('apple-tab');
        expect(apple).toHaveAttribute('aria-controls', 'apple-panel');
        expect(orange.id).not.toBe('');
        expect(orange).not.toHaveAttribute('aria-controls');
    });

    it('passes other attributes of a tab on to its button', () => {
        renderTabs({ tabs: [{ title: '1', value: 'one', 'aria-label': 'One', className: 'mine' }], tabClassName: 'every' });
        const tab = screen.getByRole('tab', { name: 'One' });
        expect(tab.className.split(' ')).toEqual([expect.stringContaining('tab'), 'every', 'mine']);
    });

    it('allows a custom data-version', () => {
        const { container } = renderTabs({ 'data-version': 'v2' });
        expect(container.querySelector('[data-oxobz-tabs]')).toHaveAttribute(
            'data-version',
            'v2',
        );
    });

    // ── Selection state (roving tabindex) ──

    it('marks the selected tab and applies roving tabindex', () => {
        renderTabs({ selected: 'orange' });
        const [apple, orange, mango] = screen.getAllByRole('tab');
        expect(orange).toHaveAttribute('aria-selected', 'true');
        expect(apple).toHaveAttribute('aria-selected', 'false');
        expect(mango).toHaveAttribute('aria-selected', 'false');
        expect(orange).toHaveAttribute('tabindex', '0');
        expect(apple).toHaveAttribute('tabindex', '-1');
        expect(mango).toHaveAttribute('tabindex', '-1');
    });

    it.each([
        ['none is selected', '', FRUIT_TABS],
        ['the selected one is disabled', 'mango', FRUIT_TABS.map((tab) => ({ ...tab, disabled: tab.value === 'mango' }))],
    ])('lets the keyboard in at the first usable tab while %s', (_, selected, tabs) => {
        renderTabs({ selected, tabs });
        expect(screen.getAllByRole('tab').map((tab) => tab.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);
    });

    // ── Activation ──

    it('selects a tab as soon as it has the focus, once per click', () => {
        const { setSelected } = renderTabs();
        const orange = screen.getByText('Orange');
        fireEvent.mouseDown(orange);
        act(() => orange.focus());
        fireEvent.click(orange, { detail: 1 });
        expect(setSelected.mock.calls).toEqual([['orange']]);
    });

    it('selects the tab that kept the focus while another one got selected', () => {
        const { setSelected } = renderTabs({ selected: 'apple' });
        const orange = screen.getByText('Orange');
        act(() => orange.focus());
        setSelected.mockClear();
        fireEvent.mouseDown(orange);
        fireEvent.click(orange, { detail: 1 });
        expect(setSelected.mock.calls).toEqual([['orange']]);
        // Enter and Space come as a click without a press
        fireEvent.click(orange);
        expect(setSelected).toHaveBeenCalledTimes(2);
    });

    it('selects on a click in a browser that gives buttons no focus', () => {
        const { setSelected } = renderTabs();
        const orange = screen.getByText('Orange');
        fireEvent.mouseDown(orange);
        fireEvent.click(orange, { detail: 1 });
        expect(setSelected.mock.calls).toEqual([['orange']]);
    });

    it("runs a tab's own click handler as well", () => {
        const onClick = vi.fn();
        const { setSelected } = renderTabs({
            tabs: [{ title: 'Apple', value: 'apple' }, { title: 'Orange', value: 'orange', onClick }],
        });
        fireEvent.click(screen.getByText('Orange'));
        expect(onClick).toHaveBeenCalledTimes(1);
        expect(setSelected.mock.calls).toEqual([['orange']]);
    });

    it('keeps track of the selected tab itself without `selected`', () => {
        const setSelected = vi.fn();
        render(<Tabs setSelected={setSelected} tabs={FRUIT_TABS} />);
        const [apple, orange] = screen.getAllByRole('tab');
        expect(apple).toHaveAttribute('aria-selected', 'true');
        act(() => orange.focus());
        expect(orange).toHaveAttribute('aria-selected', 'true');
        expect(setSelected).toHaveBeenCalledWith('orange');
    });

    // ── Variant ──

    it('reflects the secondary variant on the tablist', () => {
        const { container } = renderTabs({ variant: 'secondary' });
        expect(container.querySelector('[data-oxobz-tabs]')).toHaveAttribute(
            'data-variant',
            'secondary',
        );
    });

    it('leaves the line below the row out with border={false}', () => {
        const { container } = renderTabs({ border: false });
        expect(container.querySelector('[data-oxobz-tabs]')?.className).toContain('borderless');
    });

    // ── Disabled (all) ──

    it('disables every tab when disabled is set', () => {
        renderTabs({ disabled: true });
        screen.getAllByRole('tab').forEach((tab) => {
            expect(tab).toBeDisabled();
        });
    });

    it('does not fire setSelected when a disabled tab is clicked', () => {
        const { setSelected } = renderTabs({ disabled: true });
        fireEvent.click(screen.getByText('Orange'));
        expect(setSelected).not.toHaveBeenCalled();
    });

    // ── Disabled (specific) ──

    it('disables only the tabs flagged disabled', () => {
        renderTabs({
            tabs: [
                { title: 'Apple', value: 'apple' },
                { title: 'Orange', value: 'orange' },
                { title: 'Mango', value: 'mango', disabled: true },
            ],
        });
        const [apple, orange, mango] = screen.getAllByRole('tab');
        expect(apple).not.toBeDisabled();
        expect(orange).not.toBeDisabled();
        expect(mango).toBeDisabled();
    });

    // ── Tooltip ──

    it('wraps a tab that has a tooltip in a tooltip trigger', () => {
        const { container } = renderTabs({
            tabs: [
                { title: 'Apple', value: 'apple' },
                {
                    title: 'Mango',
                    value: 'mango',
                    disabled: true,
                    tooltip: 'Mangos are not allowed',
                },
            ],
        });
        const trigger = container.querySelector('[data-testid="legacy/tooltip-trigger"]');
        expect(trigger).toBeInTheDocument();
        expect(trigger?.querySelector('button[value="mango"]')).toBeInTheDocument();
    });

    it('shows the tooltip below the tab', async () => {
        const { container } = renderTabs({ tabs: [{ title: 'Mango', value: 'mango', tooltip: 'Sweet' }] });
        const trigger = container.querySelector('[data-testid="legacy/tooltip-trigger"]');
        if (trigger) fireEvent.pointerEnter(trigger);
        expect((await screen.findByRole('tooltip')).className).toContain('bottom');
    });

    it('does not wrap tabs without a tooltip', () => {
        const { container } = renderTabs();
        expect(container.querySelector('[data-testid="legacy/tooltip-trigger"]')).toBeNull();
    });

    // ── Icons ──

    it('renders an icon inside the tabIcon slot', () => {
        const { container } = renderTabs({
            tabs: [
                {
                    title: 'GitHub',
                    value: 'github',
                    icon: <svg data-testid="gh-icon" />,
                },
            ],
        });
        expect(screen.getByTestId('gh-icon')).toBeInTheDocument();
        const iconSlot = container.querySelector('[class*="tabIcon"]');
        expect(iconSlot).toBeInTheDocument();
        expect(iconSlot?.querySelector('svg')).toBeInTheDocument();
    });

    // ── Keyboard navigation ──

    it('selects the neighbour at once on ArrowRight and ArrowLeft', () => {
        const { setSelected } = renderTabs({ selected: undefined });
        const [apple, orange] = screen.getAllByRole('tab');
        act(() => apple.focus());
        fireEvent.keyDown(apple, { key: 'ArrowRight' });
        expect(document.activeElement).toBe(orange);
        fireEvent.keyDown(orange, { key: 'ArrowLeft' });
        expect(document.activeElement).toBe(apple);
        expect(setSelected.mock.calls).toEqual([['apple'], ['orange'], ['apple']]);
    });

    it('stops at both ends of the row, and leaves the key to the browser there', () => {
        renderTabs();
        const [apple] = screen.getAllByRole('tab');
        act(() => apple.focus());
        expect(fireEvent.keyDown(apple, { key: 'ArrowLeft' })).toBe(true);
        expect(document.activeElement).toBe(apple);
        expect(fireEvent.keyDown(apple, { key: 'ArrowRight' })).toBe(false);
    });

    it("leaves the browser's Back shortcut alone", () => {
        const { setSelected } = renderTabs({ selected: 'orange' });
        const orange = screen.getByText('Orange');
        act(() => orange.focus());
        expect(fireEvent.keyDown(orange, { key: 'ArrowLeft', altKey: true })).toBe(true);
        expect(fireEvent.keyDown(orange, { key: 'ArrowLeft', metaKey: true })).toBe(true);
        expect(setSelected.mock.calls).toEqual([['orange']]);
    });

    it('hides the focus ring while the arrow keys are used, until the focus leaves', () => {
        renderTabs();
        const [apple, orange] = screen.getAllByRole('tab');
        act(() => apple.focus());
        expect(apple).toHaveAttribute('data-show-focus-ring', 'true');
        fireEvent.keyDown(apple, { key: 'ArrowRight' });
        expect(orange).toHaveAttribute('data-show-focus-ring', 'false');
        act(() => orange.blur());
        expect(orange).toHaveAttribute('data-show-focus-ring', 'true');
    });

    it('brings the tab into sight that an arrow key goes to', async () => {
        const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {});
        renderTabs();
        const [apple, orange] = screen.getAllByRole('tab');
        act(() => apple.focus());
        fireEvent.keyDown(apple, { key: 'ArrowRight' });
        await waitFor(() => expect(scrollIntoView.mock.contexts).toContain(orange));
        scrollIntoView.mockRestore();
    });

    it('skips disabled tabs during arrow navigation', () => {
        renderTabs({
            tabs: [
                { title: 'Apple', value: 'apple' },
                { title: 'Orange', value: 'orange', disabled: true },
                { title: 'Mango', value: 'mango' },
            ],
        });
        const tabs = screen.getAllByRole('tab');
        const [apple] = tabs;
        const mango = tabs[tabs.length - 1];
        act(() => apple.focus());
        fireEvent.keyDown(apple, { key: 'ArrowRight' });
        expect(document.activeElement).toBe(mango);
    });

    // ── Custom className / prop forwarding ──

    it('appends a custom className on the tablist', () => {
        const { container } = renderTabs({ className: 'custom-row' });
        const tablist = container.querySelector('[data-oxobz-tabs]');
        expect(tablist?.className).toContain('tabs');
        expect(tablist?.className).toContain('custom-row');
    });

    it('forwards extra HTML attributes (aria-label)', () => {
        const { container } = renderTabs({ 'aria-label': 'Sections' });
        expect(container.querySelector('[data-oxobz-tabs]')).toHaveAttribute(
            'aria-label',
            'Sections',
        );
    });

    // ── Ref forwarding ──

    it('forwards ref to the tablist div', () => {
        const ref = createRef<HTMLDivElement>();
        render(
            <Tabs
                ref={ref}
                selected="apple"
                setSelected={vi.fn()}
                tabs={FRUIT_TABS}
            />,
        );
        expect(ref.current).toBeInstanceOf(HTMLDivElement);
        expect(ref.current).toHaveAttribute('data-oxobz-tabs');
    });

    // ── displayName ──

    it('has the correct displayName', () => {
        expect(Tabs.displayName).toBe('Tabs');
    });
});
