import { readFileSync } from 'node:fs';
import { render, screen, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { createRef } from 'react';
import { Input } from './Input';

describe('Input', () => {
    // ── Rendering ──

    it('renders the DOM structure div[data-oxobz-input-wrapper] > input', () => {
        const { container } = render(<Input aria-labelledby="Demo input" />);
        const wrapper = container.querySelector('[data-oxobz-input-wrapper]');
        expect(wrapper).toBeInTheDocument();
        expect(wrapper).toHaveAttribute('data-version', 'v1');
        expect(wrapper?.className).toContain('container');
        const input = wrapper?.querySelector('input');
        expect(input).toBeInTheDocument();
        expect(input?.className).toContain('input');
        expect(input).toHaveAttribute('data-oxobz-input');
    });

    it('does not wrap the field in a <label> without the label prop', () => {
        const { container } = render(<Input aria-labelledby="Demo input" />);
        expect(container.querySelector('label')).not.toBeInTheDocument();
    });

    it('applies production default attributes to the input', () => {
        render(<Input aria-labelledby="Demo input" />);
        const input = screen.getByRole('textbox');
        expect(input).toHaveAttribute('type', 'text');
        expect(input).toHaveAttribute('autocapitalize', 'none');
        expect(input).toHaveAttribute('autocomplete', 'off');
        expect(input).toHaveAttribute('autocorrect', 'off');
        expect(input).toHaveAttribute('spellcheck', 'false');
        expect(input).toHaveAttribute('aria-invalid', 'false');
    });

    it('keeps those defaults when a wrapper passes them on as undefined', () => {
        render(
            <Input
                aria-labelledby="Demo input"
                autoCapitalize={undefined}
                autoComplete={undefined}
                autoCorrect={undefined}
                spellCheck={undefined}
                type={undefined}
            />,
        );
        const input = screen.getByRole('textbox');
        expect(input).toHaveAttribute('type', 'text');
        expect(input).toHaveAttribute('autocapitalize', 'none');
        expect(input).toHaveAttribute('autocomplete', 'off');
        expect(input).toHaveAttribute('autocorrect', 'off');
        expect(input).toHaveAttribute('spellcheck', 'false');
    });

    it('makes an id of its own, and keeps the one it is given', () => {
        const { rerender } = render(<Input aria-labelledby="Demo input" />);
        expect(screen.getByRole('textbox').id).toMatch(/^input-/);
        rerender(
            <>
                <label htmlFor="my-domain">Domain</label>
                <Input id="my-domain" />
            </>,
        );
        expect(screen.getByLabelText('Domain').id).toBe('my-domain');
        rerender(<Input aria-labelledby="Demo input" explicitId="my-domain" />);
        expect(screen.getByRole('textbox').id).toBe('my-domain');
    });

    it('takes its name from aria-label, then from the title', () => {
        const { rerender } = render(<Input title="Your domain" />);
        expect(screen.getByRole('textbox')).toHaveAttribute('aria-label', 'Your domain');
        rerender(<Input aria-label="Domain" title="Your domain" />);
        expect(screen.getByRole('textbox')).toHaveAttribute('aria-label', 'Domain');
    });

    it('forwards placeholder and native props (Default docs example)', () => {
        render(<Input aria-labelledby="Demo input" placeholder="Default" />);
        const input = screen.getByRole('textbox');
        expect(input).toHaveAttribute('placeholder', 'Default');
        expect(input).toHaveAttribute('aria-labelledby', 'Demo input');
    });

    it('allows overriding the input type', () => {
        const { container } = render(
            <Input aria-label="Search" type="search" />,
        );
        expect(container.querySelector('input')).toHaveAttribute(
            'type',
            'search',
        );
    });

    // ── Sizes ──

    it('applies no size class for the default (medium) size', () => {
        const { container } = render(<Input aria-labelledby="Demo input" />);
        const wrapper = container.querySelector('[data-oxobz-input-wrapper]');
        expect(wrapper?.className).not.toContain('small');
        expect(wrapper?.className).not.toContain('large');
    });

    it('applies the small class on the wrapper', () => {
        const { container } = render(
            <Input aria-labelledby="Demo input" size="small" />,
        );
        const wrapper = container.querySelector('[data-oxobz-input-wrapper]');
        expect(wrapper?.className).toContain('small');
    });

    it('applies the large class on the wrapper', () => {
        const { container } = render(
            <Input aria-labelledby="Demo input" size="large" />,
        );
        const wrapper = container.querySelector('[data-oxobz-input-wrapper]');
        expect(wrapper?.className).toContain('large');
    });

    it('sets --oxobz-icon-size per size, 16px when the size prop is implicit (production quirk)', () => {
        const { container, rerender } = render(
            <Input aria-labelledby="Demo input" />,
        );
        const wrapper = (): HTMLElement | null =>
            container.querySelector('[data-oxobz-input-wrapper]');
        expect(wrapper()?.style.getPropertyValue('--oxobz-icon-size')).toBe(
            '16px',
        );
        rerender(<Input aria-labelledby="Demo input" size="small" />);
        expect(wrapper()?.style.getPropertyValue('--oxobz-icon-size')).toBe(
            '16px',
        );
        rerender(<Input aria-labelledby="Demo input" size="medium" />);
        expect(wrapper()?.style.getPropertyValue('--oxobz-icon-size')).toBe(
            '20px',
        );
        rerender(<Input aria-labelledby="Demo input" size="large" />);
        expect(wrapper()?.style.getPropertyValue('--oxobz-icon-size')).toBe(
            '24px',
        );
    });

    // ── Disabled ──

    it('disables the input', () => {
        render(
            <Input
                aria-labelledby="Demo"
                disabled
                placeholder="Disabled with placeholder"
            />,
        );
        expect(screen.getByRole('textbox')).toBeDisabled();
    });

    it('marks the wrapper data-disabled only while disabled', () => {
        const { container, rerender } = render(<Input aria-labelledby="Demo" disabled />);
        const wrapper = () => container.querySelector('[data-oxobz-input-wrapper]');
        expect(wrapper()).toHaveAttribute('data-disabled', '');
        rerender(<Input aria-labelledby="Demo" />);
        expect(wrapper()).not.toHaveAttribute('data-disabled');
    });

    // ── Error ──

    it('renders the error message with role="alert" wired via aria-describedby', () => {
        const { container } = render(
            <Input
                aria-labelledby="Demo input"
                error="An error message."
                placeholder="long-error@gmail.com"
            />,
        );
        const input = screen.getByRole('textbox');
        const alert = screen.getByRole('alert');
        expect(alert).toHaveTextContent('An error message.');
        expect(alert).toHaveAttribute('data-oxobz-error');
        expect(alert).toHaveAttribute('data-version', 'v1');
        expect(alert.id).toBe(`${input.id}-error`);
        expect(input).toHaveAttribute('aria-describedby', alert.id);
        expect(input).toHaveAttribute('aria-invalid', 'true');
        const wrapper = container.querySelector('[data-oxobz-input-wrapper]');
        expect(wrapper?.className).toContain('error');
        // Stop icon inside the error block
        expect(alert.querySelector('svg')).toBeInTheDocument();
    });

    it('keeps the description of the page, next to that of an error', () => {
        const { rerender } = render(<Input aria-describedby="hint" aria-labelledby="Demo input" />);
        const input = screen.getByRole('textbox');
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(input).toHaveAttribute('aria-describedby', 'hint');
        rerender(<Input aria-describedby="hint" aria-labelledby="Demo input" error="Required." />);
        expect(input).toHaveAttribute('aria-describedby', `hint ${screen.getByRole('alert').id}`);
    });

    it('is invalid when the page says so, which Geist takes back', () => {
        render(<Input aria-invalid aria-label="Domain" />);
        expect(screen.getByRole('textbox')).toBeInvalid();
    });

    it('leaves the message out with showErrorMessage={false}, but stays invalid', () => {
        render(<Input aria-labelledby="Demo input" error="Required." showErrorMessage={false} />);
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(screen.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true');
        expect(screen.getByRole('textbox')).not.toHaveAttribute('aria-describedby');
    });

    it('takes an error with a link', () => {
        render(<Input aria-labelledby="Demo" error={{ message: 'Name taken.', link: '/names' }} />);
        expect(screen.getByRole('alert')).toHaveTextContent('Name taken. Learn More');
        expect(screen.getByRole('link')).toHaveAttribute('href', '/names');
    });

    // ── Label ──

    it('wraps the field in a Label when label is set', () => {
        const { container } = render(
            <Input
                aria-labelledby="Demo input"
                label="Label"
                placeholder="Label"
            />,
        );
        const label = container.querySelector('label');
        expect(label).toBeInTheDocument();
        expect(label).toHaveAttribute('data-version', 'v1');
        const input = screen.getByRole('textbox');
        expect(label).toHaveAttribute('for', input.id);
        const text = label?.querySelector('div');
        expect(text?.className).toContain('capitalize');
        expect(text?.textContent).toBe('Label');
        // wrapper lives inside the label
        expect(
            label?.querySelector('[data-oxobz-input-wrapper]'),
        ).toBeInTheDocument();
    });

    it('passes bypassCasing, wrapperClassName and width to the label', () => {
        const { container } = render(
            <Input bypassCasing error="Required." label="Your name" width={240} wrapperClassName="outer" />,
        );
        const label = container.querySelector('label');
        expect(label).toHaveClass('outer');
        expect(label?.querySelector('div')?.className).not.toContain('capitalize');
        for (const element of [
            label,
            container.querySelector('[data-oxobz-input-wrapper]'),
            screen.getByRole('alert'),
        ]) {
            expect(element).toHaveStyle({ width: '240px' });
        }
    });

    // ── Prefix / suffix ──

    it('renders the prefix in an aria-hidden label after the input (order via CSS)', () => {
        const { container } = render(
            <Input
                aria-labelledby="Demo"
                placeholder="Default"
                prefix={<svg data-testid="prefix-icon" />}
            />,
        );
        const wrapper = container.querySelector('[data-oxobz-input-wrapper]');
        expect(wrapper?.className).toContain('prefix');
        expect(wrapper?.className).not.toContain('suffix');
        const affix = wrapper?.querySelector('[data-oxobz-input-prefix]');
        expect(affix?.tagName).toBe('LABEL');
        expect(affix).toHaveAttribute('aria-hidden', 'true');
        expect(affix).toHaveAttribute(
            'for',
            container.querySelector('input')?.id,
        );
        expect(affix?.className).toContain('affix');
        expect(screen.getByTestId('prefix-icon')).toBeInTheDocument();
        // DOM order: input first, affix second (visual order comes from CSS)
        expect(wrapper?.children[0].tagName).toBe('INPUT');
        expect(wrapper?.children[1]).toBe(affix);
    });

    it('renders the suffix in an aria-hidden label as the last child', () => {
        const { container } = render(
            <Input aria-labelledby="Demo" placeholder="Default" suffix=".com" />,
        );
        const wrapper = container.querySelector('[data-oxobz-input-wrapper]');
        expect(wrapper?.className).toContain('suffix');
        const affix = wrapper?.querySelector('[data-oxobz-input-suffix]');
        expect(affix?.tagName).toBe('LABEL');
        expect(affix?.textContent).toBe('.com');
        expect(wrapper?.lastElementChild).toBe(affix);
    });

    it('renders string prefix and suffix together (https:// + .com docs example)', () => {
        const { container } = render(
            <Input
                aria-labelledby="Demo"
                placeholder="Default"
                prefix="https://"
                suffix=".com"
            />,
        );
        const wrapper = container.querySelector('[data-oxobz-input-wrapper]');
        expect(wrapper?.className).toContain('prefix');
        expect(wrapper?.className).toContain('suffix');
        expect(
            wrapper?.querySelector('[data-oxobz-input-prefix]')?.textContent,
        ).toBe('https://');
        expect(
            wrapper?.querySelector('[data-oxobz-input-suffix]')?.textContent,
        ).toBe('.com');
    });

    it('applies noPrefixStyle / noSuffixStyle when styling is disabled', () => {
        const { container } = render(
            <Input
                aria-labelledby="Demo"
                placeholder="Default"
                prefix={<svg />}
                prefixStyling={false}
                suffix={<svg />}
                suffixStyling={false}
            />,
        );
        const wrapper = container.querySelector('[data-oxobz-input-wrapper]');
        expect(wrapper?.className).toContain('noPrefixStyle');
        expect(wrapper?.className).toContain('noSuffixStyle');
    });

    it('does not apply noPrefixStyle/noSuffixStyle without the matching affix', () => {
        const { container } = render(
            <Input
                aria-labelledby="Demo"
                prefixStyling={false}
                suffixStyling={false}
            />,
        );
        const wrapper = container.querySelector('[data-oxobz-input-wrapper]');
        expect(wrapper?.className).not.toContain('noPrefixStyle');
        expect(wrapper?.className).not.toContain('noSuffixStyle');
    });

    it('renders the suffix node directly when suffixContainer={false}', () => {
        const { container } = render(
            <Input
                aria-labelledby="Demo"
                placeholder="Default"
                prefix="vercel/"
                suffix={<svg data-testid="bare-suffix" />}
                suffixContainer={false}
                suffixStyling={false}
            />,
        );
        const wrapper = container.querySelector('[data-oxobz-input-wrapper]');
        expect(
            wrapper?.querySelector('[data-oxobz-input-suffix]'),
        ).not.toBeInTheDocument();
        // the bare node is the wrapper's last child, still styled positionally
        expect(wrapper?.lastElementChild).toBe(
            screen.getByTestId('bare-suffix'),
        );
        expect(wrapper?.className).toContain('suffix');
    });

    // ── Rounded ──

    it('applies the rounded class (Rounded prefix and suffix docs example)', () => {
        const { container } = render(
            <Input
                aria-labelledby="Demo"
                placeholder="Label example"
                prefix="www."
                rounded
                suffix=".com"
            />,
        );
        const wrapper = container.querySelector('[data-oxobz-input-wrapper]');
        expect(wrapper?.className).toContain('rounded');
    });

    // ── Colours ──

    describe('colours', () => {
        const sheet = document.createElement('style');
        sheet.textContent = readFileSync('src/components/Input/Input.module.css', 'utf8');
        beforeEach(() => document.head.append(sheet));
        afterEach(() => sheet.remove());

        // `fieldtext` is black on black where .dark-theme is set without color-scheme.
        it('takes the colour of the text from the theme, not from the browser', () => {
            render(<Input aria-label="Demo" />);
            expect(getComputedStyle(screen.getByRole('textbox')).color).toBe(
                'var(--oxobz-foreground)',
            );
        });

        // A rule of its own for the error would beat the one for hovering the suffix.
        it('colours the suffix of an error through --themed-fg only', () => {
            const { container } = render(<Input aria-label="Demo" error="Oops." suffix=".com" />);
            const suffix = container.querySelector('[data-oxobz-input-suffix]')!;
            expect(getComputedStyle(suffix).color).toBe('var(--themed-fg, var(--ds-gray-1000))');
            expect(
                getComputedStyle(suffix.parentElement!).getPropertyValue('--themed-fg'),
            ).toBe('var(--oxobz-error)');
        });
    });

    // ── Controlled value ──

    it('supports controlled value + onChange', () => {
        const onChange = vi.fn();
        render(
            <Input
                aria-labelledby="Demo input"
                onChange={onChange}
                value="hello"
            />,
        );
        const input = screen.getByRole('textbox');
        expect(input).toHaveValue('hello');
        fireEvent.change(input, { target: { value: 'hello!' } });
        expect(onChange).toHaveBeenCalledTimes(1);
    });

    // ── Custom className ──

    it('puts className and innerWrapperClassName on the frame', () => {
        const { container } = render(
            <Input aria-labelledby="Demo input" className="custom" innerWrapperClassName="inner" />,
        );
        expect(container.querySelector('[data-oxobz-input-wrapper]')).toHaveClass('custom', 'inner');
    });

    // ── Ref forwarding ──

    it('forwards ref to the input element', () => {
        const ref = createRef<HTMLInputElement>();
        render(<Input aria-labelledby="Demo input" ref={ref} />);
        expect(ref.current).toBeInstanceOf(HTMLInputElement);
        expect(ref.current).toHaveAttribute('data-oxobz-input');
    });

    // ── displayName ──

    it('has the correct displayName', () => {
        expect(Input.displayName).toBe('Input');
    });
});
