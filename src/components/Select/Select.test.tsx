import { readFileSync } from 'node:fs';
import { render, screen, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { createRef, useState } from 'react';
import { DisabledContext } from '../../utils/disabled-context';
import { Select } from './Select';

const css = readFileSync('src/components/Select/Select.module.css', 'utf8');
const select = () => screen.getByRole<HTMLSelectElement>('combobox');
const frame = () => document.querySelector('[data-oxobz-select]');
const prefix = () => document.querySelector('.prefix');
const suffix = () => document.querySelector('.suffix');

// React warns of a select with both `value` and `defaultValue`, but only the first time.
beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation((...warning) => {
        throw new Error(warning.join(' '));
    });
});
afterEach(() => vi.restoreAllMocks());

describe('Select', () => {
    // ── Rendering ──

    it('renders label > container > select + suffix, with the markers of production', () => {
        const { container } = render(<Select aria-label="Fruit" placeholder="Select a fruit" />);
        const label = container.querySelector('label');
        expect(label).toHaveAttribute('data-version', 'v1');
        expect(label).toHaveAttribute('for', select().id);
        expect(label?.firstElementChild).toBe(frame());
        expect(frame()).toHaveAttribute('data-version', 'v1');
        expect(frame()?.className).toBe('container');
        expect([...(frame()?.children ?? [])].map((e) => e.tagName)).toEqual(['SELECT', 'SPAN']);
    });

    it('renders option children after the placeholder', () => {
        render(
            <Select aria-label="Fruit" placeholder="Select a fruit">
                <option value="apple">Apple</option>
                <option value="orange">Orange</option>
            </Select>,
        );
        expect(screen.getAllByRole('option')).toHaveLength(3);
        expect(screen.getByRole('option', { name: 'Apple' })).toBeInTheDocument();
    });

    it('makes an id of its own, and keeps the one it is given', () => {
        const { rerender } = render(<Select aria-label="Fruit" />);
        expect(select().id).toMatch(/^select-/);
        rerender(<Select error="Required." id="my-select" label="Fruit" />);
        expect(select().id).toBe('my-select');
        // On Geist the label still points to the id it made itself.
        expect(document.querySelector('label')).toHaveAttribute('for', 'my-select');
        expect(screen.getByRole('alert').id).toBe('my-select-error');
    });

    // ── Placeholder ──

    it('renders the placeholder as a disabled first option, selected by default', () => {
        render(
            <Select aria-label="Fruit" placeholder="Select a fruit">
                <option value="apple">Apple</option>
            </Select>,
        );
        expect(select()).toHaveDisplayValue('Select a fruit');
        const option = screen.getAllByRole('option')[0];
        expect(option).toBeDisabled();
        expect(option).toHaveAttribute('label', 'Select a fruit');
        // On Geist its text is its value too.
        expect(option).toHaveAttribute('value', '');
    });

    it('shows the placeholder while the state is empty, and picks the first option from there', () => {
        const onChange = vi.fn();
        const box = (value: string) => (
            <Select aria-label="Region" onChange={(event) => onChange(event.target.value)} placeholder="Pick one" value={value}>
                <option value="a">Alpha</option>
            </Select>
        );
        const { rerender } = render(box(''));
        expect(select()).toHaveDisplayValue('Pick one');
        fireEvent.change(select(), { target: { value: 'a' } });
        expect(onChange).toHaveBeenCalledWith('a');
        // On Geist the text of the placeholder is its value.
        rerender(box('Pick one'));
        expect(select()).toHaveDisplayValue('Pick one');
        rerender(box('a'));
        expect(select()).toHaveDisplayValue('Alpha');
    });

    it('leaves the empty value to an option of the page that has it, "All" for example', () => {
        function Filter() {
            const [value, setValue] = useState('');
            return (
                <Select aria-label="Status" onChange={(event) => setValue(event.target.value)} placeholder="Status" value={value}>
                    <option value="">All</option>
                    <option value="ready">Ready</option>
                </Select>
            );
        }
        render(<Filter />);
        expect(select()).toHaveDisplayValue('All');
        fireEvent.change(select(), { target: { value: 'ready' } });
        fireEvent.change(select(), { target: { value: '' } });
        expect(select()).toHaveDisplayValue('All');
    });

    it('does not let a form go while `required` still shows the placeholder', () => {
        render(
            <Select aria-label="Region" placeholder="Pick one" required>
                <option value="a">Alpha</option>
            </Select>,
        );
        expect(select()).toBeInvalid();
        fireEvent.change(select(), { target: { value: 'a' } });
        expect(select()).toBeValid();
    });

    it('selects defaultValue instead of the placeholder when provided', () => {
        render(
            <Select aria-label="Fruit" defaultValue="banana" placeholder="With default value">
                <option value="apple">Apple</option>
                <option value="banana">Banana</option>
            </Select>,
        );
        expect(select()).toHaveValue('banana');
    });

    it('sends what it shows after a form was reset, as React 19 does after every action', () => {
        const page = (value: string) => (
            <form data-testid="form">
                <Select aria-label="Region" name="region" onChange={() => {}} placeholder="Pick one" value={value}>
                    <option value="a">Alpha</option>
                    <option value="b">Beta</option>
                </Select>
            </form>
        );
        const { rerender } = render(page(''));
        const form = screen.getByTestId<HTMLFormElement>('form');
        rerender(page('b'));
        form.reset();
        expect(new FormData(form).get('region')).toBe('b');
        rerender(page(''));
        form.reset();
        expect(select()).toHaveDisplayValue('Pick one');
    });

    it('is gray while its value is the placeholder', () => {
        const props = { 'aria-label': 'Fruit', onChange: () => {}, placeholder: 'Select a fruit' };
        const { rerender } = render(<Select {...props} value="Select a fruit" />);
        expect(select().className).toContain('empty');
        rerender(<Select {...props} value="" />);
        expect(select().className).toContain('empty');
        rerender(<Select {...props} value="apple" />);
        expect(select().className).not.toContain('empty');
    });

    // ── Selection behaviour ──

    it('updates value on user change (uncontrolled)', () => {
        render(
            <Select aria-label="Fruit" placeholder="Select a fruit">
                <option value="apple">Apple</option>
                <option value="orange">Orange</option>
            </Select>,
        );
        fireEvent.change(select(), { target: { value: 'orange' } });
        expect(select()).toHaveValue('orange');
    });

    it('supports controlled value + onChange, with a placeholder', () => {
        const onChange = vi.fn();
        render(
            <Select aria-label="Fruit" onChange={onChange} placeholder="Select a fruit" value="apple">
                <option value="apple">Apple</option>
                <option value="orange">Orange</option>
            </Select>,
        );
        expect(select()).toHaveValue('apple');
        fireEvent.change(select(), { target: { value: 'orange' } });
        expect(onChange).toHaveBeenCalledTimes(1);
    });

    // ── Sizes and types ──

    it('adds a class for the small and the large size only', () => {
        const { rerender } = render(<Select aria-label="Fruit" />);
        expect(select().className).toBe('select');
        rerender(<Select aria-label="Fruit" size="medium" />);
        expect(select().className).toBe('select');
        rerender(<Select aria-label="Fruit" size="small" />);
        expect(select().className).toBe('select small');
        rerender(<Select aria-label="Fruit" size="large" />);
        expect(select().className).toBe('select large');
    });

    it('loses its outline with type="ghost", and moves to the edge with type="secondary"', () => {
        const { rerender } = render(<Select aria-label="Fruit" type="ghost" />);
        expect(frame()?.className).toBe('container ghost');
        expect(select().className).toBe('select');
        expect(select()).not.toHaveAttribute('type');
        rerender(<Select aria-label="Fruit" type="secondary" />);
        expect(frame()?.className).toBe('container secondary');
        expect(select().className).toBe('select flush');
        rerender(<Select aria-label="Fruit" error="Required." type="ghost" />);
        expect(frame()?.className).toBe('container error');
    });

    // ── Prefix & suffix ──

    it('renders the prefix before the select, with a class of the page', () => {
        render(
            <Select
                aria-label="Fruit"
                prefix={<svg data-testid="prefix-icon" />}
                prefixContainerClassName="mine"
            />,
        );
        expect(prefix()).toContainElement(screen.getByTestId('prefix-icon'));
        expect(prefix()?.className).toBe('prefix mine');
        expect(frame()?.firstElementChild).toBe(prefix());
        expect(prefix()?.nextElementSibling).toBe(select());
    });

    it('ends with a chevron, with another suffix, or with nothing', () => {
        const { rerender } = render(<Select aria-label="Fruit" />);
        expect(suffix()?.querySelector('svg')).toHaveClass('chevron');
        rerender(<Select aria-label="Fruit" suffix={<svg data-testid="suffix-icon" />} />);
        expect(suffix()).toContainElement(screen.getByTestId('suffix-icon'));
        expect(suffix()?.querySelector('.chevron')).toBeNull();
        rerender(<Select aria-label="Fruit" suffix={null} />);
        expect(suffix()).toBeNull();
    });

    // ── Label ──

    it('puts the text of a label in front, capitalized unless bypassCasing', () => {
        const { container, rerender } = render(<Select label="my label" />);
        const text = screen.getByText('my label');
        expect(container.querySelector('label')?.firstElementChild).toBe(text);
        expect(text.className).toContain('capitalize');
        expect(screen.getByLabelText(/my label/)).toBe(select());
        rerender(<Select bypassCasing label="my label" />);
        expect(screen.getByText('my label').className).not.toContain('capitalize');
    });

    it('leaves the label element out with withLabel={false}', () => {
        const { container } = render(<Select aria-label="Fruit" error="Required." withLabel={false} />);
        expect(container.querySelector('label')).toBeNull();
        expect(container.firstElementChild).toBe(frame());
        expect(container.lastElementChild).toBe(screen.getByRole('alert'));
    });

    it('gives className and width to the label, and selectClassName to the select', () => {
        const { container, rerender } = render(
            <Select aria-label="Fruit" className="outer" error="Required." selectClassName="inner" width={240} />,
        );
        const check = () => {
            expect(container.querySelector('label')?.className).toBe('outer');
            expect(container.querySelector('label')).toHaveStyle({ width: '240px' });
            expect(screen.getByRole('alert')).toHaveStyle({ width: '240px' });
            expect(select().className).toBe('select inner');
            expect(select()).not.toHaveAttribute('width');
        };
        check();
        rerender(<Select className="outer" error="Required." label="Fruit" selectClassName="inner" width={240} />);
        check();
    });

    // ── Error ──

    it('shows the error in our Error, announced with the select', () => {
        render(<Select aria-label="Fruit" error="Please select a value." />);
        const alert = screen.getByRole('alert');
        expect(alert).toHaveTextContent('Please select a value.');
        expect(alert).toHaveAttribute('data-oxobz-error');
        expect(alert).toHaveStyle({ marginTop: '8px' });
        expect(alert.id).toBe(`${select().id}-error`);
        expect(select()).toHaveAttribute('aria-describedby', alert.id);
        expect(select()).toHaveAttribute('aria-invalid', 'true');
        expect(frame()?.className).toContain('error');
    });

    it.each([
        [undefined, 'error small'],
        ['small', 'error small'],
        ['medium', 'error'],
        ['large', 'error large'],
    ] as const)('writes the error of size %s with the class "%s"', (size, className) => {
        render(<Select aria-label="Fruit" error="Required." size={size} />);
        expect(screen.getByRole('alert').className).toBe(className);
    });

    it('takes an error with a link', () => {
        render(<Select aria-label="Fruit" error={{ message: 'Sold out.', link: '/fruit' }} />);
        expect(screen.getByRole('alert')).toHaveTextContent('Sold out. Learn More');
        expect(screen.getByRole('link')).toHaveAttribute('href', '/fruit');
    });

    it('keeps the description of the page, next to that of an error', () => {
        const { rerender } = render(<Select aria-describedby="hint" aria-label="Fruit" />);
        expect(select()).toHaveAttribute('aria-describedby', 'hint');
        rerender(<Select aria-describedby="hint" aria-label="Fruit" error="Required." />);
        expect(select()).toHaveAttribute('aria-describedby', `hint ${screen.getByRole('alert').id}`);
    });

    it('is valid without an error, unless the page says otherwise', () => {
        const { rerender } = render(<Select aria-label="Fruit" error={null} />);
        expect(select()).toHaveAttribute('aria-invalid', 'false');
        expect(select()).not.toHaveAttribute('aria-describedby');
        expect(screen.queryByRole('alert')).toBeNull();
        rerender(<Select aria-invalid aria-label="Fruit" />);
        expect(select()).toHaveAttribute('aria-invalid', 'true');
    });

    // ── Focus and hover ──

    it('has one focus ring, whether it was reached by mouse or keyboard', () => {
        expect(css).not.toContain(':focus-visible');
        expect(css).toMatch(/\.select:focus \{[^}]*box-shadow: var\(--ds-focus-border\)/);
    });

    it('keeps the red ring of an error on hover and focus', () => {
        const [hover, focus, invalid] = ['.select:hover', '.select:focus', ".select[aria-invalid='true']"].map((s) =>
            css.indexOf(`${s} {`),
        );
        expect(hover).toBeGreaterThan(0);
        expect(hover).toBeLessThan(focus);
        expect(focus).toBeLessThan(invalid);
    });

    // ── Disabled ──

    it('disables the select and marks the container, also inside a disabled fieldset', () => {
        const { rerender } = render(<Select aria-label="Disabled" disabled />);
        expect(select()).toBeDisabled();
        expect(frame()?.className).toBe('container disabled');
        rerender(
            <DisabledContext.Provider value>
                <Select aria-label="Disabled" />
            </DisabledContext.Provider>,
        );
        expect(select()).toBeDisabled();
    });

    // ── Forwarding ──

    it('forwards native select attributes (required, name)', () => {
        render(<Select aria-label="Fruit" name="fruit" required />);
        expect(select()).toBeRequired();
        expect(select()).toHaveAttribute('name', 'fruit');
    });

    it('forwards ref to the native select element', () => {
        const ref = createRef<HTMLSelectElement>();
        render(<Select aria-label="Fruit" ref={ref} />);
        expect(ref.current).toBe(select());
    });

    it('has the correct displayName', () => {
        expect(Select.displayName).toBe('Select');
    });
});
