import { readFileSync } from 'node:fs';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { createRef } from 'react';
import { DisabledContext } from '../../utils/disabled-context';
import { Switch, SwitchControl, type SwitchControlProps, type SwitchProps, type SwitchSize } from './Switch';

/** Renders a switch with two options and returns its parts. */
function setup(props: Partial<SwitchProps> = {}, option: SwitchControlProps = {}) {
    const { container } = render(
        <Switch name="view" {...props}>
            <SwitchControl defaultChecked label="Source" value="source" {...option} />
            <SwitchControl label="Output" value="output" />
        </Switch>,
    );
    const root = container.firstElementChild as HTMLElement;
    const label = root.firstElementChild!;
    return { root, label, control: label.lastElementChild as HTMLElement };
}

/** The classes of the parts, for each size. */
const classesOf = (props: Partial<SwitchProps>, option?: SwitchControlProps) => {
    const { root, control } = setup(props, option);
    return [root.className, control.className];
};

describe('Switch', () => {
    // ── DOM ──

    it('renders a bare div, without a component marker, like production', () => {
        const { root } = setup();
        expect(root.tagName).toBe('DIV');
        expect(root.getAttributeNames()).toEqual(['class']);
    });

    it('renders each option as label > radio + div', () => {
        const { label, control } = setup();
        expect(label.tagName).toBe('LABEL');
        expect(label).toHaveAttribute('data-disabled', 'false');
        const input = label.firstElementChild!;
        expect(input).toHaveAttribute('type', 'radio');
        expect(input).toHaveAttribute('value', 'source');
        expect(input.className).toBe('oxobz-sr-only input');
        expect(control.tagName).toBe('DIV');
        expect(control.className).toBe('control text');
        expect(control).toHaveTextContent('Source');
    });

    // ── One of them is selected ──

    it('selects one option at a time', () => {
        setup();
        const [source, output] = screen.getAllByRole('radio');
        expect(source).toBeChecked();
        fireEvent.click(output);
        expect(output).toBeChecked();
        expect(source).not.toBeChecked();
    });

    it('supports controlled checked and onChange', () => {
        const onChange = vi.fn();
        render(
            <Switch name="view">
                <SwitchControl checked label="Source" onChange={onChange} value="source" />
                <SwitchControl checked={false} label="Output" onChange={onChange} value="output" />
            </Switch>,
        );
        fireEvent.click(screen.getByRole('radio', { name: 'Output' }));
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('radio', { name: 'Source' })).toBeChecked();
    });

    it('sends what it shows after a form was reset, as React 19 does after every action', () => {
        const page = (view: string) => (
            <form data-testid="form">
                <Switch name="view">
                    {['source', 'output'].map((value) => (
                        <SwitchControl checked={view === value} key={value} label={value} onChange={() => {}} value={value} />
                    ))}
                </Switch>
            </form>
        );
        const { rerender } = render(page('source'));
        rerender(page('output'));
        const form = screen.getByTestId<HTMLFormElement>('form');
        form.reset();
        expect(new FormData(form).get('view')).toBe('output');
    });

    it('gives its name to every option', () => {
        setup({}, { name: 'own' });
        screen.getAllByRole('radio').forEach((radio) => expect(radio).toHaveAttribute('name', 'view'));
    });

    it('leaves an option the name it has when there is no other', () => {
        setup({ name: undefined }, { name: 'own' });
        const [source, output] = screen.getAllByRole('radio');
        expect(source).toHaveAttribute('name', 'own');
        expect(output).not.toHaveAttribute('name');
    });

    it('gives its name to an option inside another element too, where Geist does not', () => {
        render(
            <Switch name="view">
                <span>
                    <SwitchControl label="Source" value="source" />
                </span>
                <span>
                    <SwitchControl label="Output" name="own" value="output" />
                </span>
            </Switch>,
        );
        expect(screen.getByRole('radio', { name: 'Source' })).toHaveAttribute('name', 'view');
        expect(screen.getByRole('radio', { name: 'Output' })).toHaveAttribute('name', 'own');
    });

    it('takes an option that is not there, and an element that is no option', () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const { container } = render(
            <Switch name="view">
                {null}
                {false}
                <span>
                    <SwitchControl label="Source" value="source" />
                </span>
            </Switch>,
        );
        expect(container.querySelector('span')).toHaveAttribute('name', 'view');
        expect(error).not.toHaveBeenCalled();
        error.mockRestore();
    });

    it('keeps the hidden radios with it while focused, or the page jumps from inside a scrolled box', () => {
        const css = readFileSync('src/components/Switch/Switch.module.css', 'utf8');
        expect(css).toMatch(/\.switch:focus-within \{\s+position: relative/);
    });

    // ── Looks ──

    it('decides on the size of its options, whatever they say themselves', () => {
        const medium = classesOf({});
        expect(medium).toEqual(['switch bordered', 'control text']);
        expect(classesOf({ size: 'medium' })).toEqual(medium);
        expect(classesOf({}, { size: 'large' })).toEqual(medium);
        expect(classesOf({ size: 'small' })).toEqual(['switch bordered small', 'control text small']);
        expect(classesOf({ size: 'large' }, { size: 'small' })).toEqual(['switch bordered large', 'control text large']);
    });

    it('leaves the size of an option inside another element alone', () => {
        const { container } = render(
            <Switch name="view">
                <span>
                    <SwitchControl label="Source" size="large" />
                </span>
            </Switch>,
        );
        expect(container.querySelector('label > div')?.className).toContain('large');
        expect(container.firstElementChild?.className).not.toContain('large');
    });

    it('can do without the line around it', () => {
        expect(setup({ hideBorder: true }).root.className).toBe('switch');
    });

    it('hands the color of the selected option down', () => {
        const color = (props: Partial<SwitchProps>, option?: SwitchControlProps) =>
            setup(props, option).control.style.getPropertyValue('--switch-checked-color');
        expect(color({})).toBe('var(--ds-gray-100)');
        expect(color({ checkedColor: 'red' })).toBe('red');
        expect(color({}, { checkedColor: 'red' })).toBe('var(--ds-gray-100)');
    });

    it.each<[SwitchSize | undefined, string]>([
        ['small', '16'],
        [undefined, '16'],
        ['large', '20'],
    ])('sizes the icon of a %s switch to %s pixels and reads the label out', (size, pixels) => {
        const { control } = setup({ size }, { icon: <svg />, label: 'Grid' });
        expect(control.firstElementChild).toHaveAttribute('size', pixels);
        expect(control.lastElementChild?.className).toBe('oxobz-sr-only');
        expect(control.className).toContain('icon');
        expect(control.className).not.toContain('text');
        expect(screen.getByRole('radio', { name: 'Grid' })).toBeInTheDocument();
    });

    it('disables a single option', () => {
        const { label } = setup({}, { disabled: true });
        expect(label).toHaveAttribute('data-disabled', 'true');
        expect(screen.getByRole('radio', { name: 'Source' })).toBeDisabled();
        expect(screen.getByRole('radio', { name: 'Output' })).toBeEnabled();
    });

    it('is disabled inside a disabled Fieldset, which it is not on Geist', () => {
        render(
            <DisabledContext.Provider value>
                <Switch name="view">
                    <SwitchControl disabled={false} label="Source" value="source" />
                    <SwitchControl href="/output" label="Output" />
                </Switch>
            </DisabledContext.Provider>,
        );
        expect(screen.getByRole('radio')).toBeDisabled();
        expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    // ── Links ──

    it('renders an option with an href as a link', () => {
        const onClick = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
        const { root } = setup({}, { checked: true, defaultChecked: undefined, href: '/source', onClick, className: 'custom' });
        const link = screen.getByRole('link', { name: 'Source' });
        expect(link.parentElement).toBe(root);
        expect(link.getAttributeNames().sort()).toEqual(['aria-current', 'class', 'href', 'style']);
        // On Geist only the eye can tell which one is current.
        expect(link).toHaveAttribute('aria-current', 'true');
        expect(link).toHaveAttribute('href', '/source');
        expect(link.className).toBe('control text checked custom');
        expect(screen.getAllByRole('radio')).toHaveLength(1);
        fireEvent.click(link);
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('renders a disabled link as text', () => {
        setup({}, { disabled: true, defaultChecked: undefined, href: '/source' });
        expect(screen.queryByRole('link')).not.toBeInTheDocument();
        expect(screen.getByText('Source').tagName).toBe('SPAN');
        expect(screen.getByText('Source').className).toBe('text-copy-14 control text disabled');
    });

    // ── Where the props go ──

    it('appends the classes of its user', () => {
        const { root, label, control } = setup({ className: 'a' }, { className: 'b', innerDivClassName: 'c' });
        expect(root.className).toBe('switch bordered a');
        expect(label.className).toBe('container b');
        expect(control.className).toBe('control text c');
    });

    it('forwards the refs and other attributes', () => {
        const root = createRef<HTMLDivElement>();
        const input = createRef<HTMLInputElement>();
        render(
            <Switch name="view" ref={root} style={{ width: '100%' }}>
                <SwitchControl id="source" label="Source" ref={input} title="Source code" />
            </Switch>,
        );
        expect(root.current).toHaveStyle({ width: '100%' });
        expect(input.current).toBe(screen.getByRole('radio'));
        expect(input.current).toHaveAttribute('id', 'source');
        expect(input.current).toHaveAttribute('title', 'Source code');
    });

    it('works as Switch.Control and has displayNames', () => {
        expect(Switch.Control).toBe(SwitchControl);
        expect(Switch.displayName).toBe('Switch');
        expect(SwitchControl.displayName).toBe('Switch.Control');
    });

    it('renders an option without a switch around it', () => {
        const { container } = render(<SwitchControl label="Solo" value="solo" />);
        expect(screen.getByRole('radio')).not.toHaveAttribute('name');
        expect(container.querySelector('label > div')?.className).toBe('control text');
    });
});
