import { readFileSync } from 'node:fs';
import { act, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { ClearableInput, type ClearableInputProps } from './ClearableInput';

const field = () => screen.getByRole<HTMLInputElement>('textbox');
const wrapper = () => field().parentElement!;
const suffix = () => document.querySelector('[data-oxobz-input-suffix]');
const clearButton = () => document.querySelector('button')!;
const show = (props: ClearableInputProps = {}) =>
    render(<ClearableInput aria-label="Demo clearable input" {...props} />);
/** Presses Escape and returns the event, to see whether the browser's own action was stopped. */
const escape = () => {
    const event = createEvent.keyDown(field(), { key: 'Escape' });
    fireEvent(field(), event);
    return event;
};

afterEach(() => vi.unstubAllGlobals());

describe('ClearableInput', () => {
    // ── Clear button ──

    it('has no suffix while the field is empty', () => {
        show();
        expect(wrapper()).toHaveAttribute('data-version', 'v1');
        expect(wrapper().className).not.toContain('suffix');
        expect(suffix()).toBeNull();
    });

    it('shows a clear button while there is text, for the mouse: the keyboard has Escape', () => {
        show({ defaultValue: 'Some text' });
        expect(wrapper().className).toContain('noSuffixStyle');
        expect(suffix()).toContainElement(clearButton());
        expect(clearButton()).toHaveTextContent('Esc');
        expect(clearButton()).toHaveAttribute('type', 'button');
        expect(clearButton()).toHaveAttribute('tabindex', '-1');
        fireEvent.change(field(), { target: { value: '' } });
        expect(suffix()).toBeNull();
    });

    it('shows it for text that the browser restored before React took over', () => {
        const host = document.createElement('div');
        document.body.append(host);
        const spy = vi
            .spyOn(HTMLInputElement.prototype, 'value', 'get')
            .mockReturnValue('restored');
        render(<ClearableInput aria-label="Demo" />, { container: host });
        spy.mockRestore();
        expect(clearButton()).toBeInTheDocument();
    });

    it('can leave the clear button out', () => {
        show({ defaultValue: 'Some text', showClearButton: false });
        expect(suffix()).toBeNull();
        escape();
        expect(field()).toHaveValue('');
    });

    it('keeps the text of a disabled field', () => {
        const onClear = vi.fn();
        show({ defaultValue: 'Some text', disabled: true, onClear });
        expect(field()).toBeDisabled();
        fireEvent.click(clearButton());
        expect(field()).toHaveValue('Some text');
        expect(onClear).not.toHaveBeenCalled();
    });

    it('keeps the text of a field that is read only, and has no button there', () => {
        const onClear = vi.fn();
        show({ defaultValue: 'Some text', onClear, readOnly: true });
        expect(suffix()).toBeNull();
        escape();
        expect(field()).toHaveValue('Some text');
        expect(onClear).not.toHaveBeenCalled();
    });

    it('follows a new defaultValue', () => {
        const { rerender } = show({ defaultValue: '' });
        rerender(<ClearableInput aria-label="Demo clearable input" defaultValue="Some text" />);
        expect(clearButton()).toBeInTheDocument();
    });

    it('follows what a reset of its form puts back', async () => {
        render(
            <form>
                <ClearableInput aria-label="Demo" />
            </form>,
        );
        fireEvent.change(field(), { target: { value: 'a' } });
        expect(clearButton()).toBeInTheDocument();
        field().form!.reset();
        await waitFor(() => expect(clearButton()).toBeNull());
    });

    it('puts a suffix of its own in front of the clear button', () => {
        show({ defaultValue: 'Some text', suffix: '.com' });
        const group = suffix()?.querySelector('[data-suffix-group]');
        expect(group).toHaveTextContent('.comEsc');
        expect(group).toContainElement(clearButton());
    });

    // ── Clearing ──

    it.each([
        ['the button', () => fireEvent.click(clearButton())],
        ['Escape', escape],
    ])('clears with %s, tells the page and focuses the field', (_name, clear) => {
        const calls: string[] = [];
        show({
            defaultValue: 'hello',
            onChange: (event) => calls.push(`onChange "${event.target.value}"`),
            onClear: () => calls.push('onClear'),
        });
        const focus = vi.spyOn(field(), 'focus');
        clear();
        expect(field()).toHaveValue('');
        expect(calls).toEqual(['onChange ""', 'onClear']);
        expect(focus).toHaveBeenCalledWith({ preventScroll: false });
    });

    it('tells the page as well after its form was reset', () => {
        const onChange = vi.fn();
        render(
            <form>
                <ClearableInput aria-label="Demo" defaultValue="hello" onChange={onChange} />
            </form>,
        );
        escape();
        field().form!.reset();
        expect(field()).toHaveValue('hello');
        escape();
        expect(field()).toHaveValue('');
        expect(onChange).toHaveBeenCalledTimes(2);
    });

    it('clears a controlled value (With Clear Callback docs example)', () => {
        const onChange = vi.fn();
        const onClear = vi.fn();
        const { rerender } = show({ onChange, onClear, value: 'hello' });
        escape();
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onClear).toHaveBeenCalledTimes(1);
        rerender(<ClearableInput aria-label="Demo" onChange={onChange} value="" />);
        expect(field()).toHaveValue('');
        expect(suffix()).toBeNull();
    });

    it('does not scroll the field into view with scrollOnClear={false}', () => {
        show({ defaultValue: 'hello', scrollOnClear: false });
        const focus = vi.spyOn(field(), 'focus');
        escape();
        expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    });

    it('leaves Escape to a dialog around it while there is nothing to clear, unlike Geist', () => {
        const onClear = vi.fn();
        const { rerender } = show({ onClear });
        expect(escape().defaultPrevented).toBe(false);
        fireEvent.change(field(), { target: { value: 'a' } });
        expect(escape().defaultPrevented).toBe(true);
        expect(onClear).toHaveBeenCalledTimes(1);
        rerender(<ClearableInput aria-label="Demo" onChange={() => {}} readOnly value="a" />);
        expect(escape().defaultPrevented).toBe(false);
    });

    it('leaves Escape to an input method that is still putting a word together', () => {
        show({ defaultValue: 'hello' });
        fireEvent.keyDown(field(), { key: 'Escape', isComposing: true });
        expect(field()).toHaveValue('hello');
    });

    it('leaves Escape alone when the page has handled it', () => {
        show({ defaultValue: 'hello', onKeyDown: (event) => event.preventDefault() });
        escape();
        expect(field()).toHaveValue('hello');
    });

    // ── Label ──

    it('takes its name from aria-label, then the label, then the title', () => {
        const { rerender } = render(<ClearableInput label="Email" title="Your email" />);
        expect(field()).toHaveAttribute('aria-label', 'Email');
        expect(field().closest('label')).toHaveTextContent('Email');
        rerender(<ClearableInput aria-label="Address" label="Email" />);
        expect(field()).toHaveAttribute('aria-label', 'Address');
        rerender(<ClearableInput title="Your email" />);
        expect(field()).toHaveAttribute('aria-label', 'Your email');
    });

    // ── Width ──

    describe('width', () => {
        // The layout of a browser in short: the content is 204px wide and 74px more
        // with the clear button, and counts in a flex row but not in a block.
        let room: number;
        let inRow: boolean;
        const widthOf = ({ style }: HTMLElement) => {
            const content = (clearButton() ? 278 : 204) + (parseFloat(style.paddingRight) || 0);
            return Math.min(room, parseFloat(style.width) || (inRow ? content : room));
        };
        const nextFrame = vi.fn((callback: FrameRequestCallback) => callback(0));
        let resize = () => {};

        beforeEach(() => {
            room = 900;
            inRow = true;
            nextFrame.mockClear();
            vi.stubGlobal('requestAnimationFrame', nextFrame);
            vi.stubGlobal(
                'ResizeObserver',
                class {
                    constructor(callback: (entries: { contentRect: { width: number } }[]) => void) {
                        resize = () => act(() => callback([{ contentRect: { width: room } }]));
                    }
                    observe = vi.fn();
                    disconnect = vi.fn();
                },
            );
            vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
                this: HTMLElement,
            ) {
                return widthOf(this);
            });
            const real = getComputedStyle;
            vi.stubGlobal('getComputedStyle', (element: HTMLElement, pseudo?: string) => {
                const style = real(element, pseudo);
                if (element.matches('[data-oxobz-input-wrapper]')) {
                    Object.defineProperty(style, 'width', { value: `${widthOf(element)}px` });
                }
                return style;
            });
        });
        afterEach(() => vi.restoreAllMocks());

        it('stays that of the content when the clear button comes in, for the label too', () => {
            render(<ClearableInput label="Email" />);
            const label = field().closest('label');
            expect(label).toHaveStyle({ width: '204px' });
            fireEvent.change(field(), { target: { value: 'a' } });
            for (room of [900, 500, 900]) {
                resize();
                expect(label).toHaveStyle({ width: '204px' });
            }
        });

        it('follows the space around it again once that changes, also from a row to a column', () => {
            inRow = false;
            render(<ClearableInput label="Email" />);
            expect(wrapper()).toHaveStyle({ width: '900px' });
            resize();
            room = 300;
            resize();
            expect(wrapper().style.width).toBe('');
            inRow = true;
            room = 800;
            resize();
            expect(wrapper()).toHaveStyle({ width: '204px' });
            inRow = false;
            room = 300;
            resize();
            expect(wrapper().style.width).toBe('');
        });

        it('is measured as soon as a field shows that was hidden at first', () => {
            room = 0;
            render(<ClearableInput label="Email" />);
            expect(wrapper().style.width).toBe('');
            room = 900;
            resize();
            expect(wrapper()).toHaveStyle({ width: '204px' });
        });

        it('is not measured again when only the height around it changes', () => {
            render(<ClearableInput label="Email" />);
            resize();
            resize();
            expect(nextFrame).not.toHaveBeenCalled();
            room = 500;
            resize();
            expect(nextFrame).toHaveBeenCalledTimes(1);
        });

        it('can be given', () => {
            render(<ClearableInput label="Email" width={200} />);
            expect(field().closest('label')).toHaveStyle({ width: '200px' });
            expect(wrapper()).toHaveStyle({ width: '200px' });
        });
    });

    // ── cmdk (With Cmdk docs example) ──

    it('shows the ⌘ K hint in place of the button, turning into Esc with text', () => {
        show({ cmdk: true });
        const hint = suffix()?.firstElementChild;
        expect(clearButton()).toBeNull();
        expect(hint?.querySelectorAll('[data-oxobz-kbd]')).toHaveLength(2);
        expect(hint).toHaveAttribute('aria-label', 'Press Cmd + K to open the Command Menu');
        expect(hint).toHaveAttribute('data-animate', 'false');

        fireEvent.focus(field());
        expect(hint).toHaveAttribute('data-animate', 'false');

        fireEvent.change(field(), { target: { value: 'cari' } });
        expect(hint).toHaveAttribute('aria-label', 'Press Esc to clear');
        expect(hint).toHaveAttribute('data-animate', 'true');
    });

    it('hides the hint below 960px only, not at 960px itself', () => {
        const css = readFileSync('src/components/ClearableInput/ClearableInput.module.css', 'utf8');
        expect(css).toMatch(/@media \(width < 960px\) \{\s+\.cmdkHint \{\s+display: none/);
    });

    // ── className, ref, displayName ──

    it('passes className to the frame and ref to the input', () => {
        const ref = createRef<HTMLInputElement>();
        show({ className: 'custom', ref });
        expect(wrapper().className).toContain('custom');
        expect(ref.current).toBe(field());
    });

    it('has the correct displayName', () => {
        expect(ClearableInput.displayName).toBe('ClearableInput');
    });
});
