import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { createRef } from 'react';
import { DisabledContext } from '../../utils/disabled-context';
import { Toggle, type ToggleColor, type ToggleProps } from './Toggle';

/** Renders a toggle and returns its parts. */
function setup(props: Partial<ToggleProps> = {}) {
    const { container } = render(<Toggle aria-label="Firewall" checked={false} {...props} />);
    const label = container.querySelector('label')!;
    const input = container.querySelector('input')!;
    const track = input.nextElementSibling!;
    return { label, input, track, thumb: track.firstElementChild! };
}

describe('Toggle', () => {
    // ── DOM ──

    it('renders label > input + track > thumb, without a component marker, like production', () => {
        const { label, input, track, thumb } = setup();
        expect(label.getAttributeNames()).toEqual(['data-version', 'aria-label', 'class']);
        expect(label).toHaveAttribute('data-version', 'v1');
        expect([...label.children].map((child) => child.tagName)).toEqual(['INPUT', 'SPAN']);
        expect(input).toHaveAttribute('type', 'checkbox');
        expect(input.className).toContain('oxobz-sr-only');
        expect(track.className).toBe('track');
        expect(thumb.tagName).toBe('DIV');
        expect(thumb.className).toBe('thumb');
        expect(thumb).toBeEmptyDOMElement();
    });

    it('takes its name from the label', () => {
        const { label, input } = setup();
        expect(label).toHaveAttribute('aria-label', 'Firewall');
        expect(input).not.toHaveAttribute('aria-label');
        expect(screen.getByRole('checkbox', { name: 'Firewall' })).toBe(input);
    });

    it('puts the text in a span before the checkbox', () => {
        const { label } = setup({ children: 'Enable Firewall' });
        expect(label.firstElementChild?.tagName).toBe('SPAN');
        expect(label.firstElementChild).toHaveTextContent('Enable Firewall');
    });

    it('has no span without a text, but one for the number 0, which Geist leaves out', () => {
        expect(setup({ children: '' }).label.firstElementChild?.tagName).toBe('INPUT');
        expect(setup({ children: 0 }).label.firstElementChild).toHaveTextContent('0');
    });

    // ── States and looks ──

    it('shows whether it is on', () => {
        const { input, track, thumb } = setup({ checked: true });
        expect(input).toBeChecked();
        expect(track.className).toContain('checked');
        expect(thumb.className).toContain('checked');
    });

    it('shows that it is disabled', () => {
        const { input, track, thumb } = setup({ disabled: true });
        expect(input).toBeDisabled();
        expect(track.className).toContain('disabled');
        expect(thumb.className).toContain('disabled');
    });

    it('is disabled inside a disabled Fieldset, whatever its own prop says', () => {
        render(
            <DisabledContext.Provider value>
                <Toggle checked={false} disabled={false}>
                    Firewall
                </Toggle>
            </DisabledContext.Provider>,
        );
        expect(screen.getByRole('checkbox')).toBeDisabled();
    });

    it.each(['medium', 'large'] as const)('has a class for the size %s', (size) => {
        expect(setup({ size }).label.className).toContain(size);
    });

    it('is small by default', () => {
        expect(setup().label.className).toBe(setup({ size: 'small' }).label.className);
    });

    it.each<[ToggleColor, string, string, string, string]>([
        ['amber', 'amber-700', 'gray-100', 'amber-100', 'amber-1000'],
        ['amber-inverted', 'gray-100', 'amber-700', 'gray-100', 'amber-1000'],
        ['amber-track-only', 'amber-700', 'gray-100', 'black', 'black'],
        ['red', 'red-600', 'gray-100', 'red-100', 'red-1000'],
    ])('colors the track and the icon %s', (color, off, on, icon, iconInLight) => {
        const { style } = setup({ color }).label;
        expect(style.getPropertyValue('--unchecked-bg-color-override')).toBe(`var(--ds-${off})`);
        expect(style.getPropertyValue('--checked-bg-color-override')).toBe(`var(--ds-${on})`);
        expect(style.getPropertyValue('--thumb-fg-color-override')).toBe(`var(--ds-${icon})`);
        expect(style.getPropertyValue('--thumb-light-fg-color-override')).toBe(`var(--ds-${iconInLight})`);
    });

    it('keeps the colors next to a style of its own', () => {
        const { label } = setup({ color: 'amber', style: { maxWidth: '80px' } });
        expect(label).toHaveStyle({ maxWidth: '80px' });
        expect(label.style.getPropertyValue('--unchecked-bg-color-override')).toBe('var(--ds-amber-700)');
    });

    it('shows the icon of the current state, hidden from screen readers', () => {
        const icon = { checked: <svg data-testid="on" />, unchecked: <svg data-testid="off" /> };
        const { thumb } = setup({ icon });
        expect(thumb.firstElementChild).toHaveAttribute('aria-hidden', 'true');
        expect(screen.getByTestId('off')).toBeInTheDocument();
        expect(screen.queryByTestId('on')).not.toBeInTheDocument();
        setup({ icon, checked: true });
        expect(screen.getByTestId('on')).toBeInTheDocument();
    });

    it('puts the switch first when asked to', () => {
        expect(setup().label.className).not.toContain('switchFirst');
        expect(setup({ direction: 'switch-first' }).label.className).toContain('switchFirst');
    });

    it('writes the label in title case unless told otherwise', () => {
        expect(setup().label.className).toContain('titleCasing');
        expect(setup({ labelCasing: 'normal' }).label.className).not.toContain('titleCasing');
    });

    it('takes away the margin of the track', () => {
        expect(setup({ noMargin: true }).track.className).toContain('noMargin');
    });

    // ── Changes ──

    it.each([true, false])('reports the new state when it was %s', (checked) => {
        const onChange = vi.fn();
        const { input } = setup({ checked, onChange });
        fireEvent.click(input);
        expect(onChange).toHaveBeenCalledExactlyOnceWith(!checked);
    });

    it('changes on Enter, which a checkbox does not do by itself', () => {
        const onChange = vi.fn();
        const onKeyDown = vi.fn();
        const { input } = setup({ onChange, onKeyDown });
        fireEvent.keyDown(input, { key: 'a' });
        expect(onChange).not.toHaveBeenCalled();
        fireEvent.keyDown(input, { key: 'Enter' });
        expect(onChange).toHaveBeenCalledExactlyOnceWith(true);
        expect(onKeyDown).toHaveBeenCalledTimes(2);
    });

    it('does not send the form around it with Enter, which Geist does', () => {
        const press = (props: Partial<ToggleProps>) => fireEvent.keyDown(setup(props).input, { key: 'Enter' });
        expect(press({ onChange: () => {} })).toBe(false);
        // Without onChange it is an ordinary checkbox.
        expect(press({})).toBe(true);
    });

    it('reports nothing while it is disabled', () => {
        const onChange = vi.fn();
        const { input } = setup({ disabled: true, onChange });
        fireEvent.click(input);
        fireEvent.keyDown(input, { key: 'Enter' });
        expect(onChange).not.toHaveBeenCalled();
    });

    it.each([
        [undefined, 2],
        [true, 0],
    ])('with stopPropagation %s the elements around it hear of %i changes', (stopPropagation, times) => {
        const heard = vi.fn();
        render(
            <div onChange={heard} onKeyDown={heard}>
                <Toggle checked={false} onChange={() => {}} stopPropagation={stopPropagation}>
                    Firewall
                </Toggle>
            </div>,
        );
        fireEvent.click(screen.getByRole('checkbox'));
        fireEvent.keyDown(screen.getByRole('checkbox'), { key: 'Enter' });
        expect(heard).toHaveBeenCalledTimes(times);
    });

    it('does without onChange, and without a warning', () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        fireEvent.click(setup().input);
        expect(error).not.toHaveBeenCalled();
        error.mockRestore();
    });

    // ── Where the props go ──

    it('gives the checkbox its name and its handlers', () => {
        const handlers = { onBlur: vi.fn(), onClick: vi.fn(), onFocus: vi.fn() };
        const { label, input } = setup({ name: 'firewall', ...handlers });
        expect(input).toHaveAttribute('name', 'firewall');
        expect(label).not.toHaveAttribute('name');
        fireEvent.focus(input);
        fireEvent.click(input);
        fireEvent.blur(input);
        Object.values(handlers).forEach((handler) => expect(handler).toHaveBeenCalledTimes(1));
    });

    it('gives the label the id and everything else, like production', () => {
        const { label, input } = setup({ id: 'firewall', title: 'Firewall', className: 'custom' });
        expect(label).toHaveAttribute('id', 'firewall');
        expect(input).toHaveAttribute('id', 'firewall-input');
        expect(label).toHaveAttribute('title', 'Firewall');
        expect(label.className).toMatch(/^wrapper .* custom$|^wrapper custom$/);
    });

    it('passes inputProps on to the checkbox', () => {
        const { input } = setup({ id: 'a', inputProps: { id: 'b', className: 'custom', required: true } });
        expect(input).toHaveAttribute('id', 'b');
        expect(input).toBeRequired();
        expect(input.className).toBe('oxobz-sr-only input custom');
    });

    it('derives the test id of the checkbox from its own', () => {
        expect(setup().input).toHaveAttribute('data-testid', 'toggle/input');
        const { label, input } = setup({ 'data-testid': 'firewall' });
        expect(label).toHaveAttribute('data-testid', 'firewall');
        expect(input).toHaveAttribute('data-testid', 'firewall/input');
    });

    it('forwards the ref to the checkbox', () => {
        const ref = createRef<HTMLInputElement>();
        render(<Toggle aria-label="Firewall" checked={false} ref={ref} />);
        expect(ref.current).toBe(screen.getByRole('checkbox'));
    });

    it('has a displayName', () => {
        expect(Toggle.displayName).toBe('Toggle');
    });

    it('sends what it shows after a form was reset, as React 19 does after every action', () => {
        const page = (checked: boolean) => (
            <form data-testid="form">
                <Toggle aria-label="News" checked={checked} name="news" onChange={() => {}} />
            </form>
        );
        const { rerender } = render(page(false));
        rerender(page(true));
        const form = screen.getByTestId<HTMLFormElement>('form');
        form.reset();
        expect(new FormData(form).get('news')).toBe('on');
    });
});
