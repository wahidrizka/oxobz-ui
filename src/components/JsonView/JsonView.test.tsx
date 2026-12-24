import { act, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { createRef, StrictMode } from 'react';
import { JsonView, makeJsonViewHighlightPattern, type JsonValue } from './JsonView';

const sampleData: JsonValue = {
    deployment: { id: 'dpl_1', state: 'ready' },
    request: {
        method: 'GET',
        path: '/api/search',
        status: 200,
        durationMs: 42,
    },
    cached: false,
    error: null,
};

/** The item of a field, by the label it has for screen readers. */
const item = (name: string) => screen.getByRole('treeitem', { name });
const labels = () => screen.getAllByRole('treeitem').map((node) => node.getAttribute('aria-label'));
const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
const toggleOf = (name: string) => item(name).querySelector<HTMLElement>('[data-json-node-toggle]')!;

describe('JsonView', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    // ── Rendering ──

    it('renders a span around a role="tree" named JSON, with nothing of its own on it', () => {
        const { container } = render(<JsonView data={sampleData} />);
        const root = container.firstElementChild!;
        expect(root.tagName).toBe('SPAN');
        expect(root.getAttributeNames()).toEqual(['class']);
        expect(root.firstElementChild).toBe(screen.getByRole('tree', { name: 'JSON' }));
    });

    it('renders the root as a JSON object on level 1', () => {
        render(<JsonView data={sampleData} />);
        const root = item('JSON object');
        expect(root).toHaveAttribute('aria-level', '1');
        expect(root).toHaveAttribute('aria-posinset', '1');
        expect(root).toHaveAttribute('aria-setsize', '1');
        expect(root).toHaveAttribute('data-json-tree-label', 'JSON object');
        expect(root.className).toContain('root');
    });

    it('counts the fields of an object for screen readers', () => {
        render(<JsonView data={sampleData} />);
        const cached = item('cached: false');
        expect(cached).toHaveAttribute('aria-level', '2');
        expect(cached).toHaveAttribute('aria-posinset', '3');
        expect(cached).toHaveAttribute('aria-setsize', '4');
    });

    // ── defaultExpandDepth ──

    it('opens three levels by default', () => {
        render(<JsonView data={{ a: { b: { c: { d: 1 } } } }} />);
        expect(item('b: object')).toHaveAttribute('aria-expanded', 'true');
        expect(item('c: object')).toHaveAttribute('aria-expanded', 'false');
    });

    it('defaultExpandDepth={1} opens the root and leaves its fields closed', () => {
        render(<JsonView data={sampleData} defaultExpandDepth={1} />);
        expect(item('JSON object')).toHaveAttribute('aria-expanded', 'true');
        expect(item('deployment: object')).toHaveAttribute('aria-expanded', 'false');
        expect(item('deployment: object')).toHaveTextContent('deployment: {…},');
    });

    it('defaultExpandDepth={0} shows one closed line', () => {
        const { container } = render(<JsonView data={sampleData} defaultExpandDepth={0} />);
        expect(labels()).toEqual(['JSON object']);
        expect(item('JSON object')).toHaveAttribute('aria-expanded', 'false');
        expect(container).toHaveTextContent('{…}');
    });

    // ── One line ──

    it('keeps an object with one short value on its line', () => {
        const { container } = render(<JsonView data={{ a: { foo: 'bar' }, b: 1 }} />);
        expect(container.textContent).toBe('{a: { foo: "bar" },b: 1}');
        const line = container.querySelector('[data-json-inline-expanded]')!;
        expect(line.textContent).toBe('a: { foo: "bar" },');
        expect(item('a: object')).toHaveAttribute('aria-expanded', 'true');
        expect(item('foo: bar').className).not.toContain('nested');
    });

    it.each([
        ['50 characters', 'x'.repeat(41), true],
        ['51 characters', 'x'.repeat(42), false],
    ])('counts the whole line: %s', (_name, value, fits) => {
        const { container } = render(<JsonView data={{ a: value }} />);
        expect(container.querySelector('[data-json-inline-expanded]') !== null).toBe(fits);
    });

    it('gives an array, or an object that holds another one, more than one line', () => {
        const { container } = render(<JsonView data={{ a: ['x'], b: { c: { d: [1, 2] } } }} />);
        expect(container.querySelector('[data-json-inline-expanded]')).toBeNull();
    });

    // ── Values ──

    it('writes a comma after every field except the last', () => {
        render(<JsonView data={sampleData} />);
        expect(item('cached: false').textContent).toBe('cached: false,');
        expect(item('error: null').textContent).toBe('error: null');
    });

    it('writes text as JSON does, and reads it out as it is', () => {
        render(<JsonView data={{ a: 'one\n"two"', b: 1 }} />);
        const field = screen.getAllByRole('treeitem')[1];
        expect(field.textContent).toBe('a: "one\\n\\"two\\"",');
        expect(field).toHaveAttribute('aria-label', 'a: one\n"two"');
    });

    it('gives each kind of value its own color', () => {
        render(<JsonView data={sampleData} />);
        const value = (name: string) => item(name).firstElementChild!.lastElementChild!;
        expect(value('method: GET').className).toContain('string');
        expect(value('status: 200').className).toContain('number');
        expect(value('cached: false').className).toContain('boolean');
        expect(value('error: null').className).toContain('muted');
    });

    it('numbers the items of an array', () => {
        const { container } = render(<JsonView data={{ flags: ['a', 'b'] }} />);
        expect(item('flags: array')).toHaveAttribute('aria-expanded', 'true');
        expect(item('0: a').textContent).toBe('0: "a",');
        expect(container.textContent).toBe('{flags: [0: "a",1: "b"]}');
    });

    it('shows a value that is no object at all', () => {
        const { container } = render(<JsonView data="text" />);
        expect(item('text')).toHaveAttribute('tabindex', '0');
        expect(container.textContent).toBe('"text"');
    });

    it('shows an empty object and an empty array on one line, with nothing to open', () => {
        const { container } = render(<JsonView data={{ a: {}, b: [], c: 1 }} />);
        expect(container.textContent).toBe('{a: {},b: [],c: 1}');
        expect(item('a: object').children).toHaveLength(1);
        expect(item('b: array').children).toHaveLength(1);
        expect(item('a: object')).not.toHaveAttribute('aria-expanded');
        expect(toggleOf('a: object')).toBeNull();
    });

    it('opens data that contains itself one level at a time', () => {
        const data: { [key: string]: JsonValue } = { name: 'a' };
        data.self = data;
        render(<JsonView data={data} defaultExpandDepth={1} />);
        fireEvent.click(toggleOf('self: object'));
        expect(screen.getAllByRole('treeitem', { name: 'self: object' })).toHaveLength(2);
    });

    it('shows a bigint, which JSON.stringify refuses', () => {
        const data = JSON.parse('{"a":1,"b":2}', (key, value) => (key === 'a' ? BigInt('12345678901234567890') : value));
        render(<JsonView data={data} />);
        expect(item('a: 12345678901234567890').textContent).toBe('a: 12345678901234567890,');
    });

    // ── Mouse ──

    it('opens and closes an object with a click, which also takes the focus', () => {
        render(<JsonView data={sampleData} defaultExpandDepth={1} />);
        fireEvent.click(toggleOf('deployment: object'));
        expect(item('deployment: object')).toHaveAttribute('aria-expanded', 'true');
        expect(item('deployment: object')).toHaveFocus();
        expect(item('id: dpl_1')).toBeInTheDocument();

        fireEvent.click(toggleOf('deployment: object'));
        expect(item('deployment: object')).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByRole('treeitem', { name: 'id: dpl_1' })).not.toBeInTheDocument();
    });

    it('stays as it is when the click ends a selection of its text', () => {
        render(<JsonView data={sampleData} defaultExpandDepth={1} />);
        getSelection()!.selectAllChildren(toggleOf('deployment: object'));
        fireEvent.click(toggleOf('deployment: object'));
        expect(item('deployment: object')).toHaveAttribute('aria-expanded', 'false');

        getSelection()!.removeAllRanges();
        fireEvent.click(toggleOf('deployment: object'));
        expect(item('deployment: object')).toHaveAttribute('aria-expanded', 'true');
    });

    it('does not select a word with a double click on a line that opens', () => {
        render(<JsonView data={sampleData} />);
        const down = (detail: number) => {
            const event = createEvent.mouseDown(toggleOf('request: object'), { detail });
            fireEvent(toggleOf('request: object'), event);
            return event.defaultPrevented;
        };
        expect(down(1)).toBe(false);
        expect(down(2)).toBe(true);
    });

    // ── Keyboard ──

    it('has one tab stop, which follows the focus', () => {
        render(<JsonView data={sampleData} defaultExpandDepth={1} />);
        expect(item('JSON object')).toHaveAttribute('tabindex', '0');
        act(() => item('cached: false').focus());
        const stops = screen.getAllByRole('treeitem').filter((node) => node.tabIndex === 0);
        expect(stops).toEqual([item('cached: false')]);
    });

    it('moves with the up and down arrows, Home and End', () => {
        render(<JsonView data={sampleData} defaultExpandDepth={1} />);
        act(() => item('JSON object').focus());
        press('ArrowDown');
        expect(item('deployment: object')).toHaveFocus();
        press('End');
        expect(item('error: null')).toHaveFocus();
        press('ArrowDown');
        expect(item('error: null')).toHaveFocus();
        press('ArrowUp');
        expect(item('cached: false')).toHaveFocus();
        press('Home');
        expect(item('JSON object')).toHaveFocus();
    });

    it('opens with the right arrow and goes in with the next one', () => {
        render(<JsonView data={sampleData} defaultExpandDepth={1} />);
        act(() => item('deployment: object').focus());
        press('ArrowRight');
        expect(item('deployment: object')).toHaveAttribute('aria-expanded', 'true');
        expect(item('deployment: object')).toHaveFocus();
        press('ArrowRight');
        expect(item('id: dpl_1')).toHaveFocus();
        press('ArrowRight');
        expect(item('id: dpl_1')).toHaveFocus();
    });

    it('goes to the object around it with the left arrow and closes it with the next one', () => {
        render(<JsonView data={sampleData} />);
        act(() => item('state: ready').focus());
        press('ArrowLeft');
        expect(item('deployment: object')).toHaveFocus();
        expect(item('deployment: object')).toHaveAttribute('aria-expanded', 'true');
        press('ArrowLeft');
        expect(item('deployment: object')).toHaveAttribute('aria-expanded', 'false');
        expect(item('deployment: object')).toHaveFocus();
    });

    it.each(['Enter', ' '])('opens and closes with %j, but only the object that has the focus', (key) => {
        render(<JsonView data={sampleData} />);
        act(() => item('deployment: object').focus());
        press(key);
        expect(item('deployment: object')).toHaveAttribute('aria-expanded', 'false');
        press(key);
        expect(item('deployment: object')).toHaveAttribute('aria-expanded', 'true');
        act(() => item('id: dpl_1').focus());
        press(key);
        expect(item('deployment: object')).toHaveAttribute('aria-expanded', 'true');
    });

    it('goes to the next field that starts with a typed letter, and around the end', () => {
        render(<JsonView data={{ alpha: 1, beta: 2, Bravo: 3 }} />);
        act(() => item('JSON object').focus());
        press('b');
        expect(item('beta: 2')).toHaveFocus();
        press('B');
        expect(item('Bravo: 3')).toHaveFocus();
        press('b');
        expect(item('beta: 2')).toHaveFocus();
        fireEvent.keyDown(document.activeElement!, { key: 'a', ctrlKey: true });
        expect(item('beta: 2')).toHaveFocus();
    });

    it('keeps its own keys and leaves the others to the page', () => {
        const heard: string[] = [];
        render(
            <div onKeyDown={(event) => heard.push(event.key)}>
                <JsonView data={sampleData} />
            </div>,
        );
        act(() => item('JSON object').focus());
        for (const key of ['ArrowDown', 'x', ' ', 'Enter', 'Escape', 'Tab']) press(key);
        fireEvent.keyDown(document.activeElement!, { key: 'k', ctrlKey: true });
        expect(heard).toEqual(['Escape', 'Tab', 'k']);
    });

    // ── New data ──

    it('leaves open what is open when new data comes in', () => {
        const { rerender } = render(<JsonView data={sampleData} defaultExpandDepth={1} />);
        fireEvent.click(toggleOf('deployment: object'));
        rerender(<JsonView data={{ deployment: { id: 'dpl_2' }, extra: 1 }} defaultExpandDepth={1} />);
        expect(item('deployment: object')).toHaveAttribute('aria-expanded', 'true');
        expect(item('id: dpl_2')).toBeInTheDocument();
    });

    it('stays within reach of Tab when the field with the tab stop goes away', () => {
        const { rerender } = render(<JsonView data={{ a: 1, b: 2 }} />);
        act(() => item('b: 2').focus());
        rerender(<JsonView data={{ a: 1, c: 3 }} />);
        expect(item('JSON object').tabIndex).toBe(0);
    });

    it('keeps the focus in the tree when new data takes away the field that has it', () => {
        const { rerender } = render(<JsonView data={{ a: 1, b: 2 }} />);
        act(() => item('b: 2').focus());
        rerender(<JsonView data={{ a: 1, c: 3 }} />);
        expect(item('JSON object')).toHaveFocus();
        press('ArrowDown');
        expect(item('a: 1')).toHaveFocus();
    });

    it('does not fetch the focus back once it has left the tree', () => {
        const { rerender } = render(<JsonView data={{ a: 1, b: 2 }} />);
        act(() => item('b: 2').focus());
        act(() => item('b: 2').blur());
        rerender(<JsonView data={{ a: 1, c: 3 }} />);
        expect(document.body).toHaveFocus();
    });

    it('leaves the focus where it is when it mounts, also in StrictMode', () => {
        render(
            <StrictMode>
                <JsonView data={sampleData} />
            </StrictMode>,
        );
        expect(document.body).toHaveFocus();
    });

    it('leaves the focus in a field next to it when new data comes in', () => {
        const page = (id: number) => (
            <>
                <input aria-label="Name" />
                <JsonView data={{ id, tags: ['a'] }} />
            </>
        );
        const { rerender } = render(page(1));
        act(() => item('id: 1').focus());
        screen.getByRole('textbox').focus();
        rerender(page(2));
        expect(screen.getByRole('textbox')).toHaveFocus();
    });

    // ── highlightPattern / makeJsonViewHighlightPattern ──

    const marks = (container: HTMLElement) =>
        [...container.querySelectorAll('mark')].map((mark) => mark.textContent);

    it('marks matches in names and in values of every kind', () => {
        const { container } = render(
            <JsonView
                data={{ requestId: 'A Request', code: 500, ok: true, none: null }}
                highlightPattern={makeJsonViewHighlightPattern(['request', '50', 'tr', 'null'])}
            />,
        );
        expect(marks(container)).toEqual(['request', 'Request', '50', 'tr', 'null']);
        expect(container.textContent).toBe('{requestId: "A Request",code: 500,ok: true,none: null}');
    });

    it('marks the matches of a pattern of your own and keeps the text whole', () => {
        const { container } = render(<JsonView data={{ requestId: 1, b: 2 }} highlightPattern={/request/i} />);
        expect(marks(container)).toEqual(['request']);
        expect(container.textContent).toBe('{requestId: 1,b: 2}');
    });

    it('renders no marks without a pattern', () => {
        const { container } = render(<JsonView data={sampleData} highlightPattern={null} />);
        expect(marks(container)).toEqual([]);
    });

    it('makeJsonViewHighlightPattern leaves out terms of one character, and returns null without any', () => {
        expect('a-id'.match(makeJsonViewHighlightPattern(['a', 'id'])!)).toEqual(['id']);
        expect(makeJsonViewHighlightPattern(['', 'a'])).toBeNull();
    });

    it('makeJsonViewHighlightPattern takes its terms literally', () => {
        expect('a.b axb'.match(makeJsonViewHighlightPattern(['a.b'])!)).toEqual(['a.b']);
    });

    // ── Props of the element ──

    it('appends a custom className after its own', () => {
        const { container } = render(<JsonView className="custom-json" data={sampleData} />);
        expect(container.firstElementChild!.className).toMatch(/wrapper.* custom-json$/);
    });

    it('names the tree with an aria-label or aria-labelledby', () => {
        const { container } = render(
            <>
                <JsonView aria-label="Request" data={1} />
                <h2 id="title">Response</h2>
                <JsonView aria-labelledby="title" data={2} />
            </>,
        );
        expect(screen.getByRole('tree', { name: 'Request' })).toHaveTextContent('1');
        expect(screen.getByRole('tree', { name: 'Response' })).toHaveTextContent('2');
        expect(container.firstElementChild!.getAttributeNames()).toEqual(['class']);
    });

    it('forwards the ref and other attributes to the outer span', () => {
        const ref = createRef<HTMLSpanElement>();
        const { container } = render(
            <JsonView data={sampleData} id="json-1" ref={ref} style={{ marginTop: '4px' }} />,
        );
        expect(ref.current).toBe(container.firstElementChild);
        expect(ref.current).toHaveAttribute('id', 'json-1');
        expect(ref.current).toHaveStyle({ marginTop: '4px' });
    });

    it('has the correct displayName', () => {
        expect(JsonView.displayName).toBe('JsonView');
    });
});
