import { readFileSync } from 'node:fs';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { DisabledContext } from '../../utils/disabled-context';
import { Radio } from './Radio';

describe('Radio', () => {
    // ── Rendering ──

    it('renders a radio input', () => {
        render(<Radio />);
        const input = screen.getByRole('radio');
        expect(input).toBeInTheDocument();
        expect(input).toHaveAttribute('type', 'radio');
    });

    it('hides the input visually via oxobz-sr-only class', () => {
        const { container } = render(<Radio />);
        const input = container.querySelector('input');
        expect(input?.className).toContain('oxobz-sr-only');
        expect(input?.className).toContain('input');
    });

    it('wraps the input in a span with the check class', () => {
        const { container } = render(<Radio />);
        const wrapper = container.firstChild as HTMLElement;
        expect(wrapper.tagName).toBe('SPAN');
        expect(wrapper.className).toContain('check');
        expect(wrapper).toHaveAttribute('data-slot', 'radio');
    });

    it('adds a zero-width space only with alignRadioToText', () => {
        const { container, rerender } = render(<Radio />);
        expect(container.textContent).toBe('');
        rerender(<Radio alignRadioToText />);
        expect(container.textContent).toBe('\u200B');
    });

    it('renders the visual icon span with aria-hidden="true"', () => {
        const { container } = render(<Radio />);
        const icon = container.querySelector('[aria-hidden="true"]');
        expect(icon).toBeInTheDocument();
        expect(icon?.className).toContain('icon');
    });

    // ── Checked state ──

    it('respects defaultChecked prop', () => {
        render(<Radio defaultChecked />);
        expect(screen.getByRole('radio')).toBeChecked();
    });

    it('respects checked prop', () => {
        render(<Radio checked onChange={() => { }} />);
        expect(screen.getByRole('radio')).toBeChecked();
    });

    it('fires onChange when clicked', () => {
        const onChange = vi.fn();
        render(<Radio onChange={onChange} />);
        fireEvent.click(screen.getByRole('radio'));
        expect(onChange).toHaveBeenCalledTimes(1);
    });

    it('is picked by a click on its circle without a label too, where Geist does nothing', () => {
        const onChange = vi.fn();
        const { container } = render(<Radio aria-label="Pro" onChange={onChange} />);
        fireEvent.click(container.querySelector('.icon')!);
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('radio')).toBeChecked();
        expect(screen.getByRole('radio')).toHaveFocus();
    });

    it('leaves a click on its circle to the label around it', () => {
        const onClick = vi.fn();
        const { container } = render(
            <label>
                Pro <Radio onClick={onClick} />
            </label>,
        );
        fireEvent.click(container.querySelector('.icon')!);
        expect(onClick).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('radio')).toBeChecked();
    });

    it('ignores a click on its circle while disabled', () => {
        const { container } = render(<Radio aria-label="Pro" disabled />);
        fireEvent.click(container.querySelector('.icon')!);
        expect(screen.getByRole('radio')).not.toBeChecked();
    });

    it('keeps the hidden input beside its circle while focused, or the page jumps from inside a scrolled box', () => {
        const css = readFileSync('src/components/Radio/Radio.module.css', 'utf8');
        expect(css).toMatch(/\.check:focus-within \{\s+position: relative/);
    });

    // ── Disabled state ──

    it('applies disabled attribute to the input', () => {
        render(<Radio disabled />);
        expect(screen.getByRole('radio')).toBeDisabled();
    });

    it('applies disabled CSS class to the wrapper span', () => {
        const { container } = render(<Radio disabled />);
        const wrapper = container.firstChild as HTMLElement;
        expect(wrapper.className).toContain('disabled');
    });

    it('does not apply disabled class when not disabled', () => {
        const { container } = render(<Radio />);
        const wrapper = container.firstChild as HTMLElement;
        expect(wrapper.className).not.toContain('disabled');
    });

    it('is disabled by a disabled fieldset around it, whatever its own prop says', () => {
        const { container } = render(
            <DisabledContext.Provider value>
                <Radio disabled={false} />
            </DisabledContext.Provider>,
        );
        expect(screen.getByRole('radio')).toBeDisabled();
        expect(container.firstChild).toHaveClass('disabled');
    });

    it('carries the literal "group" class its hover rule keys on, unless disabled', () => {
        const { container, rerender } = render(<Radio />);
        const wrapper = container.firstChild as HTMLElement;
        expect(wrapper).toHaveClass('group');
        rerender(<Radio disabled />);
        expect(wrapper).not.toHaveClass('group');
    });

    // ── className ──

    it('merges custom className onto the wrapper span', () => {
        const { container } = render(<Radio className="my-radio" />);
        const wrapper = container.firstChild as HTMLElement;
        expect(wrapper.className).toContain('my-radio');
        expect(wrapper.className).toContain('check');
    });

    it('adds iconClassName to the drawn circle', () => {
        const { container } = render(<Radio iconClassName="my-icon" />);
        expect(container.querySelector('[aria-hidden="true"]')).toHaveClass('icon', 'my-icon');
    });

    it('adds inputClassName to the input', () => {
        render(<Radio inputClassName="my-input" />);
        expect(screen.getByRole('radio')).toHaveClass('input', 'my-input');
    });

    // ── Ref forwarding ──

    it('forwards ref to the input element', () => {
        const ref = vi.fn();
        render(<Radio ref={ref} />);
        expect(ref).toHaveBeenCalledWith(expect.any(HTMLInputElement));
    });

    // ── Prop forwarding ──

    it('forwards additional HTML input attributes', () => {
        render(<Radio name="plan" value="pro" />);
        const input = screen.getByRole('radio');
        expect(input).toHaveAttribute('name', 'plan');
        expect(input).toHaveAttribute('value', 'pro');
    });

    it('sends what it shows after a form was reset, as React 19 does after every action', () => {
        const page = (plan: string) => (
            <form data-testid="form">
                {['hobby', 'pro'].map((value) => (
                    <Radio checked={plan === value} key={value} name="plan" onChange={() => {}} value={value} />
                ))}
            </form>
        );
        const { rerender } = render(page('hobby'));
        rerender(page('pro'));
        const form = screen.getByTestId<HTMLFormElement>('form');
        form.reset();
        expect(new FormData(form).get('plan')).toBe('pro');
    });

    // ── Display name ──

    it('has displayName "Radio"', () => {
        expect(Radio.displayName).toBe('Radio');
    });
});
