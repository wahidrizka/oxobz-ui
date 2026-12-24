import { createRef } from 'react';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PieGauge } from './PieGauge';

const draw = (value: number) => {
    const { container } = render(<PieGauge value={value} />);
    return [...container.querySelectorAll('path')].map((path) => path.getAttribute('d'));
};

describe('PieGauge', () => {
    it('draws the ring alone at 0, below it, and for no number at all', () => {
        for (const value of [0, -5, NaN, Infinity]) expect(draw(value)).toHaveLength(1);
    });

    it('draws a slice clockwise from the top, and the whole pie from 100 on', () => {
        expect(draw(25)[1]).toBe('M 8 8 L 8 4 A 4 4 0 0 1 12 8 Z');
        expect(draw(75)[1]).toMatch(/^M 8 8 L 8 4 A 4 4 0 1 1 4 /);
        expect(draw(100)[1]).toBe(draw(250)[1]);
        expect(draw(100)[1]).toMatch(/^M8 4C/);
    });

    it('takes its size, color, place in the line, style, class and ref', () => {
        const ref = createRef<SVGSVGElement>();
        const { rerender } = render(
            <PieGauge ref={ref} align="top" aria-label="Half" className="mine" color="blue-900" size={24} style={{ margin: 2 }} value={50} />,
        );
        expect(ref.current).toHaveAttribute('aria-label', 'Half');
        expect(ref.current).toHaveClass('mine');
        expect(ref.current?.getAttribute('style')).toBe(
            'vertical-align: text-top; width: 24px; height: 24px; color: var(--ds-blue-900); margin: 2px;',
        );
        rerender(<PieGauge ref={ref} align="middle" height={10} size={24} value={50} width={30} />);
        expect(ref.current?.getAttribute('style')).toBe(
            'vertical-align: middle; width: 30px; height: 10px; color: currentcolor;',
        );
    });
});
