import { act, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

    it('shows a clear button, reachable with Tab, while there is text', () => {
        show({ defaultValue: 'Some text' });
        expect(wrapper().className).toContain('noSuffixStyle');
        expect(suffix()).toContainElement(clearButton());
        expect(clearButton()).toHaveTextContent('Esc');
        expect(clearButton()).toHaveAttribute('type', 'button');
        expect(clearButton()).not.toHaveAttribute('tabindex');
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

    it('keeps the text of a disabled field, and its button out of the tab order', () => {
        const onClear = vi.fn();
        show({ defaultValue: 'Some text', disabled: true, onClear });
        expect(field()).toBeDisabled();
        expect(clearButton()).toHaveAttribute('tabindex', '-1');
        fireEvent.click(clearButton());
        expect(field()).toHaveValue('Some text');
        expect(onClear).not.toHaveBeenCalled();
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

    it('keeps Escape for itself in an empty field too, but clears nothing', () => {
        const onChange = vi.fn();
        const onClear = vi.fn();
        show({ onChange, onClear });
        expect(escape().defaultPrevented).toBe(true);
        expect(onChange).not.toHaveBeenCalled();
        expect(onClear).not.toHaveBeenCalled();
        expect(field()).toHaveFocus();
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

    it('gives the label the width of the field, also after the window grew again', () => {
        let resize = () => {};
        const observe = vi.fn();
        vi.stubGlobal(
            'ResizeObserver',
            class {
                constructor(callback: () => void) {
                    resize = callback;
                }
                observe = observe;
                disconnect = vi.fn();
            },
        );
        const { container, rerender } = render(<ClearableInput label="Email" />);
        expect(observe).toHaveBeenCalledWith(container);

        let room = 300;
        // As in a browser: a width of its own keeps the field from growing.
        vi.spyOn(wrapper(), 'getBoundingClientRect').mockImplementation(
            () => ({ width: Math.min(room, parseFloat(wrapper().style.width) || room) }) as DOMRect,
        );
        act(() => resize());
        expect(field().closest('label')).toHaveStyle({ width: '300px' });
        room = 800;
        act(() => resize());
        expect(field().closest('label')).toHaveStyle({ width: '800px' });

        rerender(<ClearableInput label="Email" width={200} />);
        expect(field().closest('label')).toHaveStyle({ width: '200px' });
        expect(wrapper()).toHaveStyle({ width: '200px' });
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
