import { createRef } from 'react';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { DisabledContext } from '../../utils/disabled-context';
import { Radio } from './Radio';
import { RadioGroup, RadioGroupItem, useRadio } from './RadioGroup';

/** Helper: query a radio input inside a container by its value attribute. */
function getRadioByValue(container: HTMLElement, value: string): HTMLInputElement {
    const input = container.querySelector<HTMLInputElement>(
        `input[type="radio"][value="${value}"]`,
    );
    if (!input) throw new Error(`No radio with value "${value}"`);
    return input;
}

describe('RadioGroup', () => {
    // ── Root rendering ──

    it('renders a div with role="radiogroup"', () => {
        render(
            <RadioGroup>
                <RadioGroup.Item value="a">A</RadioGroup.Item>
            </RadioGroup>,
        );
        expect(screen.getByRole('radiogroup')).toBeInTheDocument();
    });

    it('has data-oxobz-radio-group attribute', () => {
        render(
            <RadioGroup>
                <RadioGroup.Item value="a">A</RadioGroup.Item>
            </RadioGroup>,
        );
        expect(screen.getByRole('radiogroup')).toHaveAttribute(
            'data-oxobz-radio-group',
            '',
        );
    });

    it('has data-version="v1"', () => {
        render(
            <RadioGroup>
                <RadioGroup.Item value="a">A</RadioGroup.Item>
            </RadioGroup>,
        );
        expect(screen.getByRole('radiogroup')).toHaveAttribute('data-version', 'v1');
    });

    it('passes className to the root div', () => {
        render(
            <RadioGroup className="my-group">
                <RadioGroup.Item value="a">A</RadioGroup.Item>
            </RadioGroup>,
        );
        expect(screen.getByRole('radiogroup').className).toContain('my-group');
    });

    // ── Label (sr-only) ──

    it('renders label as sr-only span linked via aria-labelledby', () => {
        render(
            <RadioGroup label="Choose plan">
                <RadioGroup.Item value="a">A</RadioGroup.Item>
            </RadioGroup>,
        );
        const group = screen.getByRole('radiogroup');
        const labelSpan = screen.getByText('Choose plan');
        expect(labelSpan.className).toContain('oxobz-sr-only');
        expect(group.getAttribute('aria-labelledby')).toBe(labelSpan.id);
        expect(labelSpan.id).toContain('radio-');
    });

    it('has no aria-labelledby and no sr-only span without label', () => {
        const { container } = render(
            <RadioGroup>
                <RadioGroup.Item value="a">A</RadioGroup.Item>
            </RadioGroup>,
        );
        expect(screen.getByRole('radiogroup')).not.toHaveAttribute('aria-labelledby');
        expect(container.querySelector('div > .oxobz-sr-only')).toBeNull();
    });

    // ── Item rendering ──

    it('Item renders a label with data-oxobz-radio-item and item class', () => {
        const { container } = render(
            <RadioGroup>
                <RadioGroup.Item value="a">A</RadioGroup.Item>
            </RadioGroup>,
        );
        const label = container.querySelector('[data-oxobz-radio-item]');
        expect(label).toBeInTheDocument();
        expect(label?.tagName).toBe('LABEL');
        expect(label?.className).toContain('item');
    });

    it('Item draws its control with Radio and adds no styles of its own to it', () => {
        // A second copy of the dot styles on top of Radio's once kept the
        // selected dot invisible.
        const { container } = render(
            <>
                <Radio />
                <RadioGroup>
                    <RadioGroup.Item value="a">A</RadioGroup.Item>
                </RadioGroup>
            </>,
        );
        const [alone, inItem] = [...container.querySelectorAll('[data-slot="radio"]')].map(
            (radio) => [radio, ...radio.children].map((element) => element.className),
        );
        expect(inItem).toEqual(alone);
    });

    it('Item renders a zero-width space next to the radio', () => {
        const { container } = render(
            <RadioGroup>
                <RadioGroup.Item value="a">A</RadioGroup.Item>
            </RadioGroup>,
        );
        expect(container.querySelector('[data-slot="radio"]')?.textContent).toBe('\u200B');
    });

    it('Item with label={false} renders a span, for a label of your own', () => {
        const { container } = render(
            <RadioGroup>
                <RadioGroup.Item label={false} value="a" />
            </RadioGroup>,
        );
        expect(container.querySelector('[data-oxobz-radio-item]')?.tagName).toBe('SPAN');
    });

    it('Item renders children in a span with text class', () => {
        const { container } = render(
            <RadioGroup>
                <RadioGroup.Item value="a">Option A</RadioGroup.Item>
            </RadioGroup>,
        );
        const text = screen.getByText('Option A');
        expect(text.className).toContain('text');
        expect(container.querySelector('[data-oxobz-radio-item]')).toContainElement(text);
    });

    it('Item shows the number 0 as well, which Geist leaves out', () => {
        render(
            <RadioGroup label="Days">
                <RadioGroup.Item value="0">{0}</RadioGroup.Item>
            </RadioGroup>,
        );
        expect(screen.getByRole('radio', { name: /0/ })).toBeInTheDocument();
    });

    it('Item without children does not render a text span', () => {
        const { container } = render(
            <RadioGroup>
                <RadioGroup.Item value="a" />
            </RadioGroup>,
        );
        expect(container.querySelector('.text')).toBeNull();
    });

    it('Item merges custom className onto the label', () => {
        const { container } = render(
            <RadioGroup>
                <RadioGroup.Item value="a" className="my-item">
                    A
                </RadioGroup.Item>
            </RadioGroup>,
        );
        const label = container.querySelector('[data-oxobz-radio-item]');
        expect(label?.className).toContain('my-item');
        expect(label?.className).toContain('item');
    });

    it('Item can widen its text and drop the space before it', () => {
        const { rerender } = render(<RadioGroup.Item value="a">Option A</RadioGroup.Item>);
        expect(screen.getByText('Option A')).not.toHaveClass('fullWidth');
        expect(screen.getByText('Option A')).not.toHaveClass('noMarginLeft');
        rerender(
            <RadioGroup.Item fullWidth noMarginLeft value="a">
                Option A
            </RadioGroup.Item>,
        );
        expect(screen.getByText('Option A')).toHaveClass('fullWidth', 'noMarginLeft');
    });

    it('Item outside a group is an unselected radio with an empty name', () => {
        render(<RadioGroup.Item value="a">A</RadioGroup.Item>);
        const radio = screen.getByRole('radio');
        expect(radio).not.toBeChecked();
        expect(radio).toHaveAttribute('name', '');
        expect(() => fireEvent.click(radio)).not.toThrow();
    });

    // ── Name uniformity via useId ──

    it('all items share the same generated name', () => {
        render(
            <RadioGroup>
                <RadioGroup.Item value="a">A</RadioGroup.Item>
                <RadioGroup.Item value="b">B</RadioGroup.Item>
                <RadioGroup.Item value="c">C</RadioGroup.Item>
            </RadioGroup>,
        );
        const inputs = screen.getAllByRole('radio') as HTMLInputElement[];
        expect(inputs).toHaveLength(3);
        const names = new Set(inputs.map((i) => i.name));
        expect(names.size).toBe(1);
        expect(inputs[0].name).toContain('radio-name-');
    });

    it('different groups get different generated names', () => {
        render(
            <>
                <RadioGroup label="one">
                    <RadioGroup.Item value="a">A</RadioGroup.Item>
                </RadioGroup>
                <RadioGroup label="two">
                    <RadioGroup.Item value="b">B</RadioGroup.Item>
                </RadioGroup>
            </>,
        );
        const inputs = screen.getAllByRole('radio') as HTMLInputElement[];
        expect(inputs[0].name).not.toBe(inputs[1].name);
    });

    it('name replaces the generated name', () => {
        render(
            <RadioGroup name="plan">
                <RadioGroup.Item value="a">A</RadioGroup.Item>
            </RadioGroup>,
        );
        expect(screen.getByRole('radio')).toHaveAttribute('name', 'plan');
    });

    // ── Controlled value + onChange ──

    it('checks the item matching the controlled value', () => {
        const { container } = render(
            <RadioGroup value="b" onChange={() => { }}>
                <RadioGroup.Item value="a">A</RadioGroup.Item>
                <RadioGroup.Item value="b">B</RadioGroup.Item>
                <RadioGroup.Item value="c">C</RadioGroup.Item>
            </RadioGroup>,
        );
        expect(getRadioByValue(container, 'a')).not.toBeChecked();
        expect(getRadioByValue(container, 'b')).toBeChecked();
        expect(getRadioByValue(container, 'c')).not.toBeChecked();
    });

    it('calls onChange with the item value when an unchecked item is clicked', () => {
        const onChange = vi.fn();
        render(
            <RadioGroup value="a" onChange={onChange}>
                <RadioGroup.Item value="a">A</RadioGroup.Item>
                <RadioGroup.Item value="b">B</RadioGroup.Item>
            </RadioGroup>,
        );
        fireEvent.click(screen.getByText('B'));
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledWith('b');
    });

    it('updates checked state when controlled value changes via rerender', () => {
        const { container, rerender } = render(
            <RadioGroup value="a" onChange={() => { }}>
                <RadioGroup.Item value="a">A</RadioGroup.Item>
                <RadioGroup.Item value="b">B</RadioGroup.Item>
            </RadioGroup>,
        );
        expect(getRadioByValue(container, 'a')).toBeChecked();

        rerender(
            <RadioGroup value="b" onChange={() => { }}>
                <RadioGroup.Item value="a">A</RadioGroup.Item>
                <RadioGroup.Item value="b">B</RadioGroup.Item>
            </RadioGroup>,
        );
        expect(getRadioByValue(container, 'a')).not.toBeChecked();
        expect(getRadioByValue(container, 'b')).toBeChecked();
    });

    // ── Disabled ──

    it('group disabled propagates to all items', () => {
        const { container } = render(
            <RadioGroup disabled>
                <RadioGroup.Item value="a">A</RadioGroup.Item>
                <RadioGroup.Item value="b">B</RadioGroup.Item>
            </RadioGroup>,
        );
        const inputs = screen.getAllByRole('radio');
        inputs.forEach((input) => expect(input).toBeDisabled());
        const labels = container.querySelectorAll('[data-oxobz-radio-item]');
        labels.forEach((label) => expect(label.className).toContain('disabled'));
    });

    it('does not call onChange when a disabled item is clicked', () => {
        const onChange = vi.fn();
        render(
            <RadioGroup value="a" onChange={onChange} disabled>
                <RadioGroup.Item value="a">A</RadioGroup.Item>
                <RadioGroup.Item value="b">B</RadioGroup.Item>
            </RadioGroup>,
        );
        fireEvent.click(screen.getByText('B'));
        expect(onChange).not.toHaveBeenCalled();
    });

    it('item-level disabled disables only that item', () => {
        const { container } = render(
            <RadioGroup>
                <RadioGroup.Item value="a" disabled>
                    A
                </RadioGroup.Item>
                <RadioGroup.Item value="b">B</RadioGroup.Item>
            </RadioGroup>,
        );
        expect(getRadioByValue(container, 'a')).toBeDisabled();
        expect(getRadioByValue(container, 'b')).not.toBeDisabled();
    });

    it('item disabled={false} does not escape a disabled group', () => {
        render(
            <RadioGroup disabled>
                <RadioGroup.Item value="a" disabled={false}>
                    A
                </RadioGroup.Item>
            </RadioGroup>,
        );
        expect(screen.getByRole('radio')).toBeDisabled();
    });

    it('a disabled fieldset around the group disables every item', () => {
        const { container } = render(
            <DisabledContext.Provider value>
                <RadioGroup disabled={false}>
                    <RadioGroup.Item value="a">A</RadioGroup.Item>
                </RadioGroup>
            </DisabledContext.Provider>,
        );
        expect(screen.getByRole('radio')).toBeDisabled();
        expect(container.querySelector('[data-oxobz-radio-item]')).toHaveClass('disabled');
    });

    // ── Required ──

    it('group required sets aria-required and required on all item inputs', () => {
        render(
            <RadioGroup required>
                <RadioGroup.Item value="a">A</RadioGroup.Item>
                <RadioGroup.Item value="b">B</RadioGroup.Item>
            </RadioGroup>,
        );
        expect(screen.getByRole('radiogroup')).toHaveAttribute('aria-required', 'true');
        screen.getAllByRole('radio').forEach((input) => {
            expect(input).toBeRequired();
        });
    });

    it('nothing is required by default', () => {
        render(
            <RadioGroup>
                <RadioGroup.Item value="a">A</RadioGroup.Item>
            </RadioGroup>,
        );
        expect(screen.getByRole('radiogroup')).not.toHaveAttribute('aria-required');
        expect(screen.getByRole('radio')).not.toBeRequired();
    });

    // ── Focus ──

    it('reports focus and blur of the group as a whole, not of each radio', () => {
        const onFocus = vi.fn();
        const onBlur = vi.fn();
        const { container } = render(
            <>
                <RadioGroup onBlur={onBlur} onFocus={onFocus}>
                    <RadioGroup.Item value="a">A</RadioGroup.Item>
                    <RadioGroup.Item value="b">B</RadioGroup.Item>
                </RadioGroup>
                <button type="button">Next</button>
            </>,
        );
        act(() => getRadioByValue(container, 'a').focus());
        act(() => getRadioByValue(container, 'b').focus());
        expect(onFocus).toHaveBeenCalledTimes(1);
        expect(onBlur).not.toHaveBeenCalled();

        act(() => screen.getByRole('button').focus());
        expect(onFocus).toHaveBeenCalledTimes(1);
        expect(onBlur).toHaveBeenCalledTimes(1);
    });

    // ── Ref forwarding ──

    it('forwards ref to the group', () => {
        const ref = createRef<HTMLDivElement>();
        render(<RadioGroup ref={ref} />);
        expect(ref.current).toBe(screen.getByRole('radiogroup'));
    });

    it('Item forwards ref to its input element', () => {
        const ref = vi.fn();
        render(
            <RadioGroup>
                <RadioGroup.Item value="a" ref={ref}>
                    A
                </RadioGroup.Item>
            </RadioGroup>,
        );
        expect(ref).toHaveBeenCalledWith(expect.any(HTMLInputElement));
    });

    // ── Named export parity (Geist docs) ──

    it('exports RadioGroupItem as a named export equal to RadioGroup.Item', () => {
        expect(RadioGroupItem).toBe(RadioGroup.Item);
    });

    it('RadioGroupItem (named) works inside a RadioGroup', () => {
        const { container } = render(
            <RadioGroup value="b" onChange={() => { }}>
                <RadioGroupItem value="a">A</RadioGroupItem>
                <RadioGroupItem value="b">B</RadioGroupItem>
            </RadioGroup>,
        );
        expect(getRadioByValue(container, 'a')).not.toBeChecked();
        expect(getRadioByValue(container, 'b')).toBeChecked();
    });

    // ── Headless useRadio ──

    it('useRadio returns a component rendering a span item that reads group context', () => {
        function Harness() {
            const { component } = useRadio({ value: 'one', disabled: false });
            const { component: component2 } = useRadio({
                value: 'two',
                disabled: false,
            });
            return (
                <RadioGroup value="one" onChange={() => { }}>
                    {component}
                    {component2}
                </RadioGroup>
            );
        }
        const { container } = render(<Harness />);

        const items = container.querySelectorAll('[data-oxobz-radio-item]');
        expect(items).toHaveLength(2);
        items.forEach((item) => expect(item.tagName).toBe('SPAN'));

        const first = getRadioByValue(container, 'one');
        const second = getRadioByValue(container, 'two');
        expect(first).toBeChecked();
        expect(second).not.toBeChecked();
        // name is wired from the surrounding RadioGroup context
        expect(first.name).toContain('radio-name-');
        expect(first.name).toBe(second.name);
    });

    it('useRadio component fires the group onChange when clicked', () => {
        const onChange = vi.fn();
        function Harness() {
            const { component } = useRadio({ value: 'two' });
            return (
                <RadioGroup value="one" onChange={onChange}>
                    {component}
                </RadioGroup>
            );
        }
        const { container } = render(<Harness />);
        fireEvent.click(getRadioByValue(container, 'two'));
        expect(onChange).toHaveBeenCalledWith('two');
    });

    it('useRadio component does not render a text span or zero-width space', () => {
        function Harness() {
            const { component } = useRadio({ value: 'one' });
            return (
                <RadioGroup value="one" onChange={() => { }}>
                    {component}
                </RadioGroup>
            );
        }
        const { container } = render(<Harness />);
        expect(container.querySelector('.text')).toBeNull();
        expect(container.querySelector('[data-slot="radio"]')?.textContent).toBe('');
    });

    it('useRadio called inside a group also tells its state and selects', () => {
        const onChange = vi.fn();
        function Option({ value }: { value: string }) {
            const { component, checked, name, required, disabled, setSelected } = useRadio({ value });
            return (
                <label>
                    {[value, checked, name, required, disabled].join(' ')}
                    {component}
                    <button type="button" onClick={() => setSelected?.(value)}>
                        Select {value}
                    </button>
                </label>
            );
        }
        render(
            <RadioGroup name="plan" onChange={onChange} required value="one">
                <Option value="one" />
                <Option value="two" />
            </RadioGroup>,
        );
        expect(screen.getByText('one true plan true false')).toBeInTheDocument();
        expect(screen.getByText('two false plan true false')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Select two' }));
        expect(onChange).toHaveBeenCalledWith('two');
    });

    // ── Display names ──

    it('has displayName "RadioGroup"', () => {
        expect(RadioGroup.displayName).toBe('RadioGroup');
    });

    it('Item has displayName "RadioGroup.Item"', () => {
        expect(RadioGroup.Item.displayName).toBe('RadioGroup.Item');
    });
});
