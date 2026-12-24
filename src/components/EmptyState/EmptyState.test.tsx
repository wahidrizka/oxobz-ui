import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { createRef } from 'react';
import { EmptyState, EmptyStateIcon } from './EmptyState';

const root = (container: HTMLElement) => container.firstElementChild as HTMLElement;

describe('EmptyState', () => {
    // ── Rendering ──

    it('renders the title and the description in one group, without a marker of ours', () => {
        const { container } = render(<EmptyState description="Nothing here yet." title="No Logs" />);
        expect(root(container).className).toBe('root');
        expect(root(container).getAttributeNames()).toEqual(['class']);
        expect(screen.getByText('No Logs').className).toBe('text-heading-16 title');
        expect(screen.getByText('Nothing here yet.').className).toBe('text-copy-14 description');
        expect(screen.getByText('No Logs').parentElement).toBe(screen.getByText('Nothing here yet.').parentElement);
    });

    it('leaves out what it is not given', () => {
        const { container } = render(<EmptyState />);
        expect(root(container).innerHTML).toBe('<div class="content"></div>');
    });

    it('puts classes on the title and the description', () => {
        render(<EmptyState description="Text" descriptionClassName="d" title="Title" titleClassName="t" />);
        expect(screen.getByText('Title').className).toBe('text-heading-16 title t');
        expect(screen.getByText('Text').className).toBe('text-copy-14 description d');
    });

    // ── Look ──

    it('has a quieter look with `secondary`', () => {
        const { container } = render(<EmptyState secondary title="Title" />);
        expect(root(container).className).toBe('root secondary');
        expect(screen.getByText('Title').className).toBe('text-heading-14 title');
    });

    it('hides its line with border={false}', () => {
        const { container } = render(<EmptyState border={false} title="Title" />);
        expect(root(container).className).toBe('root borderless');
    });

    // ── icon and children ──

    it('renders the icon in a plain div above the text', () => {
        const { container } = render(
            <EmptyState icon={<EmptyStateIcon icon={<svg data-testid="icon" />} />} title="Title" />,
        );
        const wrapper = root(container).firstElementChild;
        expect(wrapper?.getAttributeNames()).toEqual([]);
        expect(wrapper?.firstElementChild).toContainElement(screen.getByTestId('icon'));
    });

    it('renders children as its last elements', () => {
        const { container } = render(
            <EmptyState title="Title">
                <button type="button">Primary Action</button>
            </EmptyState>,
        );
        expect(root(container).lastElementChild).toBe(screen.getByRole('button', { name: 'Primary Action' }));
    });

    // ── EmptyStateIcon ──

    it('EmptyStateIcon is hidden from screen readers unless told otherwise', () => {
        const { container, rerender } = render(<EmptyStateIcon icon={<svg />} />);
        expect(root(container)).toHaveAttribute('aria-hidden', 'true');
        expect(root(container)).not.toHaveAttribute('style');
        rerender(<EmptyStateIcon aria-hidden={false} icon={<svg />} />);
        expect(root(container)).toHaveAttribute('aria-hidden', 'false');
    });

    it('EmptyStateIcon takes a size', () => {
        const { container } = render(<EmptyStateIcon icon={<svg />} size={48} />);
        expect(root(container)).toHaveStyle({ width: '48px', height: '48px' });
    });

    // ── className, ref, displayName ──

    it('appends custom classNames on root and icon box', () => {
        const { container } = render(
            <EmptyState className="custom-root" icon={<EmptyStateIcon className="custom-icon" />} title="Title" />,
        );
        expect(root(container).className).toBe('root custom-root');
        expect(container.querySelector('.custom-icon')?.className).toBe('icon custom-icon');
    });

    it('forwards refs on EmptyState and EmptyStateIcon', () => {
        const rootRef = createRef<HTMLDivElement>();
        const iconRef = createRef<HTMLDivElement>();
        const { container } = render(<EmptyState icon={<EmptyStateIcon ref={iconRef} />} ref={rootRef} />);
        expect(rootRef.current).toBe(root(container));
        expect(iconRef.current?.className).toBe('icon');
    });

    it('has the correct displayNames', () => {
        expect(EmptyState.displayName).toBe('EmptyState');
        expect(EmptyStateIcon.displayName).toBe('EmptyStateIcon');
    });
});
