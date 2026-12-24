import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { createRef } from 'react';
import { ShowMore } from './ShowMore';

/** Selects the root row (the component root). Live carries no marker, so the
 *  root is found by its module class. */
function getRoot(container: HTMLElement) {
    return container.querySelector('[class*="expandToggle"]');
}

/** Selects the trigger button (the only button ShowMore renders). */
function getTrigger(container: HTMLElement) {
    return container.querySelector('button');
}

describe('ShowMore', () => {
    // ── Rendering ──

    it('renders a root div with no marker attributes', () => {
        const { container } = render(<ShowMore />);
        const root = getRoot(container);
        expect(root).toBeInTheDocument();
        expect(root?.tagName).toBe('DIV');
        expect(root?.className).toContain('expandToggle');
        expect(root).not.toHaveAttribute('data-oxobz-show-more');
        expect(root).not.toHaveAttribute('data-version');
    });

    it('renders two divider lines flanking the button container', () => {
        const { container } = render(<ShowMore />);
        const lines = container.querySelectorAll('[data-line="true"]');
        expect(lines).toHaveLength(2);
        lines.forEach((line) => expect(line.className).toContain('line'));
    });

    it('renders a trigger button of type="button" that says whether more is shown', () => {
        const { container, rerender } = render(<ShowMore />);
        const trigger = getTrigger(container);
        expect(trigger).toBeInTheDocument();
        expect(trigger?.tagName).toBe('BUTTON');
        expect(trigger).toHaveAttribute('type', 'button');
        // On Geist only the label and the chevron tell.
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
        rerender(<ShowMore expanded />);
        expect(trigger).toHaveAttribute('aria-expanded', 'true');
    });

    // ── expanded (default false → "Show More") ──

    it('shows "Show More" by default', () => {
        render(<ShowMore />);
        expect(screen.getByText('Show More')).toBeInTheDocument();
    });

    it('shows "Show Less" when expanded', () => {
        render(<ShowMore expanded />);
        expect(screen.getByText('Show Less')).toBeInTheDocument();
    });

    it('rotates the chevron only when expanded', () => {
        const { container: collapsed } = render(<ShowMore />);
        const collapsedChevron = collapsed.querySelector('span[class*="chevron"]');
        expect(collapsedChevron?.className).not.toContain('expanded');

        const { container: expanded } = render(<ShowMore expanded />);
        const expandedChevron = expanded.querySelector('span[class*="chevron"]');
        expect(expandedChevron?.className).toContain('expanded');
    });

    // ── loading ──

    it('spins and keeps saying "Show More" while the expanded content loads', () => {
        const { container } = render(<ShowMore expanded loading />);
        expect(getTrigger(container)).toBeDisabled();
        expect(container.querySelector('[class*="spinner"]')).toBeInTheDocument();
        expect(screen.getByText('Show More')).toBeInTheDocument();
    });

    it('ignores loading while collapsed', () => {
        const { container } = render(<ShowMore loading />);
        expect(getTrigger(container)).toBeEnabled();
        expect(screen.getByText('Show More')).toBeInTheDocument();
    });

    // ── label ──

    it('puts the label in place of the text and the arrow', () => {
        const { container } = render(<ShowMore label="Show 12 More" />);
        expect(getTrigger(container)).toHaveTextContent(/^Show 12 More$/);
        expect(container.querySelector('span[class*="chevron"]')).not.toBeInTheDocument();
    });

    // ── noBorder ──

    it('applies the noBorder modifier class to the root when set', () => {
        const { container } = render(<ShowMore noBorder />);
        expect(getRoot(container)?.className).toContain('noBorder');
    });

    it('does not apply noBorder by default', () => {
        const { container } = render(<ShowMore />);
        expect(getRoot(container)?.className).not.toContain('noBorder');
    });

    // ── onClick ──

    it('calls onClick when the trigger button is clicked', () => {
        const handleClick = vi.fn();
        const { container } = render(<ShowMore onClick={handleClick} />);
        fireEvent.click(getTrigger(container) as Element);
        expect(handleClick).toHaveBeenCalledTimes(1);
    });

    // ── Custom className ──

    it('appends a custom className after the module class', () => {
        const { container } = render(<ShowMore className="custom-toggle" />);
        const root = getRoot(container);
        expect(root?.className).toContain('expandToggle');
        expect(root?.className).toContain('custom-toggle');
        expect(root?.className.endsWith('custom-toggle')).toBe(true);
    });

    // ── Ref forwarding ──

    it('forwards ref to the root div', () => {
        const ref = createRef<HTMLDivElement>();
        render(<ShowMore ref={ref} />);
        expect(ref.current).toBeInstanceOf(HTMLDivElement);
        expect(ref.current?.className).toContain('expandToggle');
    });

    // ── Prop forwarding ──

    it('forwards extra HTML attributes (id, aria-hidden, style) to the root', () => {
        const { container } = render(
            <ShowMore aria-hidden="true" id="show-more-1" style={{ marginTop: '4px' }} />,
        );
        const root = getRoot(container);
        expect(root).toHaveAttribute('id', 'show-more-1');
        expect(root).toHaveAttribute('aria-hidden', 'true');
        expect(root).toHaveStyle({ marginTop: '4px' });
    });

    // ── displayName ──

    it('has the correct displayName', () => {
        expect(ShowMore.displayName).toBe('ShowMore');
    });
});
