import { act, createEvent, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { MiddleTruncate, type MiddleTruncateProps } from './MiddleTruncate';

/** A box in which `width` characters fit: every character on the canvas is 10px wide. */
let width = 0;
let canvas: { font: string; letterSpacing?: string };
const measured: string[] = [];
let resize: () => void;
const disconnect = vi.fn();

beforeEach(() => {
    width = 1000;
    canvas = { font: '', letterSpacing: '0px' };
    measured.length = 0;
    disconnect.mockClear();
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => width * 10);
    vi.stubGlobal(
        'OffscreenCanvas',
        class {
            getContext() {
                return Object.assign(canvas, {
                    measureText: (text: string) => {
                        measured.push(text);
                        return { width: [...text].length * (10 + parseFloat(canvas.letterSpacing ?? '0')) };
                    },
                });
            }
        },
    );
    vi.stubGlobal(
        'ResizeObserver',
        class {
            constructor(callback: () => void) {
                resize = callback;
            }
            observe() {}
            disconnect = disconnect;
        },
    );
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) => setTimeout(callback));
    vi.stubGlobal('cancelAnimationFrame', clearTimeout);
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

const renderIn = (characters: number, props: MiddleTruncateProps) => {
    width = characters;
    const result = render(<MiddleTruncate {...props} />);
    const root = result.container.firstElementChild as HTMLElement;
    return { ...result, root, visible: () => root.lastElementChild as HTMLElement };
};

const nextFrame = () => act(() => new Promise((resolve) => setTimeout(resolve, 5)));

describe('MiddleTruncate', () => {
    // ── The text fits ──

    it('shows a text that fits as it is, with an unseen copy that gives the box its width', () => {
        const { root, visible } = renderIn(11, { value: 'hello-world' });
        expect(root.tagName).toBe('SPAN');
        expect(root.getAttributeNames()).toEqual(['class']);
        expect(root.children).toHaveLength(2);
        expect(root.firstElementChild).toHaveAttribute('aria-hidden', 'true');
        expect(root.firstElementChild?.className).toContain('sizer');
        expect(root.firstElementChild).toHaveTextContent('hello-world');
        expect(visible()).toHaveTextContent('hello-world');
        expect(visible()).not.toHaveAttribute('aria-hidden');
    });

    it('shows the whole text in a box without a width', () => {
        expect(renderIn(0, { value: 'hello-world' }).visible()).toHaveTextContent('hello-world');
    });

    // ── The text does not fit ──

    it('keeps the start and the end, and gives the start the odd character', () => {
        const { visible } = renderIn(8, { value: 'abcdefghijklmnop' });
        expect([...visible().children].map((part) => part.textContent)).toEqual(['abcd', '…', 'nop']);
    });

    it('gives screen readers the whole text, and the pointer a tooltip with it', () => {
        const { root, visible } = renderIn(5, { value: 'hello-world' });
        expect(root).toHaveAttribute('title', 'hello-world');
        expect(root.firstElementChild).toHaveTextContent('hello-world');
        expect(root.firstElementChild?.className).toContain('oxobz-sr-only');
        expect(root.firstElementChild).not.toHaveAttribute('aria-hidden');
        expect(visible()).toHaveAttribute('aria-hidden', 'true');
    });

    it('leaves the ellipsis alone when nothing else fits', () => {
        expect(renderIn(0.5, { value: 'hello-world' }).visible()).toHaveTextContent(/^…$/);
    });

    it('does not cut an emoji in two', () => {
        const family = '👩‍👩‍👧‍👦'; // seven code points
        const value = `${family}bcdefghijk${family}`;
        const parts = (characters: number) => {
            const { visible, unmount } = renderIn(characters, { value });
            const texts = [...visible().children].map((part) => part.textContent);
            unmount();
            return texts;
        };
        expect(parts(15)).toEqual([family, '…', family]);
        expect(parts(14)).toEqual([family, '…', '']);
    });

    it('measures the text the way CSS shows it', () => {
        renderIn(5, { value: 'two  words', style: { textTransform: 'uppercase' } });
        expect(measured[0]).toBe('TWO WORDS');
    });

    it.each([
        ['a canvas that knows letter spacing', '0px'],
        ['a canvas that does not, as in Safari', undefined],
    ])('counts the space between the letters on %s', async (_name, letterSpacing) => {
        canvas = letterSpacing ? { font: '', letterSpacing } : { font: '' };
        const fonts = new EventTarget();
        Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
        const { visible } = renderIn(8, { value: 'abcdef', style: { letterSpacing: '10px' } });
        // The canvas of the test before is still in use.
        fonts.dispatchEvent(new Event('loadingdone'));
        await nextFrame();
        expect(visible()).toHaveTextContent('ab…f');
        Reflect.deleteProperty(document, 'fonts');
    });

    // ── Later changes ──

    it('follows the width of its box', async () => {
        const { visible } = renderIn(5, { value: 'hello-world' });
        expect(visible()).toHaveTextContent('he…ld');
        width = 20;
        resize();
        await nextFrame();
        expect(visible()).toHaveTextContent('hello-world');
    });

    it('measures again when a font has arrived', async () => {
        const fonts = new EventTarget();
        Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
        const { visible } = renderIn(20, { value: 'hello-world' });
        width = 5;
        fonts.dispatchEvent(new Event('loadingdone'));
        await nextFrame();
        expect(visible()).toHaveTextContent('he…ld');
        Reflect.deleteProperty(document, 'fonts');
    });

    it('stops watching when it goes away', async () => {
        const { unmount } = renderIn(5, { value: 'hello-world' });
        resize();
        unmount();
        expect(disconnect).toHaveBeenCalled();
        measured.length = 0;
        await nextFrame();
        expect(measured).toEqual([]);
    });

    it('takes a new value', () => {
        const { rerender, visible } = renderIn(5, { value: 'hello-world' });
        rerender(<MiddleTruncate value="abc" />);
        expect(visible()).toHaveTextContent('abc');
        rerender(<MiddleTruncate value="0123456789" />);
        expect(visible()).toHaveTextContent('01…89');
    });

    // ── Copying ──

    /** Copies what is selected and returns what a handler put on the clipboard. */
    const copy = (root: HTMLElement) => {
        const setData = vi.fn();
        const event = createEvent.copy(root, { clipboardData: { setData } });
        fireEvent(root, event);
        return { copied: setData.mock.calls[0]?.[1], prevented: event.defaultPrevented };
    };
    const select = (from: Node, fromOffset: number, to: Node, toOffset: number) => {
        const range = document.createRange();
        range.setStart(from, fromOffset);
        range.setEnd(to, toOffset);
        getSelection()!.removeAllRanges();
        getSelection()!.addRange(range);
    };

    it('copies what the ellipsis stands for, and only as far as the selection goes', () => {
        const { root, visible } = renderIn(7, { value: 'abcdefghijklmnop' });
        const [start, , end] = [...visible().children].map((part) => part.firstChild!);
        select(start, 0, end, 3);
        expect(copy(root)).toEqual({ copied: 'abcdefghijklmnop', prevented: true });
        select(start, 1, end, 1);
        expect(copy(root)).toEqual({ copied: 'bcdefghijklmn', prevented: true });
    });

    it('copies the whole text when a triple click selects up to the next element', () => {
        const { root, visible } = renderIn(7, { value: 'abcdefghijklmnop' });
        select(visible().firstElementChild!.firstChild!, 0, root.parentElement!, 1);
        expect(copy(root).copied).toBe('abcdefghijklmnop');
    });

    it('leaves the copying to the browser when nothing is missing or more is selected', () => {
        const { root, visible, container } = renderIn(7, { value: 'abcdefghijklmnop' });
        const start = visible().firstElementChild!.firstChild!;
        select(start, 0, start, 2);
        expect(copy(root)).toEqual({ copied: undefined, prevented: false });

        container.append('after');
        select(start, 0, container.lastChild!, 5);
        expect(copy(root)).toEqual({ copied: undefined, prevented: false });
    });

    it('leaves the clipboard to an onCopy that prevents the default', () => {
        const onCopy = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
        const { root, visible } = renderIn(7, { value: 'abcdefghijklmnop', onCopy });
        getSelection()!.selectAllChildren(visible());
        expect(copy(root).copied).toBeUndefined();
        expect(onCopy).toHaveBeenCalledTimes(1);
    });

    // ── Props of the element ──

    it('appends a custom className after its own', () => {
        const { root } = renderIn(20, { value: 'hello-world', className: 'custom-truncate' });
        expect(root.className).toMatch(/^wrapper custom-truncate$/);
    });

    it('forwards the ref and other attributes, also a title of your own', () => {
        const ref = createRef<HTMLSpanElement>();
        width = 5;
        const { container } = render(
            <MiddleTruncate aria-label="Branch" id="t-1" ref={ref} title="Mine" value="hello-world" />,
        );
        expect(ref.current).toBe(container.firstElementChild);
        expect(ref.current).toHaveAttribute('id', 't-1');
        expect(ref.current).toHaveAttribute('aria-label', 'Branch');
        expect(ref.current).toHaveAttribute('title', 'Mine');
    });

    it('has the correct displayName', () => {
        expect(MiddleTruncate.displayName).toBe('MiddleTruncate');
    });
});
