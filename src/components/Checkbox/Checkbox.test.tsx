import { createRef, type ChangeEvent } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { DisabledContext } from '../../utils/disabled-context';
import { Checkbox } from './Checkbox';

describe('Checkbox', () => {
    // ── Rendering ──

    it('renders as an inline-flex label with checkbox input', () => {
        render(<Checkbox>Accept terms</Checkbox>);
        const input = screen.getByRole('checkbox');
        expect(input).toBeInTheDocument();
        expect(input).toHaveAttribute('type', 'checkbox');
    });

    it('renders children as label text', () => {
        render(<Checkbox>My label</Checkbox>);
        expect(screen.getByText('My label')).toBeInTheDocument();
    });

    it('shows the number 0 as well, which Geist leaves out', () => {
        render(<Checkbox>{0}</Checkbox>);
        expect(screen.getByRole('checkbox', { name: /0/ })).toBeInTheDocument();
    });

    it('without children, renders the control only: no text span, no zero-width space', () => {
        const { container } = render(<Checkbox />);
        expect(container.querySelector('input[type="checkbox"]')).toBeInTheDocument();
        expect(container.querySelector('label')?.children).toHaveLength(1);
        expect(container.textContent).toBe('');
    });

    it('generates an automatic id for the input', () => {
        render(<Checkbox>Test</Checkbox>);
        const input = screen.getByRole('checkbox');
        expect(input.id).toContain('checkbox-');
    });

    it('uses provided id when given', () => {
        render(<Checkbox id="custom-id">Test</Checkbox>);
        const input = screen.getByRole('checkbox');
        expect(input.id).toBe('custom-id');
    });

    it('links label to input via htmlFor', () => {
        render(<Checkbox id="linked">Linked</Checkbox>);
        const label = screen.getByText('Linked').closest('label');
        expect(label).toHaveAttribute('for', 'linked');
    });

    it('sets data-version attribute', () => {
        const { container } = render(<Checkbox>Test</Checkbox>);
        const label = container.querySelector('label');
        expect(label).toHaveAttribute('data-version', 'v1');
    });

    // ── Checked state ──

    it('respects checked prop', () => {
        render(<Checkbox checked onChange={() => { }}>Checked</Checkbox>);
        const input = screen.getByRole('checkbox');
        expect(input).toBeChecked();
    });

    it('respects defaultChecked prop', () => {
        render(<Checkbox defaultChecked>Default Checked</Checkbox>);
        const input = screen.getByRole('checkbox');
        expect(input).toBeChecked();
    });

    it('fires onChange when clicked', () => {
        const onChange = vi.fn();
        render(<Checkbox onChange={onChange}>Click me</Checkbox>);
        const input = screen.getByRole('checkbox');
        fireEvent.click(input);
        expect(onChange).toHaveBeenCalledTimes(1);
    });

    it('sends what it shows after a form was reset, as React 19 does after every action', () => {
        const page = (checked: boolean) => (
            <form data-testid="form">
                <Checkbox checked={checked} name="terms" onChange={() => {}} />
            </form>
        );
        const { rerender } = render(page(false));
        rerender(page(true));
        const form = screen.getByTestId<HTMLFormElement>('form');
        form.reset();
        expect(new FormData(form).get('terms')).toBe('on');
    });

    // ── Disabled state ──

    it('applies disabled attribute to input', () => {
        render(<Checkbox disabled>Disabled</Checkbox>);
        const input = screen.getByRole('checkbox');
        expect(input).toBeDisabled();
    });

    it('applies disabled CSS class to container label', () => {
        const { container } = render(<Checkbox disabled>Disabled</Checkbox>);
        const label = container.querySelector('label');
        expect(label?.className).toMatch(/disabled/);
    });

    it('a disabled fieldset around it disables the input, not the look of the label', () => {
        const { container } = render(
            <DisabledContext.Provider value>
                <Checkbox disabled={false}>Inside</Checkbox>
            </DisabledContext.Provider>,
        );
        expect(screen.getByRole('checkbox')).toBeDisabled();
        expect(container.querySelector('label')?.className).not.toMatch(/disabled/);
    });

    // ── Indeterminate state ──

    it('applies indeterminate class to icon when indeterminate prop is true', () => {
        const { container } = render(<Checkbox indeterminate>Indeterminate</Checkbox>);
        const icon = container.querySelector('[aria-hidden="true"]');
        expect(icon?.className).toContain('indeterminate');
    });

    it('does not apply indeterminate class when prop is false', () => {
        const { container } = render(<Checkbox>Normal</Checkbox>);
        const icon = container.querySelector('[aria-hidden="true"]');
        expect(icon?.className).not.toContain('indeterminate');
    });

    it('sets the indeterminate property of the input and follows the prop', () => {
        const { rerender } = render(<Checkbox indeterminate>Mixed</Checkbox>);
        const input = screen.getByRole('checkbox');
        expect(input).toBePartiallyChecked();

        rerender(<Checkbox>Mixed</Checkbox>);
        expect(input).not.toBePartiallyChecked();
    });

    it('stays indeterminate after a click', async () => {
        // jsdom does not clear the property on a click the way browsers do
        const clearLikeABrowser = vi.fn((event: ChangeEvent<HTMLInputElement>) => {
            event.currentTarget.indeterminate = false;
        });
        render(
            <Checkbox indeterminate onChange={clearLikeABrowser}>
                Mixed
            </Checkbox>,
        );
        const input = screen.getByRole('checkbox');
        fireEvent.click(input);
        expect(clearLikeABrowser).toHaveBeenCalledTimes(1);
        await Promise.resolve();
        expect(input).toBePartiallyChecked();
    });

    // ── Inverted state ──

    it('applies inverted class to icon when inverted prop is true', () => {
        const { container } = render(<Checkbox inverted>Inverted</Checkbox>);
        const icon = container.querySelector('[aria-hidden="true"]');
        expect(icon?.className).toContain('inverted');
    });

    it('does not apply inverted class when prop is false', () => {
        const { container } = render(<Checkbox>Normal</Checkbox>);
        const icon = container.querySelector('[aria-hidden="true"]');
        expect(icon?.className).not.toContain('inverted');
    });

    // ── FullWidth ──

    it('applies fullWidth CSS class when fullWidth prop is true', () => {
        const { container } = render(<Checkbox fullWidth>Full</Checkbox>);
        const label = container.querySelector('label');
        expect(label?.className).toMatch(/fullWidth/);
    });

    // ── Label text ──

    it('a label text sits above the checkbox, which then is a span', () => {
        const { container } = render(<Checkbox label="plan">Pro</Checkbox>);
        const input = screen.getByRole('checkbox', { name: /plan.*Pro/ });
        const labels = container.querySelectorAll('label');
        expect(labels).toHaveLength(1);
        expect(labels[0]).toHaveAttribute('for', input.id);
        expect(labels[0].firstElementChild).toHaveTextContent('plan');
        expect(labels[0].lastElementChild?.tagName).toBe('SPAN');
    });

    it('textOverflow={false} clips the label', () => {
        const { rerender } = render(<Checkbox>Long</Checkbox>);
        expect(screen.getByText('Long')).not.toHaveAttribute('style');
        rerender(<Checkbox textOverflow={false}>Long</Checkbox>);
        expect(screen.getByText('Long')).toHaveStyle({ overflow: 'hidden' });
    });

    // ── Inside a label of your own ──

    it('label={false} renders a span instead of a label', () => {
        const { container } = render(<Checkbox label={false} />);
        const root = container.firstElementChild;
        expect(root?.tagName).toBe('SPAN');
        expect(root).not.toHaveAttribute('for');
        expect(root).toHaveAttribute('data-version', 'v1');
    });

    // ── SR-only input ──

    it('applies oxobz-sr-only class to the input', () => {
        const { container } = render(<Checkbox>SR</Checkbox>);
        const input = container.querySelector('input');
        expect(input?.className).toContain('oxobz-sr-only');
    });

    // ── SVG icon ──

    it('renders SVG inside the icon span', () => {
        const { container } = render(<Checkbox>With SVG</Checkbox>);
        const svg = container.querySelector('[aria-hidden="true"] svg');
        expect(svg).toBeInTheDocument();
        expect(svg).toHaveAttribute('viewBox', '0 0 20 20');
    });

    it('renders checkmark path and indeterminate line in SVG', () => {
        const { container } = render(<Checkbox>Check</Checkbox>);
        const path = container.querySelector('[aria-hidden="true"] svg path');
        const line = container.querySelector('[aria-hidden="true"] svg line');
        expect(path).toBeInTheDocument();
        expect(line).toBeInTheDocument();
    });

    // ── Ref forwarding ──

    it('forwards ref to the input element', () => {
        const ref = vi.fn();
        render(<Checkbox ref={ref}>Ref</Checkbox>);
        expect(ref).toHaveBeenCalledWith(expect.any(HTMLInputElement));
    });

    it('fills a ref object with the input element', () => {
        const ref = createRef<HTMLInputElement>();
        render(<Checkbox ref={ref}>Ref</Checkbox>);
        expect(ref.current).toBe(screen.getByRole('checkbox'));
    });

    // ── Prop forwarding ──

    it('forwards additional HTML input attributes', () => {
        render(<Checkbox name="terms" value="yes">Terms</Checkbox>);
        const input = screen.getByRole('checkbox');
        expect(input).toHaveAttribute('name', 'terms');
        expect(input).toHaveAttribute('value', 'yes');
    });

    it('passes className to the container label', () => {
        const { container } = render(<Checkbox className="custom">Custom</Checkbox>);
        const label = container.querySelector('label');
        expect(label?.className).toContain('custom');
    });

    it('passes style to the container and iconClassName to the drawn square', () => {
        const { container } = render(
            <Checkbox iconClassName="my-icon" style={{ marginTop: 4 }}>
                Custom
            </Checkbox>,
        );
        expect(container.querySelector('label')).toHaveStyle({ marginTop: '4px' });
        expect(screen.getByRole('checkbox')).not.toHaveAttribute('style');
        expect(container.querySelector('[aria-hidden="true"]')?.className).toContain('my-icon');
    });

    it('passes containerClassName to the container and labelClassName to the text', () => {
        const { container } = render(
            <Checkbox className="mine" containerClassName="my-container" labelClassName="my-text">
                Custom
            </Checkbox>,
        );
        expect(container.querySelector('label')).toHaveClass('mine', 'my-container');
        expect(screen.getByText('Custom')).toHaveClass('my-text');
    });

    // ── Display name ──

    it('has displayName "Checkbox"', () => {
        expect(Checkbox.displayName).toBe('Checkbox');
    });

    // ── Combined states ──

    it('can be disabled + checked + indeterminate simultaneously', () => {
        const { container } = render(
            <Checkbox checked disabled indeterminate onChange={() => { }}>
                All states
            </Checkbox>,
        );
        const input = screen.getByRole('checkbox');
        expect(input).toBeChecked();
        expect(input).toBePartiallyChecked();
        expect(input).toBeDisabled();
        const icon = container.querySelector('[aria-hidden="true"]');
        expect(icon?.className).toContain('indeterminate');
    });

    // ── Accessibility ──

    it('renders icon span with aria-hidden="true"', () => {
        const { container } = render(<Checkbox>A11y</Checkbox>);
        const icon = container.querySelector('[aria-hidden="true"]');
        expect(icon).toBeInTheDocument();
    });

    it('renders with a zero-width space in the check span', () => {
        const { container } = render(<Checkbox>ZWS</Checkbox>);
        const checkSpan = container.querySelector('label > span:first-child');
        expect(checkSpan?.textContent).toContain('\u200B');
    });
});
