import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { createRef } from 'react';
import { Banner } from './Banner';

const button = { href: '/read-more', content: 'Read more' };

/** The two siblings Banner emits: the pill of narrow screens and the row of wide screens. */
function parts(container: HTMLElement) {
    const [pill, row] = Array.from(container.children) as HTMLElement[];
    return { pill, row };
}

describe('Banner', () => {
    it('emits exactly two siblings, without a frame or a component marker', () => {
        // The border, background, rounded corners and padding of the docs page
        // are its demo frame, not Banner.
        const { container } = render(<Banner button={button}>Message</Banner>);
        const { pill, row } = parts(container);
        expect(container.children).toHaveLength(2);
        expect(pill.tagName).toBe('A');
        expect(row.tagName).toBe('DIV');
        expect(row.className).toBe('message');
        expect(row).not.toHaveAttribute('data-version');
        expect(row).not.toHaveAttribute('data-oxobz-banner');
    });

    it('labels the pill with the message and the link of the row with button.content', () => {
        const { container } = render(
            <Banner button={button}>
                <b>Big News</b> – New components finally available
            </Banner>,
        );
        const { pill, row } = parts(container);
        expect(pill).toHaveTextContent('Big News – New components finally available');
        expect(row.querySelector('p')).toHaveTextContent('Big News – New components finally available');
        expect(row.querySelector('a')).toHaveTextContent('Read more');
        screen.getAllByRole('link').forEach((link) => {
            expect(link).toHaveAttribute('href', '/read-more');
            expect(link.querySelectorAll('[data-slot="oxobz-icon"]')).toHaveLength(1);
        });
    });

    it('mobileCopy replaces the message in the pill only', () => {
        const { container } = render(
            <Banner button={button} mobileCopy="Short">
                Long message
            </Banner>,
        );
        const { pill, row } = parts(container);
        expect(pill).toHaveTextContent('Short');
        expect(row.querySelector('p')).toHaveTextContent('Long message');
    });

    it('draws the prefix before the message in both parts', () => {
        const { container } = render(
            <Banner button={button} prefix={<i>new</i>}>
                Message
            </Banner>,
        );
        const { pill, row } = parts(container);
        expect(pill.querySelector('i')).toHaveTextContent('new');
        expect(row.firstElementChild?.tagName).toBe('I');
        expect(row.querySelectorAll('i')).toHaveLength(1);
    });

    // 0 is what `count && <Icon />` leaves behind.
    it('draws nothing for prefix={0}', () => {
        const { container } = render(
            <Banner button={button} prefix={0}>
                Message
            </Banner>,
        );
        expect(container.textContent).toBe('MessageMessageRead more');
    });

    it('opens both links in a new tab when the address starts with "http"', () => {
        const { rerender } = render(<Banner button={button}>Message</Banner>);
        screen.getAllByRole('link').forEach((link) => expect(link).not.toHaveAttribute('target'));

        rerender(
            <Banner button={{ href: 'https://example.com', content: 'Read more' }}>Message</Banner>,
        );
        const links = screen.getAllByRole('link');
        expect(links).toHaveLength(2);
        links.forEach((link) => expect(link).toHaveAttribute('target', '_blank'));
    });

    it('puts className on the row and mobileClassName on the pill, both last', () => {
        const { container } = render(
            <Banner button={button} className="row" mobileClassName="pill">
                Message
            </Banner>,
        );
        expect(parts(container).row.className).toBe('message row');
        expect(parts(container).pill.className.endsWith('mobileCta pill')).toBe(true);
    });

    // The npm package has the Button's stylesheet after this one. There the pill
    // stayed on wide screens, next to the row, and was not centered on narrow ones.
    it('keeps the layout of the pill above that of the Button in any stylesheet order', () => {
        const css = (name: string) =>
            readFileSync(`src/components/${name}/${name}.module.css`, 'utf8');
        const sheet = document.createElement('style');
        // jsdom matches `screen` but no widths, so this makes the wide rules apply.
        sheet.textContent = css('Banner').replace(/\(min-width: 961px\)/g, 'screen') + css('Button');
        document.head.append(sheet);
        const { container } = render(<Banner button={button}>Message</Banner>);
        const { display, marginLeft, marginRight } = getComputedStyle(parts(container).pill);
        expect({ display, marginLeft, marginRight }).toEqual({
            display: 'none',
            marginLeft: 'auto',
            marginRight: 'auto',
        });
        sheet.remove();
    });

    it('forwards the ref and extra attributes to the row', () => {
        const ref = createRef<HTMLDivElement>();
        const { container } = render(
            <Banner
                ref={ref}
                aria-label="Announcement"
                button={button}
                id="banner-1"
                style={{ marginTop: '4px' }}
            >
                Message
            </Banner>,
        );
        const { row } = parts(container);
        expect(ref.current).toBe(row);
        expect(row).toHaveAttribute('id', 'banner-1');
        expect(row).toHaveAttribute('aria-label', 'Announcement');
        expect(row).toHaveStyle({ marginTop: '4px' });
    });

    it('has the correct displayName', () => {
        expect(Banner.displayName).toBe('Banner');
    });
});
