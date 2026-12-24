import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { createRef } from 'react';
import { ProjectBanner, type ProjectBannerVariant } from './ProjectBanner';

function getRoot(container: HTMLElement) {
    return container.querySelector('aside');
}

describe('ProjectBanner', () => {
    // ── Rendering ──

    it('renders an aside without a marker, like production', () => {
        const { container } = render(<ProjectBanner label="Message" />);
        const root = getRoot(container);
        expect(root?.className).toContain('banner');
        expect(root?.getAttributeNames()).toEqual(['class']);
    });

    it('renders the label text', () => {
        render(<ProjectBanner label="Attack Challenge Mode is enabled for this project" />);
        expect(
            screen.getByText('Attack Challenge Mode is enabled for this project'),
        ).toBeInTheDocument();
    });

    it('keeps the empty boxes of the icon and the action, like production', () => {
        const { container } = render(<ProjectBanner label="Message" />);
        expect(container.querySelector('[aria-hidden="true"]')).toBeEmptyDOMElement();
        expect(container.querySelector('.actionBox')).toBeEmptyDOMElement();
    });

    it('renders the icon inside an aria-hidden wrapper', () => {
        const { container } = render(
            <ProjectBanner icon={<svg data-testid="icon" />} label="Message" />,
        );
        const wrapper = container.querySelector('[aria-hidden="true"]');
        expect(wrapper).toBeInTheDocument();
        expect(screen.getByTestId('icon')).toBeInTheDocument();
    });

    // ── Variants ──

    const variants: ProjectBannerVariant[] = [
        'gray',
        'success',
        'warning',
        'error',
    ];

    it.each(variants)('applies the %s variant class to the root', (variant) => {
        const { container } = render(
            <ProjectBanner label="Message" variant={variant} />,
        );
        expect(getRoot(container)?.className).toContain(variant);
    });

    it('defaults to the "gray" variant when omitted', () => {
        const { container } = render(<ProjectBanner label="Message" />);
        expect(getRoot(container)?.className).toContain('gray');
    });

    // ── Call to action ──

    it('renders no call-to-action when omitted', () => {
        render(<ProjectBanner label="Message" />);
        expect(screen.queryByRole('link')).not.toBeInTheDocument();
        expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('renders an anchor when callToAction.href is set', () => {
        render(
            <ProjectBanner
                callToAction={{ label: 'Disable', href: '/' }}
                label="Message"
            />,
        );
        const link = screen.getByRole('link', { name: 'Disable' });
        expect(link).toHaveAttribute('href', '/');
    });

    it('renders a button when callToAction has no href', () => {
        const handleClick = vi.fn();
        render(
            <ProjectBanner
                callToAction={{ label: 'Undo Rollback', onClick: handleClick }}
                label="Message"
            />,
        );
        const button = screen.getByRole('button', { name: 'Undo Rollback' });
        expect(button).toHaveAttribute('type', 'button');
        fireEvent.click(button);
        expect(handleClick).toHaveBeenCalledTimes(1);
    });

    it('renders neither for an action that has only a label', () => {
        const { container } = render(<ProjectBanner callToAction={{ label: 'Disable' }} label="Message" />);
        expect(container.querySelector('.actionBox')).toBeEmptyDOMElement();
    });

    it('fires onClick on the anchor when both href and onClick are given', () => {
        const handleClick = vi.fn();
        render(
            <ProjectBanner
                callToAction={{ label: 'Add Credit Card', href: '/billing', onClick: handleClick }}
                label="Message"
            />,
        );
        fireEvent.click(screen.getByRole('link', { name: 'Add Credit Card' }));
        expect(handleClick).toHaveBeenCalledTimes(1);
    });

    it.each(variants)(
        'sets --banner-focus-color on the call-to-action for the %s variant',
        (variant) => {
            render(
                <ProjectBanner
                    callToAction={{ label: 'Disable', href: '/' }}
                    label="Message"
                    variant={variant}
                />,
            );
            const link = screen.getByRole('link', { name: 'Disable' });
            expect(link.style.getPropertyValue('--banner-focus-color')).not.toBe('');
        },
    );

    // ── Custom className ──

    it('appends a custom className after the module class', () => {
        const { container } = render(
            <ProjectBanner className="custom-banner" label="Message" />,
        );
        const root = getRoot(container);
        expect(root?.className).toContain('banner');
        expect(root?.className).toContain('custom-banner');
        expect(root?.className.endsWith('custom-banner')).toBe(true);
    });

    // ── Ref forwarding ──

    it('forwards ref to the root aside', () => {
        const ref = createRef<HTMLElement>();
        render(<ProjectBanner label="Message" ref={ref} />);
        expect(ref.current).toBeInstanceOf(HTMLElement);
        expect(ref.current?.tagName).toBe('ASIDE');
    });

    // ── Prop forwarding ──

    it('forwards extra HTML attributes (id, aria-label)', () => {
        const { container } = render(
            <ProjectBanner aria-label="Project status" id="banner-1" label="Message" />,
        );
        const root = getRoot(container);
        expect(root).toHaveAttribute('id', 'banner-1');
        expect(root).toHaveAttribute('aria-label', 'Project status');
    });

    // ── displayName ──

    it('has the correct displayName', () => {
        expect(ProjectBanner.displayName).toBe('ProjectBanner');
    });
});
