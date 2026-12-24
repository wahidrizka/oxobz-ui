import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { Label } from './Label';

/**
 * Sejak 30 Agu 2026 struktur Label mengikuti produksi: <label> POLOS berisi
 * <div> yang membawa seluruh kelasnya. Pembantu ini mengambil div itu.
 */
function isi(container: HTMLElement) {
    return container.querySelector('label > div');
}

describe('Label', () => {
    // ── Rendering (value) ──

    it('renders a label element with the value text', () => {
        const { container } = render(<Label value="Email address" />);
        const label = container.querySelector('label');
        expect(label).toBeInTheDocument();
        expect(screen.getByText('Email address')).toBeInTheDocument();
    });

    it('renders without a value', () => {
        const { container } = render(<Label />);
        const label = container.querySelector('label');
        expect(label).toBeInTheDocument();
        expect(label?.textContent).toBe('');
    });

    it('applies base label class to the inner div', () => {
        const { container } = render(<Label value="Base" />);
        expect(container.querySelector('label')?.className).toBe('');
        expect(isi(container)?.className).toContain('label');
    });

    it('wraps its control: children come after the text', () => {
        const { container } = render(
            <Label value="Region">
                <select />
            </Label>,
        );
        const label = container.querySelector('label');
        expect([...label!.children].map((child) => child.tagName)).toEqual(['DIV', 'SELECT']);
        expect(screen.getByLabelText('Region').tagName).toBe('SELECT');
    });

    // ── id / htmlFor pass-through ──

    it('renders the id prop as the for attribute (Geist API), not a label id', () => {
        // Live: <Label id="test-input" /> -> <label for="test-input"> (no id).
        const { container } = render(<Label id="test-input" value="Email" />);
        const label = container.querySelector('label');
        expect(label).toHaveAttribute('for', 'test-input');
        expect(label).not.toHaveAttribute('id');
    });

    it('passes htmlFor through to the for attribute (and it wins over id)', () => {
        // getByText kini mengembalikan <div> di dalamnya, jadi atributnya
        // diperiksa pada <label> pembungkusnya.
        const { container } = render(
            <Label htmlFor="email-field" id="ignored" value="Email" />,
        );
        expect(container.querySelector('label')).toHaveAttribute('for', 'email-field');
    });

    it('does not have a for attribute when both htmlFor and id are omitted', () => {
        render(<Label value="No for" />);
        const label = screen.getByText('No for').closest('label');
        expect(label).not.toHaveAttribute('for');
    });

    // ── withInput ──

    it('shows the text cursor unless withInput is false', () => {
        const { container, rerender } = render(<Label value="Input label" />);
        expect(isi(container)?.className).toContain('input');
        rerender(<Label value="Plain" withInput={false} />);
        expect(isi(container)?.className).not.toContain('input');
    });

    // ── bypassCasing (opt-out; casing is applied by default) ──

    it('applies capitalize class by default', () => {
        const { container } = render(<Label value="default casing" />);
        const label = container.querySelector('label');
        expect(isi(container)?.className).toContain('capitalize');
    });

    it('removes capitalize class when bypassCasing is true', () => {
        const { container } = render(<Label value="no casing" bypassCasing />);
        const label = container.querySelector('label');
        expect(isi(container)?.className).not.toContain('capitalize');
    });

    // ── data-version ──

    it('has data-version="v1" by default', () => {
        const { container } = render(<Label value="Version" />);
        const label = container.querySelector('label');
        expect(label).toHaveAttribute('data-version', 'v1');
    });

    // ── className ──

    it('puts className on the text and wrapperClassName on the label', () => {
        const { container } = render(<Label className="text" value="Custom" wrapperClassName="outer" />);
        expect(isi(container)?.className).toContain('text');
        expect(container.querySelector('label')?.className).toBe('outer');
    });

    // ── Combined props ──

    it('combines withInput + bypassCasing + custom className', () => {
        const { container } = render(
            <Label value="All props" withInput bypassCasing className="extra" />,
        );
        const label = container.querySelector('label');
        expect(isi(container)?.className).toContain('label');
        expect(isi(container)?.className).toContain('input');
        expect(isi(container)?.className).not.toContain('capitalize');
        expect(isi(container)?.className).toContain('extra');
    });

    // ── Prop forwarding ──

    it('forwards additional HTML label attributes (id maps to for)', () => {
        const { container } = render(<Label id="my-label" title="tooltip" value="Attrs" />);
        const label = container.querySelector('label');
        expect(label).toHaveAttribute('for', 'my-label');
        expect(label).toHaveAttribute('title', 'tooltip');
    });

    // ── Ref forwarding ──

    it('forwards ref to the label element', () => {
        const ref = vi.fn();
        render(<Label ref={ref} value="Ref" />);
        expect(ref).toHaveBeenCalledWith(expect.any(HTMLLabelElement));
    });

    // ── Display name ──

    it('has displayName "Label"', () => {
        expect(Label.displayName).toBe('Label');
    });
});
