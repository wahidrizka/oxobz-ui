import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { createRef } from 'react';
import { Spinner, type SpinnerSize } from './Spinner';

const root = () => screen.getByRole('status');
const bars = () => [...root().querySelectorAll<HTMLElement>(':scope > [aria-hidden="true"]')];

describe('Spinner', () => {
    it('is one status element with the attributes of production, and no component marker', () => {
        render(<Spinner />);
        expect(root().getAttributeNames().sort()).toEqual(
            ['aria-label', 'class', 'data-glyph', 'data-testid', 'role'].sort(),
        );
        expect(root()).toHaveAttribute('aria-label', 'Loading');
        expect(root()).toHaveAttribute('data-glyph', 'circular');
        expect(root()).toHaveAttribute('data-testid', 'geistcn/spinner');
        expect(root().lastElementChild).toHaveTextContent('Loading...');
        expect(root().lastElementChild).toHaveClass('oxobz-sr-only');
    });

    it('is 16 pixels by default', () => {
        render(<Spinner />);
        expect(root()).toHaveClass('spinner', 'size-md');
    });

    // The delays are the first and last of the list in the live bundle.
    it.each<[SpinnerSize, number, string, string, string, string]>([
        ['sm', 8, '1000ms', '-875ms', '1.5px', '3px'],
        ['md', 10, '1000ms', '-900ms', '1.5px', '4px'],
        ['lg', 12, '1200ms', '-1100ms', '2px', '5px'],
        ['xl', 12, '1200ms', '-1100ms', '2.5px', '6px'],
        ['2xl', 15, '1200ms', '-1120ms', '2.5px', '8px'],
        ['3xl', 15, '1200ms', '-1120ms', '3px', '10px'],
        ['4xl', 18, '1300ms', '-1228ms', '3.5px', '14px'],
    ])('%s has %d bars turning in %s', (size, count, duration, firstDelay, height, width) => {
        render(<Spinner size={size} />);
        expect(root()).toHaveClass(`size-${size}`);
        expect(bars()).toHaveLength(count);
        const [first] = bars();
        const last = bars()[count - 1];
        expect(first.style.getPropertyValue('--animation-duration')).toBe(duration);
        expect(first.style.getPropertyValue('--animation-delay')).toBe(firstDelay);
        expect(last.style.getPropertyValue('--animation-delay')).toBe('0ms');
        expect(first).toHaveStyle({ height, width });
    });

    it('spreads the bars evenly over the ring', () => {
        render(<Spinner />);
        expect(bars()[0].style.transform).toBe('rotate(0deg) translate(146%)');
        expect(bars()[1].style.transform).toBe('rotate(36deg) translate(146%)');
        expect(bars()[9].style.transform).toBe('rotate(324deg) translate(146%)');
    });

    it('takes className, style and other attributes on the root', () => {
        render(<Spinner aria-label="Saving" className="my-spin" id="spin" style={{ marginTop: 4 }} />);
        expect(root()).toHaveClass('spinner', 'my-spin');
        expect(root()).toHaveAttribute('id', 'spin');
        expect(root()).toHaveAttribute('aria-label', 'Saving');
        expect(root()).toHaveStyle({ marginTop: '4px' });
    });

    it('forwards its ref to the root', () => {
        const ref = createRef<HTMLDivElement>();
        render(<Spinner ref={ref} />);
        expect(ref.current).toBe(root());
    });

    it('takes the default size for one it does not know', () => {
        const { container } = render(<Spinner {...{ size: 16 as never }} />);
        expect(container.firstChild).toHaveClass('size-md');
    });
});
