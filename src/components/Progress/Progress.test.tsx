import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { createRef } from 'react';
import { Progress, type ProgressType } from './Progress';

const bar = () => screen.getByRole<HTMLProgressElement>('progressbar');
/** The box around the bar, which also holds the stops. */
const box = () => bar().parentElement as HTMLElement;
const fill = () => bar().style.getPropertyValue('--fg');

describe('Progress', () => {
    it('renders a native <progress> in a box, with production\'s version marker only', () => {
        render(<Progress value={30} />);
        expect(bar().tagName).toBe('PROGRESS');
        expect(bar()).toHaveAttribute('data-version', 'v1');
        expect(bar()).not.toHaveAttribute('data-oxobz-progress');
        expect(box().className).toContain('root');
    });

    it('is named by aria-label', () => {
        render(<Progress value={40} aria-label="Upload" />);
        expect(screen.getByRole('progressbar', { name: 'Upload' })).toBeInTheDocument();
    });

    // ── value / max ──

    it('is empty and out of 100 by default', () => {
        render(<Progress />);
        expect(bar()).toHaveAttribute('value', '0');
        expect(bar()).toHaveAttribute('max', '100');
    });

    it('leaves what the element says by itself to the element', () => {
        render(<Progress max={40} value={30} />);
        expect(bar()).toHaveAttribute('value', '30');
        expect(bar()).toHaveAttribute('max', '40');
        for (const name of ['role', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow']) {
            expect(bar()).not.toHaveAttribute(name);
        }
    });

    it('takes an aria-valuenow of its own, for announcements at a slower pace', () => {
        render(<Progress aria-valuenow={25} value={30} />);
        expect(bar()).toHaveAttribute('aria-valuenow', '25');
    });

    // ── Color ──

    const typeCases: Array<[ProgressType, string]> = [
        ['default', 'var(--ds-gray-1000)'],
        ['secondary', 'var(--ds-gray-700)'],
        ['success', 'var(--ds-blue-700)'],
        ['error', 'var(--ds-red-700)'],
        ['warning', 'var(--ds-amber-700)'],
    ];

    it.each(typeCases)('fills type="%s" with %s', (type, color) => {
        render(<Progress type={type} value={50} />);
        expect(fill()).toBe(color);
    });

    it('has the default type when there is none', () => {
        render(<Progress value={50} />);
        expect(fill()).toBe('var(--ds-gray-1000)');
    });

    const colors = { 0: 'black', 25: 'red', 50: 'orange', 100: 'blue' };

    it.each([
        [0, 'black'],
        [24, 'black'],
        [25, 'red'],
        [99, 'orange'],
        [100, 'blue'],
    ])('colors by the highest threshold reached: %i is %s', (value, color) => {
        render(<Progress colors={colors} type="success" value={value} />);
        expect(fill()).toBe(color);
    });

    it('compares the thresholds with the value itself, not with its share of max', () => {
        render(<Progress colors={colors} max={40} value={20} />);
        expect(fill()).toBe('black');
    });

    it('has the color of text below the lowest threshold', () => {
        render(<Progress colors={{ 10: 'red' }} value={5} />);
        expect(fill()).toBe('var(--oxobz-foreground)');
    });

    it('finds the highest threshold among fractions too', () => {
        render(<Progress colors={{ 0: 'red', 50: 'green', 12.5: 'orange' }} value={60} />);
        expect(fill()).toBe('green');
    });

    // ── Size ──

    it('fills its container and is 10px high by default', () => {
        render(<Progress value={60} />);
        expect(box()).toHaveStyle({ width: '100%', height: '10px' });
        expect(bar()).toHaveStyle({ width: '100%', height: '10px' });
    });

    it('takes a width in pixels or as written, and a height in pixels', () => {
        const { rerender } = render(<Progress height={50} value={60} width={200} />);
        expect(box()).toHaveStyle({ width: '200px', height: '50px' });
        expect(bar()).toHaveStyle({ width: '100%', height: '50px' });
        rerender(<Progress value={60} width="50%" />);
        expect(box()).toHaveStyle({ width: '50%' });
    });

    // ── className, style, ref, attributes ──

    it('hands them all to the <progress>', () => {
        const ref = createRef<HTMLProgressElement>();
        render(<Progress ref={ref} className="mine" id="upload" style={{ opacity: 0.5 }} value={30} />);
        expect(ref.current).toBe(bar());
        expect(bar().className).toMatch(/progress.* mine$/);
        expect(bar()).toHaveAttribute('id', 'upload');
        expect(bar().style.opacity).toBe('0.5');
        expect(fill()).toBe('var(--ds-gray-1000)');
    });

    // ── Stops ──

    it('has no marks and round ends without stops', () => {
        const { container } = render(<Progress stops={[]} value={30} />);
        expect(container.querySelectorAll('.stop')).toHaveLength(0);
        expect(bar().className).not.toContain('hasStops');
    });

    it('puts a mark at each stop, by percent of the bar whatever max is', () => {
        const { container } = render(<Progress max={200} stops={[{ value: 25 }, { value: 50 }]} value={30} />);
        const marks = [...container.querySelectorAll<HTMLElement>('.stop')];
        expect(marks.map((mark) => mark.style.insetInlineStart)).toEqual(['calc(25% - 7px)', 'calc(50% - 7px)']);
        expect(bar().className).toContain('hasStops');
        expect(marks[0].parentElement).toBe(box());
    });

    it('makes the marks fit the height of the bar', () => {
        const { container } = render(<Progress height={50} stops={[{ value: 25, tooltip: 'x' }]} value={30} />);
        expect(container.querySelector<HTMLElement>('.stop')?.style.insetInlineStart).toBe('calc(25% - 27px)');
        expect(container.querySelector('.stopTarget')).toHaveStyle({ width: '54px', height: '50px' });
    });

    it('has a target for the pointer only where there is a tooltip', () => {
        const { container } = render(<Progress stops={[{ value: 10, tooltip: 'ten' }, { value: 20 }]} value={30} />);
        expect(container.querySelectorAll('.tick')).toHaveLength(2);
        expect(container.querySelectorAll('.stopTarget')).toHaveLength(1);
    });

    it('names a stop for screen readers, which take a name only together with a role', () => {
        const stops = [{ value: 10, ariaLabel: 'Build' }, { value: 20, ariaLabel: 'Tests', tooltip: '20%' }, { value: 30 }];
        const { container } = render(<Progress stops={stops} value={30} />);
        const marks = [...container.querySelectorAll('.stop')];
        expect(screen.getByRole('img', { name: 'Build' })).toBe(marks[0]);
        expect(screen.getByRole('group', { name: 'Tests' })).toBe(marks[1]);
        expect(marks[2]).not.toHaveAttribute('role');
    });

    it('shows the tooltip of a stop under the pointer', async () => {
        const { container } = render(<Progress stops={[{ value: 10, tooltip: 'ten' }]} value={30} />);
        expect(screen.queryByText('ten')).not.toBeInTheDocument();
        const trigger = container.querySelector('.stopTarget')?.parentElement as HTMLElement;
        fireEvent.pointerEnter(trigger);
        expect(await screen.findByText('ten')).toBeInTheDocument();
    });

    it('has the correct displayName', () => {
        expect(Progress.displayName).toBe('Progress');
    });
});
