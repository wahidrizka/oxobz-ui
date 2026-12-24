import { readFileSync } from 'node:fs';
import { createRef, forwardRef, type AnchorHTMLAttributes, type MouseEvent } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Link, type LinkVariant } from './Link';

const link = () => screen.getByRole('link');

/** Stands in for the link of a router, such as next/link. */
const RouterLink = forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement>>((props, ref) => (
    <a ref={ref} data-router="" {...props} />
));
RouterLink.displayName = 'RouterLink';

describe('Link', () => {
    // ── Where it opens ──

    it.each(['/docs', '#usage'])('opens %s in the same tab', (href) => {
        render(<Link href={href}>Docs</Link>);
        expect(link().tagName).toBe('A');
        expect(link()).toHaveAttribute('href', href);
        expect(link()).not.toHaveAttribute('target');
        expect(link()).not.toHaveAttribute('rel');
    });

    it.each(['https://example.com', 'mailto:me@example.com', '/files/*'])('opens %s in a new tab', (href) => {
        render(<Link href={href}>Docs</Link>);
        expect(link()).toHaveAttribute('target', '_blank');
        expect(link()).toHaveAttribute('rel', 'noopener');
        expect(link().querySelector('svg')).toBeNull();
    });

    it('opens a tab with `tab`, and adds an arrow with `external`', () => {
        const { rerender } = render(<Link href="/docs" tab>Docs</Link>);
        expect(link()).toHaveAttribute('target', '_blank');
        expect(link().querySelector('svg')).toBeNull();

        rerender(<Link external href="/docs">Docs</Link>);
        expect(link()).toHaveAttribute('target', '_blank');
        expect(link().querySelector('svg')).not.toBeNull();
        expect(link().className).toContain('withArrow');

        rerender(<Link external href="/docs" icon={false}>Docs</Link>);
        expect(link()).toHaveAttribute('target', '_blank');
        expect(link().querySelector('svg')).toBeNull();
        expect(link().className).not.toContain('withArrow');
    });

    it('lets the caller choose another target and rel', () => {
        render(<Link href="https://example.com" rel="me" target="_top">Docs</Link>);
        expect(link()).toHaveAttribute('target', '_top');
        expect(link()).toHaveAttribute('rel', 'me');
    });

    // ── A router's link ──

    it('hands a link within the app to `as`', () => {
        render(<Link as={RouterLink} href="/docs" variant="primary">Docs</Link>);
        expect(link()).toHaveAttribute('data-router');
        expect(link()).toHaveAttribute('href', '/docs');
        expect(link().className).toBe('link primary');
    });

    it.each([
        ['outside the site', { href: 'https://example.com' }],
        ['in a new tab', { href: '/docs', tab: true }],
        ['in another app on the domain', { href: '/docs', isDifferentZone: true }],
    ])('does not hand a link %s to `as`', (_, props) => {
        render(<Link as={RouterLink} {...props}>Docs</Link>);
        expect(link()).not.toHaveAttribute('data-router');
    });

    // Next.js refuses to hand its link from a Server Component to a client one.
    it('is not a client component', () => {
        expect(readFileSync('src/components/Link/Link.tsx', 'utf8')).not.toMatch(/^\s*'use client'/);
    });

    it('stays in the tab for another app on the same domain', () => {
        render(<Link href="/docs" isDifferentZone>Docs</Link>);
        expect(link()).not.toHaveAttribute('target');
    });

    // ── Look ──

    it.each(['primary', 'highlight', 'secondary', 'blend', 'marketing-inline', 'underline'] as LinkVariant[])(
        'takes %s as variant and as type',
        (variant) => {
            const { rerender } = render(<Link href="#" variant={variant}>Docs</Link>);
            expect(link().className).toBe(`link ${variant}`);
            rerender(<Link href="#" type={variant}>Docs</Link>);
            expect(link().className).toBe(`link ${variant}`);
        },
    );

    it('prefers variant over type, and passes neither on', () => {
        render(<Link href="#" type="secondary" variant="highlight">Docs</Link>);
        expect(link().className).toBe('link highlight');
        expect(link()).not.toHaveAttribute('type');
    });

    it('underlines with `underline`', () => {
        render(<Link href="#" underline variant="primary">Docs</Link>);
        expect(link().className).toBe('link underline primary');
    });

    it('puts the class of the caller last and passes attributes on', () => {
        render(<Link className="mine" data-zone="same" href="#" title="Docs" variant="primary">Docs</Link>);
        expect(link().className).toBe('link primary mine');
        expect(link()).toHaveAttribute('data-zone', 'same');
        expect(link()).toHaveAttribute('title', 'Docs');
    });

    // ── Without an address ──

    it('is disabled without href and onClick', () => {
        render(<Link underline variant="highlight">Docs</Link>);
        expect(link().tagName).toBe('SPAN');
        expect(link()).toHaveAttribute('aria-disabled', 'true');
        expect(link()).toHaveAttribute('tabindex', '-1');
        expect(link().className).toBe('highlight');
    });

    it('is a span to press with onClick alone, by mouse and with Enter', () => {
        const onClick = vi.fn((event: MouseEvent) => event.preventDefault());
        const onKeyDown = vi.fn();
        render(<Link onClick={onClick} onKeyDown={onKeyDown} variant="primary">Docs</Link>);
        expect(link().tagName).toBe('SPAN');
        expect(link()).not.toHaveAttribute('aria-disabled');
        expect(link()).toHaveAttribute('tabindex', '0');
        expect(link().className).toBe('link primary');

        fireEvent.click(link());
        expect(onClick).toHaveBeenCalledTimes(1);
        fireEvent.keyDown(link(), { key: 'Enter' });
        expect(onClick).toHaveBeenCalledTimes(2);
        fireEvent.keyDown(link(), { key: ' ' });
        expect(onClick).toHaveBeenCalledTimes(2);
        expect(onKeyDown).toHaveBeenCalledTimes(2);
    });

    // ── Ref ──

    it.each([
        ['a link', { href: '#' }, 'A'],
        ['a link to a new tab', { href: '/docs', tab: true }, 'A'],
        ['a disabled link', {}, 'SPAN'],
        ['a link with onClick alone', { onClick: () => {} }, 'SPAN'],
    ])('gives the ref the element of %s', (_, props, tag) => {
        const ref = createRef<HTMLElement>();
        render(<Link ref={ref} {...props}>Docs</Link>);
        expect(ref.current?.tagName).toBe(tag);
        expect(ref.current).toBe(link());
    });

    it('has a display name', () => {
        expect(Link.displayName).toBe('Link');
    });
});
