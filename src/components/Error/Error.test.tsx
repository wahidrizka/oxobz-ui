import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { createRef } from 'react';
import { Error } from './Error';

/** Selects the root error block. */
function getRoot(container: HTMLElement) {
    return container.querySelector('[data-oxobz-error]');
}

describe('Error', () => {
    // ── Rendering ──

    it('renders a root div with data-oxobz-error and data-version="v1"', () => {
        const { container } = render(<Error>Something failed.</Error>);
        const root = getRoot(container);
        expect(root).toBeInTheDocument();
        expect(root?.tagName).toBe('DIV');
        expect(root).toHaveAttribute('data-version', 'v1');
        expect(root?.className).toContain('error');
    });

    it('renders role="alert" and aria-atomic="true"', () => {
        const { container } = render(<Error>Something failed.</Error>);
        const root = getRoot(container);
        expect(root).toHaveAttribute('role', 'alert');
        expect(root).toHaveAttribute('aria-atomic', 'true');
    });

    it('renders the message text', () => {
        render(<Error>This email address is already in use.</Error>);
        expect(
            screen.getByText('This email address is already in use.'),
        ).toBeInTheDocument();
    });

    it('renders a hidden icon before the message', () => {
        const { container } = render(<Error>Something failed.</Error>);
        const root = getRoot(container);
        const iconHolder = root?.firstElementChild;
        expect(iconHolder).toHaveAttribute('aria-hidden', 'true');
        expect(iconHolder?.querySelector('svg')).toBeInTheDocument();
    });

    // ── label ──

    it('renders no bold label by default', () => {
        const { container } = render(<Error>Something failed.</Error>);
        expect(container.querySelector('b')).not.toBeInTheDocument();
    });

    it('renders a bold label with an auto-appended colon when provided', () => {
        render(<Error label="Email Error">This email is in use.</Error>);
        const label = screen.getByText('Email Error:');
        expect(label.tagName).toBe('B');
        expect(label.className).toContain('label');
        expect(screen.getByText('This email is in use.')).toBeInTheDocument();
    });

    it.each([false, ''])('renders no label element, so no lone colon, when label is %j', (label) => {
        const { container } = render(<Error label={label}>This email is in use.</Error>);
        expect(container.querySelector('b')).not.toBeInTheDocument();
    });

    // ── error prop ──

    it('renders message + external action link from the error prop', () => {
        render(
            <Error
                error={{
                    message: 'The request failed.',
                    action: 'Contact Us',
                    link: 'https://vercel.com/contact',
                }}
            />,
        );
        expect(screen.getByText('The request failed.')).toBeInTheDocument();
        const link = screen.getByRole('link', { name: /Contact Us/ });
        expect(link).toHaveAttribute('href', 'https://vercel.com/contact');
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'noopener');
        expect(link.className).toContain('errorLink');
        expect(link.querySelector('svg')).toBeInTheDocument();
    });

    it('fades the link only on devices that can hover', () => {
        const css = readFileSync('src/components/Error/Error.module.css', 'utf8');
        expect(css).toMatch(/@media \(hover: hover\) \{\s+\.errorLink[^{]*:hover \{\s+opacity/);
        expect(css.match(/:hover/g)).toHaveLength(1);
    });

    it('renders only the message when error has no action/link', () => {
        const { container } = render(
            <Error error={{ message: 'The request failed.' }} />,
        );
        expect(screen.getByText('The request failed.')).toBeInTheDocument();
        expect(container.querySelector('a')).not.toBeInTheDocument();
    });

    it('takes a text or an element as error, and names a link without an action', () => {
        const { container, rerender } = render(<Error error="Too short." />);
        expect(getRoot(container)).toHaveTextContent('Too short.');
        rerender(<Error error={<em>Too long.</em>} />);
        expect(container.querySelector('em')).toHaveTextContent('Too long.');
        rerender(<Error error={{ message: 'Failed.', link: '/help' }} />);
        expect(screen.getByRole('link')).toHaveTextContent('Learn More');
        rerender(<Error error="Unused.">Children first.</Error>);
        expect(getRoot(container)).toHaveTextContent('Children first.');
        expect(getRoot(container)).not.toHaveTextContent('Unused.');
    });

    it('survives an error that is null', () => {
        // @ts-expect-error -- not allowed by the types, but plain JavaScript can
        const { container } = render(<Error error={null} />);
        expect(getRoot(container)?.textContent).toBe('');
    });

    // ── size ──

    const sizes = ['small', 'medium', 'large'] as const;

    it.each(sizes)('accepts size="%s"', (size) => {
        const { container } = render(<Error size={size}>Msg</Error>);
        const root = getRoot(container);
        expect(root).toBeInTheDocument();
        if (size === 'small') {
            expect(root?.className).toContain('small');
        } else if (size === 'large') {
            expect(root?.className).toContain('large');
        }
    });

    it('applies no small/large modifier class for the default medium size', () => {
        const { container } = render(<Error>Msg</Error>);
        const root = getRoot(container);
        expect(root?.className).not.toContain('small');
        expect(root?.className).not.toContain('large');
    });

    // ── Custom className ──

    it('appends a custom className after the module class', () => {
        const { container } = render(
            <Error className="custom-error">Msg</Error>,
        );
        const root = getRoot(container);
        expect(root?.className).toContain('error');
        expect(root?.className).toContain('custom-error');
        expect(root?.className.endsWith('custom-error')).toBe(true);
    });

    // ── Ref forwarding ──

    it('forwards ref to the root div', () => {
        const ref = createRef<HTMLDivElement>();
        render(<Error ref={ref}>Msg</Error>);
        expect(ref.current).toBeInstanceOf(HTMLDivElement);
        expect(ref.current).toHaveAttribute('data-oxobz-error');
    });

    // ── Prop forwarding ──

    it('forwards extra HTML attributes (id, style)', () => {
        const { container } = render(
            <Error id="error-1" style={{ marginTop: '4px' }}>
                Msg
            </Error>,
        );
        const root = getRoot(container);
        expect(root).toHaveAttribute('id', 'error-1');
        expect(root).toHaveStyle({ marginTop: '4px' });
    });

    // ── displayName ──

    it('has the correct displayName', () => {
        expect(Error.displayName).toBe('Error');
    });
});
