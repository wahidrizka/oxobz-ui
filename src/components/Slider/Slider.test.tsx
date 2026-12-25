import { readFileSync } from 'node:fs';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { createRef, useState } from 'react';
import { DisabledContext } from '../../utils/disabled-context';
import { Slider, type SliderProps } from './Slider';

const slot = (name: string) => document.querySelector<HTMLElement>(`[data-slot="${name}"]`);
const thumbs = () => screen.getAllByRole<HTMLInputElement>('slider');
const boxes = () => [...document.querySelectorAll<HTMLInputElement>('input[data-oxobz-input]')];
const press = (key: string, thumb = thumbs()[0], more = {}) => fireEvent.keyDown(thumb, { key, ...more });

/** jsdom has no layout: gives the track 200 pixels, and presses it at one of them. */
function pressTrack(clientX: number) {
    const track = slot('slider-control') as HTMLElement;
    const box = { left: 0, top: 0, right: 200, bottom: 8, width: 200, height: 8, x: 0, y: 0, toJSON: () => ({}) };
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue(box);
    track.hasPointerCapture = () => false;
    fireEvent.pointerDown(track, { button: 0, clientX });
}

describe('Slider', () => {
    // ── Rendering ──

    it('renders the parts of production, without a marker of our own', () => {
        const { container } = render(<Slider value={[50]} />);
        const parts = [...container.querySelectorAll('[data-slot]')].map((e) => e.getAttribute('data-slot'));
        expect(parts).toEqual(['slider', 'slider-control', 'slider-track', 'slider-indicator', 'slider-thumb']);
        expect(slot('slider')).toHaveAttribute('role', 'group');
        expect(container.querySelector('[data-version], [data-oxobz-slider]')).toBeNull();
    });

    it('fills from the start for one value, and between the two of a range', () => {
        const { rerender } = render(<Slider value={[50]} />);
        const fill = () => [slot('slider-indicator')?.style.insetInlineStart, slot('slider-indicator')?.style.width];
        expect(fill()).toEqual(['0px', '50%']);
        rerender(<Slider value={[25, 75]} />);
        expect(fill()).toEqual(['25%', '50%']);
    });

    it('renders one native range input per value', () => {
        const { rerender } = render(<Slider value={[25, 75]} />);
        expect(thumbs().map((e) => [e.type, e.value])).toEqual([['range', '25'], ['range', '75']]);
        rerender(<Slider value={40} />);
        expect(thumbs().map((e) => e.value)).toEqual(['40']);
    });

    it('starts with a single thumb at min without a value (two on Geist)', () => {
        render(<Slider min={10} showStartInput />);
        expect(thumbs().map((e) => e.value)).toEqual(['10']);
        expect(boxes()[0].value).toBe('10');
    });

    it('takes part in a form', () => {
        const { container } = render(
            <form>
                <Slider name="price" value={[25, 75]} />
            </form>,
        );
        expect(new FormData(container.querySelector('form') as HTMLFormElement).getAll('price')).toEqual(['25', '75']);
    });

    it('goes back to its first value with the form, unless that is prevented, and sends nothing while disabled', async () => {
        const slider = (disabled: boolean) => (
            <form data-testid="form">
                <Slider defaultValue={[30]} disabled={disabled} name="volume" />
            </form>
        );
        const { rerender } = render(slider(false));
        const form = screen.getByTestId<HTMLFormElement>('form');
        const later = () => act(() => new Promise((resolve) => setTimeout(resolve)));
        press('ArrowRight');
        form.addEventListener('reset', (event) => event.preventDefault(), { once: true });
        fireEvent.reset(form);
        await later();
        expect(new FormData(form).get('volume')).toBe('31');
        fireEvent.reset(form);
        await later();
        expect(new FormData(form).get('volume')).toBe('30');
        rerender(slider(true));
        expect(new FormData(form).has('volume')).toBe(false);
    });

    // ── Names for screen readers ──

    it('exposes min, max and the current value', () => {
        render(<Slider max={200} min={10} value={[40]} />);
        expect(thumbs()[0]).toHaveAttribute('min', '10');
        expect(thumbs()[0]).toHaveAttribute('max', '200');
        expect(thumbs()[0]).toHaveAttribute('aria-valuenow', '40');
    });

    it('says which end of a range a thumb is, or what the page wants to say', () => {
        const { rerender } = render(<Slider value={[25, 75]} />);
        expect(thumbs().map((e) => e.getAttribute('aria-valuetext'))).toEqual(['25 start range', '75 end range']);
        rerender(
            <Slider
                getAriaLabel={(index) => ['Lowest price', 'Highest price'][index]}
                getAriaValueText={(text) => `${text} dollars`}
                value={[25, 75]}
            />,
        );
        expect(screen.getByRole('slider', { name: 'Highest price' })).toHaveAttribute('aria-valuetext', '75 dollars');
    });

    it('has a label that names its thumb and takes a click', () => {
        const { rerender } = render(<Slider label="sound volume" value={[50]} />);
        expect(screen.getByLabelText('sound volume')).toBe(thumbs()[0]);
        expect(slot('slider')).not.toHaveAttribute('aria-label');
        expect(screen.getByText('sound volume').className).toContain('capitalize');
        rerender(<Slider bypassCasing label="sound volume" value={[50]} />);
        expect(screen.getByText('sound volume').className).not.toContain('capitalize');
    });

    it('has a label that names the first box when there is one, and the group', () => {
        const { container, rerender } = render(<Slider label="Price" showEndInput showStartInput value={[25, 75]} />);
        const target = () => container.querySelector('label')?.control;
        expect(target()).toBe(boxes()[0]);
        expect(boxes()[1].id).not.toBe(boxes()[0].id);
        expect(screen.getByRole('group', { name: 'Price' })).toBe(slot('slider'));
        rerender(<Slider label="Price" showEndInput value={[25, 75]} />);
        expect(target()).toBe(boxes()[0]);
        expect(boxes()[0]).toHaveAttribute('data-slot', 'slider-end-input');
        rerender(<Slider label="Price" value={[25, 75]} />);
        expect(target()).toBe(thumbs()[0]);
        expect(screen.getByRole('group', { name: 'Price' })).toBe(slot('slider'));
    });

    it('gives its own name to its thumbs as well (not on Geist)', () => {
        const { rerender } = render(<Slider aria-label="Volume" value={[50]} />);
        const names = () => screen.queryAllByRole('slider', { name: 'Volume' });
        expect(names()).toHaveLength(1);
        rerender(<Slider aria-label="Volume" value={[25, 75]} />);
        expect(names()).toHaveLength(2);
        rerender(<Slider label="Volume" showEndInput value={[50]} />);
        expect(names()).toHaveLength(1);
        rerender(<Slider label="Volume" value={[25, 75]} />);
        expect(names()).toHaveLength(2);
        rerender(<Slider aria-label="Volume" getAriaLabel={(index) => ['From', 'To'][index]} value={[25, 75]} />);
        expect(names()).toHaveLength(0);
        expect(screen.getByRole('slider', { name: 'To' })).toBe(thumbs()[1]);
    });

    it('names the box of a single value after the slider, which is no range', () => {
        const { rerender } = render(<Slider aria-label="Volume" showEndInput value={[50]} />);
        expect(boxes()[0]).toHaveAccessibleName('Volume');
        rerender(<Slider label="Loudness" showStartInput value={[50]} />);
        expect(boxes()[0]).toHaveAccessibleName('Loudness');
        rerender(<Slider showEndInput value={[50]} />);
        expect(boxes()[0]).toHaveAccessibleName('Value');
    });

    // ── Keyboard ──

    it.each([
        ['ArrowRight', {}, '51'],
        ['ArrowUp', {}, '51'],
        ['ArrowLeft', {}, '49'],
        ['ArrowDown', {}, '49'],
        ['ArrowRight', { shiftKey: true }, '60'],
        ['PageUp', {}, '60'],
        ['PageDown', {}, '40'],
        ['Home', {}, '20'],
        ['End', {}, '80'],
    ])('moves with %s %j to %s', (key, more, expected) => {
        render(<Slider defaultValue={[50]} max={80} min={20} />);
        expect(press(key, thumbs()[0], more)).toBe(false);
        expect(thumbs()[0].value).toBe(expected);
    });

    it('takes ten steps at a time with Page Up and Shift, whatever the step is', () => {
        const { rerender } = render(<Slider defaultValue={[500]} key="ours" max={1000} step={25} />);
        press('PageUp');
        expect(thumbs()[0].value).toBe('750');
        press('ArrowLeft', thumbs()[0], { shiftKey: true });
        expect(thumbs()[0].value).toBe('500');
        rerender(<Slider defaultValue={[500]} key="given" largeStep={100} max={1000} step={25} />);
        press('PageUp');
        expect(thumbs()[0].value).toBe('600');
    });

    it('honors a custom step', () => {
        render(<Slider defaultValue={[50]} step={10} />);
        press('ArrowRight');
        expect(thumbs()[0].value).toBe('60');
    });

    it('keeps the thumbs of a range in order', () => {
        render(<Slider defaultValue={[40, 60]} />);
        press('Home', thumbs()[1]);
        expect(thumbs().map((e) => e.value)).toEqual(['40', '40']);
    });

    // ── Values ──

    it('calls onValueChange and onValueCommitted with an array, also for a single number', () => {
        const onValueChange = vi.fn();
        const onValueCommitted = vi.fn();
        render(<Slider defaultValue={50} onValueChange={onValueChange} onValueCommitted={onValueCommitted} />);
        press('ArrowRight');
        expect(onValueChange).toHaveBeenCalledExactlyOnceWith([51], expect.objectContaining({ reason: 'keyboard' }));
        expect(onValueCommitted).toHaveBeenCalledExactlyOnceWith([51], expect.objectContaining({ reason: 'keyboard' }));
    });

    it('does not move on its own when it has a value', () => {
        const onValueChange = vi.fn();
        render(<Slider onValueChange={onValueChange} value={[50]} />);
        press('ArrowRight');
        expect(onValueChange).toHaveBeenCalledWith([51], expect.anything());
        expect(thumbs()[0].value).toBe('50');
    });

    it('follows a value of the page', () => {
        function Controlled() {
            const [value, setValue] = useState([50]);
            return <Slider onValueChange={setValue} value={value} />;
        }
        render(<Controlled />);
        press('ArrowRight');
        expect(thumbs()[0].value).toBe('51');
    });

    it('stays where it is when the page cancels a change', () => {
        render(<Slider defaultValue={[50]} onValueChange={(_, details) => details?.cancel()} />);
        press('ArrowRight');
        expect(thumbs()[0].value).toBe('50');
    });

    it('follows the pointer, and commits when it is let go of', () => {
        const onValueChange = vi.fn();
        const onValueCommitted = vi.fn();
        render(<Slider defaultValue={[10]} onValueChange={onValueChange} onValueCommitted={onValueCommitted} />);
        pressTrack(40);
        expect(onValueChange).toHaveBeenLastCalledWith([20], expect.objectContaining({ reason: 'track-press' }));
        fireEvent.pointerMove(document, { buttons: 1, clientX: 60 });
        expect(onValueChange).toHaveBeenLastCalledWith([30], expect.objectContaining({ reason: 'drag' }));
        expect(onValueCommitted).not.toHaveBeenCalled();
        fireEvent.pointerUp(document, { clientX: 60 });
        expect(onValueCommitted).toHaveBeenCalledExactlyOnceWith([30], expect.anything());
        expect(thumbs()[0].value).toBe('30');
    });

    it('runs from left to right on any page, and stands still in a native fieldset that is disabled', () => {
        const css = readFileSync('src/components/Slider/Slider.module.css', 'utf8');
        expect(css).toMatch(/\.row \{[^}]*direction: ltr/);
        expect(css).toMatch(/fieldset:disabled \.control \{\s+pointer-events: none/);
    });

    // ── Boxes ──

    const withBoxes: SliderProps = { showEndInput: true, showStartInput: true };

    it('shows the two values in small boxes, the last one for numbers only', () => {
        render(<Slider {...withBoxes} value={[25, 75]} />);
        expect(boxes().map((e) => [e.type, e.value, e.getAttribute('aria-label')])).toEqual([
            ['text', '25', 'Starting range value'],
            ['number', '75', 'Ending range value'],
        ]);
        expect(boxes()[0].parentElement?.className).toContain('small');
    });

    it('keeps the width of its boxes where there is little room, or the number is out of sight as on Geist', () => {
        const sheet = document.head.appendChild(document.createElement('style'));
        sheet.textContent = readFileSync('src/components/Slider/Slider.module.css', 'utf8');
        const { rerender } = render(<Slider showEndInput showStartInput value={[50, 75]} />);
        const widths = () => {
            const { minWidth, width } = getComputedStyle(slot('slider') as HTMLElement);
            return { minWidth, width };
        };
        for (const box of boxes()) expect(getComputedStyle(box.closest('.input') as Element).flexShrink).toBe('0');
        expect(widths()).toEqual({ minWidth: '0px', width: '216px' });
        rerender(<Slider fullWidth showEndInput value={[50]} />);
        expect(widths()).toEqual({ minWidth: '0px', width: '100%' });
        rerender(<Slider value={[50]} />);
        expect(widths().minWidth).toBe('216px');
        sheet.remove();
    });

    it('changes one value from its box, as typed', () => {
        const onValueChange = vi.fn();
        const onValueCommitted = vi.fn();
        render(
            <Slider
                {...withBoxes}
                onValueChange={onValueChange}
                onValueCommitted={onValueCommitted}
                value={[25, 75]}
            />,
        );
        const type = (box: number, value: string) => fireEvent.change(boxes()[box], { target: { value } });
        type(0, '3');
        expect(onValueChange).toHaveBeenLastCalledWith([3, 75], undefined);
        type(1, '750');
        expect(onValueChange).toHaveBeenLastCalledWith([25, 750], undefined);
        type(0, '');
        expect(onValueChange).toHaveBeenLastCalledWith([0, 75], undefined);
        expect(onValueCommitted).not.toHaveBeenCalled();
    });

    it('ignores a letter in a box, which makes the thumb vanish on Geist', () => {
        const onValueChange = vi.fn();
        render(<Slider {...withBoxes} onValueChange={onValueChange} value={[25, 75]} />);
        fireEvent.change(boxes()[0], { target: { value: '25a' } });
        expect(onValueChange).not.toHaveBeenCalled();
        expect(boxes()[0].value).toBe('25');
    });

    it('lets one type a fraction or a negative number, which comes out as another one on Geist', () => {
        const onValueChange = vi.fn();
        render(<Slider {...withBoxes} defaultValue={[1, 2]} min={-10} onValueChange={onValueChange} step={0.1} />);
        const [start] = boxes();
        /** As a visitor does: each character behind what the box shows by then. */
        const type = (text: string) => {
            fireEvent.change(start, { target: { value: '' } });
            onValueChange.mockClear();
            for (const letter of text) fireEvent.change(start, { target: { value: start.value.replace(/^0$/, '') + letter } });
        };
        type('9.05');
        expect(start.value).toBe('9.05');
        expect(onValueChange).toHaveBeenLastCalledWith([9.05, 2], undefined);
        type('-3');
        expect(start.value).toBe('-3');
        expect(onValueChange.mock.calls).toEqual([[[-3, 2], undefined]]);
        type('7.');
        fireEvent.blur(start);
        expect(start.value).toBe('7');
    });

    it('keeps boxes and thumbs together without a value of the page (not on Geist)', () => {
        render(<Slider {...withBoxes} defaultValue={[25, 75]} />);
        press('ArrowRight');
        expect(boxes().map((e) => e.value)).toEqual(['26', '75']);
        fireEvent.change(boxes()[1], { target: { value: '60' } });
        expect(thumbs().map((e) => e.value)).toEqual(['26', '60']);
    });

    it('shows a single value in both boxes (nothing in the last one on Geist)', () => {
        const onValueChange = vi.fn();
        render(<Slider {...withBoxes} onValueChange={onValueChange} value={[50]} />);
        expect(boxes().map((e) => e.value)).toEqual(['50', '50']);
        fireEvent.change(boxes()[1], { target: { value: '60' } });
        expect(onValueChange).toHaveBeenLastCalledWith([60], undefined);
    });

    // ── Disabled ──

    it('is disabled with its boxes, also inside a disabled fieldset', () => {
        const check = () => {
            expect(slot('slider')).toHaveAttribute('data-disabled');
            for (const field of [...thumbs(), ...boxes()]) expect(field).toBeDisabled();
        };
        const { rerender } = render(<Slider {...withBoxes} disabled value={[25, 75]} />);
        check();
        rerender(
            <DisabledContext.Provider value>
                <Slider {...withBoxes} value={[25, 75]} />
            </DisabledContext.Provider>,
        );
        check();
    });

    it('stays where it is while disabled', () => {
        const onValueChange = vi.fn();
        render(<Slider defaultValue={[50]} disabled onValueChange={onValueChange} />);
        pressTrack(40);
        expect(onValueChange).not.toHaveBeenCalled();
    });

    // ── className, rest, ref ──

    it('gives className, fullWidth and other attributes to the slider itself', () => {
        const { rerender } = render(<Slider className="custom" id="bandwidth" style={{ opacity: 0.9 }} value={[50]} />);
        expect(slot('slider')?.className).toBe('root custom');
        expect(slot('slider')).toHaveAttribute('id', 'bandwidth');
        expect(slot('slider')).toHaveStyle({ opacity: '0.9' });
        rerender(<Slider fullWidth value={[50]} />);
        expect(slot('slider')?.className).toBe('root fullWidth');
    });

    it('forwards ref to the slider itself', () => {
        const ref = createRef<HTMLDivElement>();
        render(<Slider ref={ref} value={[50]} />);
        expect(ref.current).toBe(slot('slider'));
    });

    it('has the correct displayName', () => {
        expect(Slider.displayName).toBe('Slider');
    });
});
