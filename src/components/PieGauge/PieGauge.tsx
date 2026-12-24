import { forwardRef, type SVGProps } from 'react';

export interface PieGaugeProps extends Omit<SVGProps<SVGSVGElement>, 'ref' | 'color' | 'width' | 'height'> {
    /** Percentage from 0 to 100. */
    value: number;
    /** A color of the system, such as `blue-900`. @default 'currentColor' */
    color?: string;
    /** Width and height in pixels. @default 16 */
    size?: number;
    width?: number | string;
    height?: number | string;
    /** Where the icon stands in a line of text. */
    align?: 'top' | 'middle' | 'bottom';
}

const RING =
    'M8 1C11.866 1 15 4.13401 15 8C15 11.866 11.866 15 8 15C4.13401 15 1 11.866 1 8C1 4.13401 4.13401 1 8 1ZM8 2.5C4.96243 2.5 2.5 4.96243 2.5 8C2.5 11.0376 4.96243 13.5 8 13.5C11.0376 13.5 13.5 11.0376 13.5 8C13.5 4.96243 11.0376 2.5 8 2.5Z';
const FULL =
    'M8 4C10.2091 4 12 5.79086 12 8C12 10.2091 10.2091 12 8 12C5.79086 12 4 10.2091 4 8C4 5.79086 5.79086 4 8 4Z';

/** The slice, clockwise from the top. */
function slice(value: number) {
    if (value <= 0) return null;
    if (value >= 100) return FULL;
    const angle = -Math.PI / 2 + (value / 100) * 2 * Math.PI;
    return `M 8 8 L 8 4 A 4 4 0 ${value > 50 ? 1 : 0} 1 ${8 + 4 * Math.cos(angle)} ${8 + 4 * Math.sin(angle)} Z`;
}

/** A percentage as an icon: a pie inside a ring. */
export const PieGauge = forwardRef<SVGSVGElement, PieGaugeProps>(
    ({ value, color = 'currentColor', size, width, height, align, style, ...props }, ref) => {
        const d = slice(Number.isFinite(value) ? value : 0);
        return (
            <svg
                ref={ref}
                data-glyph="circular"
                data-testid="geist-icon"
                height={16}
                strokeLinejoin="round"
                style={{
                    // Production says "middle" for the middle one, which lets `text-` stay out there too.
                    verticalAlign: align && (align === 'middle' ? align : `text-${align}`),
                    width: width ?? size,
                    height: height ?? size,
                    color: color === 'currentColor' ? color : `var(--ds-${color})`,
                    ...style,
                }}
                viewBox="0 0 16 16"
                width={16}
                {...props}
            >
                <path d={RING} fill="currentColor" />
                {d ? <path d={d} fill="currentColor" /> : null}
            </svg>
        );
    },
);

PieGauge.displayName = 'PieGauge';
