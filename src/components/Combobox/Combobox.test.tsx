import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRef, useState, type ComponentProps, type ReactNode } from 'react';
import { DialogContext, takeInDialogs } from '../../utils/dialog-context';
import { DisabledContext } from '../../utils/disabled-context';
import { Combobox, ComboboxInput, ComboboxList, ComboboxOption, type ComboboxHandle } from './Combobox';

type Props = Partial<ComponentProps<typeof Combobox>>;

const NUMBERS = (
    <>
        <ComboboxOption value="a">One</ComboboxOption>
        <ComboboxOption value="b">Two</ComboboxOption>
        <ComboboxOption value="c">Three</ComboboxOption>
    </>
);

function Example({
    options = NUMBERS,
    list,
    input,
    ...props
}: Props & {
    options?: ReactNode;
    list?: Partial<ComponentProps<typeof ComboboxList>>;
    input?: Partial<ComponentProps<typeof ComboboxInput>>;
}) {
    return (
        <Combobox placeholder="Search..." {...props}>
            <ComboboxInput {...input} />
            <ComboboxList {...list}>{options}</ComboboxList>
        </Combobox>
    );
}

const root = () => screen.getByRole('combobox');
const input = () => screen.getByRole<HTMLInputElement>('searchbox');
const listbox = () => screen.queryByRole('listbox');
const options = () => screen.queryAllByRole('option');
const names = () => options().map((option) => option.textContent);
const active = () => options().find((option) => option.getAttribute('aria-selected') === 'true');
const open = () => act(() => input().focus());
const type = (text: string) => fireEvent.change(input(), { target: { value: text } });
const press = (key: string) => fireEvent.keyDown(document.activeElement ?? document.body, { key });
const pick = (name: string) => fireEvent.mouseUp(screen.getByRole('option', { name }));
const later = (ms: number) => act(() => vi.advanceTimersByTime(ms));

/** Makes the page 600 pixels wide or less. */
const onPhone = () =>
    vi.stubGlobal('matchMedia', (media: string) => ({
        matches: media.includes('600px'),
        media,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    }));

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('Combobox', () => {
    /* ---- Look and roles ---- */

    it('is a combobox with a search field, named by the label', () => {
        const { rerender } = render(<Example aria-label="Country" className="mine" data-testid="root" width={256} />);
        expect(root()).toBe(screen.getByTestId('root'));
        expect(root()).toHaveAttribute('aria-expanded', 'false');
        expect(root()).toHaveAttribute('aria-haspopup', 'listbox');
        expect(root()).toHaveStyle({ width: '256px' });
        expect(root().className).toMatch(/container mine$/);
        expect(input()).toHaveAccessibleName('Country');
        expect(input()).toHaveAttribute('placeholder', 'Search...');
        // Without one the browser takes the placeholder.
        rerender(<Example />);
        expect(input()).not.toHaveAttribute('aria-label');
    });

    it('leaves the name to a label that the page puts to it or around it', () => {
        const { rerender } = render(
            <>
                <label htmlFor="region">Region</label>
                <Example id="region" />
            </>,
        );
        expect(input()).toHaveAccessibleName('Region');
        rerender(
            <label>
                Region
                <Example />
            </label>,
        );
        expect(input()).toHaveAccessibleName(/^Region/);
        rerender(
            <>
                <b id="heading">Region</b>
                <Example aria-labelledby="heading" />
            </>,
        );
        expect(input()).toHaveAccessibleName('Region');
    });

    it('gives the list and its panel the name of the field', () => {
        const { rerender } = render(<Example aria-label="Country" />);
        open();
        expect(listbox()).toHaveAccessibleName('Country');
        expect(screen.getByRole('dialog')).toHaveAccessibleName('Country');
        rerender(<Example />);
        expect(screen.getByRole('dialog')).toHaveAccessibleName('Search...');
    });

    it('starts at the option that is selected: Tab and Enter leave a filled field as it is', async () => {
        const onChange = vi.fn();
        render(<Example onChange={onChange} value="c" />);
        open();
        await waitFor(() => expect(active()).toHaveTextContent('Three'));
        press('Enter');
        expect(onChange.mock.calls.filter(([value]) => value !== 'c')).toEqual([]);
        open();
        type('Tw');
        expect(active()).toHaveTextContent('Two');
    });

    it('does not select the text, and with it take the focus, once the visitor has gone on', () => {
        vi.useFakeTimers();
        render(
            <>
                <Example value="a" />
                <input aria-label="Next" />
            </>,
        );
        const select = vi.spyOn(input(), 'select');
        open();
        act(() => screen.getByLabelText('Next').focus());
        later(50);
        expect(select).not.toHaveBeenCalled();
    });

    it('leaves the options in the page while it is closed, out of sight', () => {
        render(<Example />);
        expect(listbox()).toBeNull();
        expect(screen.getAllByRole('option', { hidden: true })).toHaveLength(3);
        expect(document.getElementById(input().getAttribute('aria-controls') ?? '')).toHaveAttribute('aria-hidden');
    });

    it.each(['small', 'large'] as const)('has the size %s', (size) => {
        const { container } = render(<Example size={size} />);
        expect(container.querySelector('.field')).toHaveClass(size);
        open();
        expect(options()[0].classList.contains('large')).toBe(size === 'large');
    });

    it('turns red when errored, and tells it', () => {
        render(<Example defaultValue="a" errored />);
        expect(input()).toBeInvalid();
        expect(input().className).toContain('errored');
        expect(screen.getByRole('button', { name: 'Clear selected value' }).className).toContain('errored');
    });

    it('is out of use when disabled, by itself or by the fieldset around it', () => {
        const { rerender } = render(<Example disabled />);
        const expectDisabled = () => {
            expect(input()).toBeDisabled();
            expect(root()).toHaveAttribute('aria-disabled', 'true');
            expect(root()).not.toHaveAttribute('tabindex');
            expect(screen.getByRole('button', { name: 'Open menu' })).toBeDisabled();
        };
        expectDisabled();
        rerender(
            <DisabledContext.Provider value={true}>
                <Example />
            </DisabledContext.Provider>,
        );
        expectDisabled();
    });

    it('shows an icon, a spinner, the icon of the selected option or nothing at the start', () => {
        const prefix = <i data-testid="flag" />;
        const flag = (
            <ComboboxOption prefix={prefix} value="a">
                One
            </ComboboxOption>
        );
        const { container, rerender } = render(<Example options={flag} />);
        const start = () => container.querySelector('.prefix');
        expect(start()?.querySelector('svg')).not.toBeNull();
        rerender(<Example input={{ loading: true }} options={flag} />);
        expect(screen.getByRole('status', { name: 'Loading', hidden: true })).toBeInTheDocument();
        rerender(<Example options={flag} value="a" />);
        expect(start()).toContainElement(within(start() as HTMLElement).getByTestId('flag'));
        rerender(<Example options={flag} prefixIcon={<b data-testid="own" />} value="a" />);
        expect(start()).toContainElement(screen.getByTestId('own'));
        rerender(<Example noInputPrefix options={flag} value="a" />);
        expect(start()).toBeNull();
        expect(input().className).toContain('withoutPrefix');
    });

    /* ---- Opening and closing ---- */

    it('opens with the focus, below the field and outside of it', () => {
        const { container } = render(<Example />);
        open();
        expect(root()).toHaveAttribute('aria-expanded', 'true');
        expect(container).not.toContainElement(listbox());
        expect(listbox()).toHaveAttribute('id', input().getAttribute('aria-controls') ?? '');
        expect(names()).toEqual(['One', 'Two', 'Three']);
        expect(active()).toHaveTextContent('One');
        expect(input()).toHaveAttribute('aria-activedescendant', active()?.id);
        expect(screen.getByRole('status')).toHaveTextContent('3 results available');
    });

    it('selects the text of the field as it opens, unless told not to', () => {
        vi.useFakeTimers();
        const { rerender } = render(<Example defaultValue="b" />);
        open();
        later(10);
        expect([input().selectionStart, input().selectionEnd]).toEqual([0, 3]);
        press('Escape');
        later(0);
        rerender(<Example defaultValue="b" noTextSelection />);
        input().setSelectionRange(1, 1);
        fireEvent.mouseDown(input());
        later(10);
        expect([input().selectionStart, input().selectionEnd]).toEqual([1, 1]);
    });

    it('opens and closes with the arrow', () => {
        render(<Example />);
        fireEvent.mouseDown(screen.getByRole('button', { name: 'Open menu' }));
        expect(listbox()).toBeInTheDocument();
        expect(input()).toHaveFocus();
        fireEvent.mouseDown(screen.getByRole('button', { name: 'Close menu' }));
        expect(listbox()).toBeNull();
    });

    it('closes when the focus leaves', () => {
        render(<Example />);
        open();
        act(() => input().blur());
        expect(listbox()).toBeNull();
    });

    it('closes only after the focus has arrived in the next field of a dialog, which would call it back', async () => {
        render(
            <div aria-label="Sheet" role="dialog">
                <Example />
                <button>Next</button>
            </div>,
        );
        open();
        act(() => screen.getByRole('button', { name: 'Next' }).focus());
        expect(listbox()).toBeInTheDocument();
        await waitFor(() => expect(listbox()).toBeNull());
    });

    it('closes when it is disabled, and changes nothing any more', () => {
        const onChange = vi.fn();
        const { rerender } = render(<Example onChange={onChange} />);
        open();
        rerender(<Example disabled onChange={onChange} />);
        expect(listbox()).toBeNull();
        rerender(<Example onChange={onChange} />);
        expect(listbox()).toBeNull();
    });

    it('closes with Escape, which reaches the dialog around it only when it is closed', () => {
        const onEscape = vi.fn((event: KeyboardEvent) => event.key);
        document.addEventListener('keydown', onEscape);
        render(<Example list={{ ListFooterComponent: <button>Add</button> }} />);
        open();
        expect(press('Escape')).toBe(false);
        expect(listbox()).toBeNull();
        expect(onEscape).not.toHaveBeenCalled();
        press('ArrowDown');
        press('ArrowUp');
        expect(screen.getByRole('button', { name: 'Add' })).toHaveFocus();
        onEscape.mockClear();
        press('Escape');
        expect(listbox()).toBeNull();
        expect(onEscape).not.toHaveBeenCalled();
        expect(press('Escape')).toBe(true);
        expect(onEscape).toHaveBeenCalledOnce();
        document.removeEventListener('keydown', onEscape);
    });

    it('is a text field while it is closed: Enter sends the form, Home and End move the cursor', () => {
        render(<Example />);
        open();
        expect(press('Enter')).toBe(false);
        expect(listbox()).toBeNull();
        expect(press('Enter')).toBe(true);
        expect(press('Home')).toBe(true);
        expect(press('End')).toBe(true);
        // Still down from the pick.
        expect(fireEvent.keyDown(input(), { key: 'Enter', repeat: true })).toBe(false);
    });

    it('keeps Enter to itself while the list is open, also when nothing matches', () => {
        render(<Example />);
        open();
        type('xyz');
        expect(press('End')).toBe(true);
        expect(press('Enter')).toBe(false);
    });

    it('does not open for the focus that a Modal gives it', () => {
        render(<Example />);
        input().dataset.dialog = 'true';
        open();
        expect(listbox()).toBeNull();
        expect(input()).not.toHaveAttribute('data-dialog');
        press('ArrowDown');
        expect(listbox()).toBeInTheDocument();
    });

    it('tells when it opens and closes, and not each time it renders', () => {
        const onChangeOpen = vi.fn();
        const { rerender } = render(<Example onChangeOpen={(isOpen) => onChangeOpen(isOpen)} />);
        rerender(<Example onChangeOpen={(isOpen) => onChangeOpen(isOpen)} />);
        open();
        press('Escape');
        expect(onChangeOpen.mock.calls).toEqual([[false], [true], [false]]);
    });

    it('goes into the modal Sheet around it, which takes no clicks anywhere else', () => {
        const portalContainer = { current: document.body.appendChild(document.createElement('div')) };
        const { rerender } = render(
            <DialogContext.Provider value={{ portalContainer }}>
                <Example />
            </DialogContext.Provider>,
        );
        open();
        expect(portalContainer.current).toContainElement(listbox());
        press('Escape');
        act(() => input().blur());
        const container = document.body.appendChild(document.createElement('div'));
        rerender(
            <DialogContext.Provider value={{ portalContainer }}>
                <Example list={{ container }} />
            </DialogContext.Provider>,
        );
        open();
        expect(container).toContainElement(listbox());
        portalContainer.current.remove();
        container.remove();
    });

    it('goes into the modal Sheet that is open beside the Modal it is in', () => {
        const sheet = document.body.appendChild(document.createElement('div'));
        const letGo = takeInDialogs(sheet);
        render(<Example />);
        open();
        expect(sheet).toContainElement(listbox());
        press('Escape');
        act(() => {
            input().blur();
            letGo();
        });
        open();
        expect(sheet).not.toContainElement(listbox());
        sheet.remove();
    });

    /* ---- Searching ---- */

    it('shows what matches, the best first, and says how many', () => {
        render(
            <Example
                options={['Bigfoot', 'Food', 'Foo', 'Bar', 'My foo'].map((name) => (
                    <ComboboxOption key={name} value={`v-${name}`}>
                        {name}
                    </ComboboxOption>
                ))}
            />,
        );
        open();
        type('foo');
        expect(names()).toEqual(['Foo', 'Food', 'My foo', 'Bigfoot']);
        expect(active()).toHaveTextContent(/^Foo$/);
        expect(screen.getByRole('status')).toHaveTextContent('4 results available');
        type('bar');
        expect(names()).toEqual(['Bar']);
        expect(screen.getByRole('status')).toHaveTextContent('1 result available');
    });

    it('says so when nothing matches', () => {
        const { rerender } = render(<Example />);
        act(() => {
            input().dataset.dialog = 'true';
            input().focus();
        });
        // The text that opens the list matches nothing.
        type('xyz');
        expect(options()).toHaveLength(0);
        expect(within(listbox() as HTMLElement).getByText('No results')).toBeInTheDocument();
        expect(screen.getByRole('status')).toHaveTextContent('No results');
        rerender(<Example list={{ emptyMessage: 'Nothing here', emptyMessageClassName: 'mine' }} />);
        expect(within(listbox() as HTMLElement).getByText('Nothing here')).toHaveClass('mine');
        rerender(<Example list={{ hideOnEmpty: true }} />);
        expect(listbox()).toBeNull();
    });

    it('moves a group with its best option, and keeps actions and last options below', () => {
        const pickAction = vi.fn();
        render(
            <Example
                options={
                    <>
                        <div>
                            <ComboboxOption value="1">Red apple</ComboboxOption>
                        </div>
                        <ComboboxOption displayLast value="2">
                            Apple of last year
                        </ComboboxOption>
                        <div>
                            <ComboboxOption value="3">Apple</ComboboxOption>
                            <ComboboxOption value="4">Pear</ComboboxOption>
                        </div>
                        <ComboboxOption isMenu onCustomSelect={pickAction} value="5">
                            Add a fruit
                        </ComboboxOption>
                    </>
                }
            />,
        );
        open();
        type('apple');
        expect(names()).toEqual(['Apple', 'Red apple', 'Add a fruit', 'Apple of last year']);
        press('ArrowDown');
        press('ArrowDown');
        press('Enter');
        expect(pickAction).toHaveBeenCalledTimes(1);
        expect(listbox()).toBeInTheDocument();
        type('xyz');
        expect(options()).toHaveLength(0);
    });

    it('searches by `label` where the content is no plain text, and with a `filter` of your own', () => {
        const rich = (
            <>
                <ComboboxOption label="France" value="fr">
                    <b>FR</b>
                </ComboboxOption>
                <ComboboxOption value="de">
                    <b>DE</b>
                </ComboboxOption>
            </>
        );
        const filter = vi.fn((all: { value: string }[]) => all.filter(({ value }) => value === 'de'));
        const { rerender } = render(<Example options={rich} />);
        open();
        type('franc');
        expect(names()).toEqual(['FR']);
        rerender(<Example filter={filter as Props['filter']} options={rich} />);
        expect(names()).toEqual(['DE']);
        expect(filter).toHaveBeenLastCalledWith(
            [
                expect.objectContaining({ value: 'fr', label: 'France' }),
                expect.objectContaining({ value: 'de', label: 'DE' }),
            ],
            'franc',
        );
    });

    it('finds and shows an option by its text, however many pieces that has', () => {
        vi.useFakeTimers();
        const [name, code] = ['Singapore', 'SG'];
        render(
            <Example
                options={
                    <>
                        <ComboboxOption value="sin1">
                            {name} ({code})
                        </ComboboxOption>
                        <ComboboxOption value="fra1">
                            <i /> <b>Frankfurt</b>
                        </ComboboxOption>
                    </>
                }
            />,
        );
        open();
        type('sing');
        expect(names()).toEqual(['Singapore (SG)']);
        press('Enter');
        later(150);
        expect(input()).toHaveValue('Singapore (SG)');
        type('frank');
        press('Enter');
        later(150);
        expect(input()).toHaveValue('Frankfurt');
    });

    it('goes by the new text of an option that has got another one', () => {
        vi.useFakeTimers();
        const list = (names: string[]) =>
            names.map((name, index) => (
                <ComboboxOption key={index} value={`${index}`}>
                    {name}
                </ComboboxOption>
            ));
        const { rerender } = render(<Example options={list(['Solo', 'Bandung', 'Jakarta'])} value="1" />);
        open();
        type('s');
        expect(names()).toEqual(['Solo']);
        rerender(<Example options={list(['Semarang', 'Solo', 'Surabaya'])} value="1" />);
        expect(names()).toEqual(['Semarang', 'Solo', 'Surabaya']);
        press('Escape');
        later(150);
        expect(input()).toHaveValue('Solo');
        rerender(<Example options={list(['Three', 'Two', 'One'])} value="1" />);
        later(150);
        expect(input()).toHaveValue('Two');
    });

    it('puts options that come later where they are written', () => {
        const list = (values: string[]) =>
            values.map((value) => (
                <ComboboxOption key={value} value={value}>
                    {value}
                </ComboboxOption>
            ));
        const keepOrder: Props['filter'] = (all) => all;
        const { rerender } = render(<Example filter={keepOrder} options={list(['b', 'd'])} />);
        open();
        rerender(<Example filter={keepOrder} options={list(['a', 'b', 'c', 'd'])} />);
        expect(names()).toEqual(['a', 'b', 'c', 'd']);
        type('x');
        rerender(<Example filter={keepOrder} options={list(['e', 'd', 'a'])} />);
        expect(names()).toEqual(['e', 'd', 'a']);
    });

    it('can take the text from outside, and trim it', () => {
        const onChange = vi.fn();
        function Controlled() {
            const [text, setText] = useState('');
            return (
                <Example
                    input={{
                        onChange: (event) => {
                            onChange(event.target.value);
                            setText(event.target.value.toUpperCase());
                        },
                    }}
                    inputValue={text}
                />
            );
        }
        const { unmount } = render(<Controlled />);
        open();
        type('tw');
        expect(input()).toHaveValue('TW');
        expect(onChange).toHaveBeenCalledWith('tw');
        expect(names()).toEqual(['Two']);
        unmount();
        render(<Example input={{ trimValue: true }} />);
        open();
        type(' two ');
        expect(input()).toHaveValue('two');
    });

    /* ---- Picking ---- */

    it('picks with the mouse: tells the value, closes and shows the name', () => {
        vi.useFakeTimers();
        const onChange = vi.fn();
        render(<Example onChange={onChange} />);
        open();
        type('t');
        pick('Two');
        expect(onChange).toHaveBeenCalledExactlyOnceWith('b');
        expect(listbox()).toBeNull();
        expect(input()).toHaveFocus();
        // The list goes first.
        later(149);
        expect(input()).toHaveValue('t');
        later(1);
        expect(input()).toHaveValue('Two');
    });

    it('calls `onClick` of an option before it picks, and does not pick when that says so', () => {
        const onChange = vi.fn();
        const onClick = vi.fn();
        const option = (
            <ComboboxOption onClick={onClick} value="a">
                One
            </ComboboxOption>
        );
        render(<Example onChange={onChange} options={option} />);
        open();
        onClick.mockImplementationOnce((event: MouseEvent) => event.preventDefault());
        pick('One');
        expect(onClick).toHaveBeenCalledOnce();
        expect(onChange).not.toHaveBeenCalled();
        pick('One');
        expect(onClick).toHaveBeenCalledTimes(2);
        expect(onChange).toHaveBeenCalledExactlyOnceWith('a');
    });

    it('leaves the right button of the mouse to the browser', () => {
        const onChange = vi.fn();
        render(<Example onChange={onChange} />);
        open();
        fireEvent.mouseUp(screen.getByRole('option', { name: 'Two' }), { button: 2 });
        expect(onChange).not.toHaveBeenCalled();
        expect(listbox()).toBeInTheDocument();
    });

    it('opens again with a tap after a pick on an iPad', () => {
        vi.spyOn(navigator, 'platform', 'get').mockReturnValue('iPad');
        render(<Example />);
        open();
        pick('Two');
        expect(input()).toHaveFocus();
        fireEvent.touchEnd(input());
        expect(listbox()).toBeInTheDocument();
    });

    it('marks the option under the mouse, and the selected one with a check', () => {
        render(<Example defaultValue="c" />);
        open();
        fireEvent.mouseMove(screen.getByRole('option', { name: 'Two' }));
        expect(active()).toHaveTextContent('Two');
        const selected = screen.getByRole('option', { name: 'Three' });
        expect(selected).toHaveAttribute('data-highlighted', 'true');
        expect(selected.querySelector('svg')).not.toBeNull();
        expect(active()?.querySelector('svg')).toBeNull();
    });

    it('goes through the options with the keys, around the ends and past disabled ones', () => {
        const onChange = vi.fn();
        render(
            <Example
                onChange={onChange}
                options={
                    <>
                        <ComboboxOption value="a">One</ComboboxOption>
                        <ComboboxOption disabled value="b">
                            Two
                        </ComboboxOption>
                        <ComboboxOption value="c">Three</ComboboxOption>
                    </>
                }
            />,
        );
        open();
        expect(screen.getByRole('option', { name: 'Two' })).toHaveAttribute('aria-disabled', 'true');
        press('ArrowDown');
        expect(active()).toHaveTextContent('Three');
        press('ArrowDown');
        expect(active()).toHaveTextContent('One');
        press('ArrowUp');
        expect(active()).toHaveTextContent('Three');
        press('Home');
        expect(active()).toHaveTextContent('One');
        press('End');
        expect(active()).toHaveTextContent('Three');
        press('Enter');
        expect(onChange).toHaveBeenCalledExactlyOnceWith('c');
    });

    it('lets nobody pick a disabled option with Enter, nor while characters are being put together', () => {
        const onChange = vi.fn();
        render(
            <Example
                onChange={onChange}
                options={
                    <>
                        <ComboboxOption disabled value="a">
                            One
                        </ComboboxOption>
                        <ComboboxOption value="b">Two</ComboboxOption>
                    </>
                }
            />,
        );
        open();
        press('Enter');
        pick('One');
        press('ArrowDown');
        fireEvent.keyDown(input(), { key: 'Enter', isComposing: true });
        // Safari has finished the word by then.
        fireEvent.keyDown(input(), { key: 'Enter', keyCode: 229 });
        expect(onChange).not.toHaveBeenCalled();
        press('Enter');
        expect(onChange).toHaveBeenCalledExactlyOnceWith('b');
    });

    it('stands still when every option is disabled', () => {
        render(
            <Example
                options={
                    <ComboboxOption disabled value="a">
                        One
                    </ComboboxOption>
                }
            />,
        );
        open();
        press('ArrowUp');
        expect(active()).toHaveTextContent('One');
    });

    it('picks with the Tab key when allowed, and still lets the keyboard leave', () => {
        const onChange = vi.fn();
        const { rerender } = render(<Example onChange={onChange} />);
        open();
        expect(press('Tab')).toBe(true);
        rerender(<Example allowTab onChange={onChange} />);
        expect(press('Tab')).toBe(false);
        expect(onChange).toHaveBeenCalledExactlyOnceWith('a');
        expect(press('Tab')).toBe(true);
    });

    it('stays open after a pick with `shouldContinue`', () => {
        const onChange = vi.fn();
        render(<Example onChange={onChange} shouldContinue />);
        open();
        pick('Two');
        pick('Three');
        expect(onChange.mock.calls).toEqual([['b'], ['c']]);
        expect(listbox()).toBeInTheDocument();
    });

    it('keeps the value of a parent that does not take the new one', () => {
        vi.useFakeTimers();
        const { container } = render(<Example name="number" value="a" />);
        const field = container.querySelector<HTMLInputElement>('input[type="hidden"]');
        expect(input()).toHaveValue('One');
        open();
        pick('Two');
        later(150);
        expect(input()).toHaveValue('One');
        expect(field).toHaveValue('a');
    });

    it('sends its value with a form, already in `onChange`', () => {
        const sent: unknown[] = [];
        render(
            <form data-testid="form">
                <Example
                    name="number"
                    onChange={() => {
                        sent.push(new FormData(screen.getByTestId<HTMLFormElement>('form')).get('number'));
                    }}
                />
            </form>,
        );
        open();
        pick('Two');
        expect(sent).toEqual(['b']);
    });

    it('goes back to its first value with the form, unless the page prevents that', () => {
        vi.useFakeTimers();
        const { container, rerender } = render(
            <form>
                <Example defaultValue="a" name="number" />
            </form>,
        );
        const form = container.querySelector('form') as HTMLFormElement;
        const reset = () => {
            act(() => form.reset());
            later(0);
            later(150);
        };
        open();
        pick('Two');
        later(150);
        form.addEventListener('reset', (event) => event.preventDefault(), { once: true });
        reset();
        expect(input()).toHaveValue('Two');
        expect(new FormData(form).get('number')).toBe('b');
        reset();
        expect(input()).toHaveValue('One');
        expect(new FormData(form).get('number')).toBe('a');
        reset();
        expect(input()).toHaveValue('One');
        // The value is up to the page now, but not what was typed without picking anything.
        const controlled = (value: string | null) => (
            <form>
                <Example name="number" value={value} />
            </form>
        );
        rerender(controlled('c'));
        reset();
        expect(input()).toHaveValue('Three');
        rerender(controlled(null));
        type('xyz');
        press('Escape');
        expect(input()).toHaveValue('xyz');
        reset();
        expect(input()).toHaveValue('');
    });

    it('shows the value when no option has it or the option asks for it, or else nothing', () => {
        const { unmount } = render(<Example value="x" />);
        expect(input()).toHaveValue('x');
        unmount();
        const { unmount: unmountRaw } = render(<Example noRawSelectedValue value="x" />);
        expect(input()).toHaveValue('');
        unmountRaw();
        render(
            <Example
                options={
                    <ComboboxOption displayValue value="iad1">
                        Washington
                    </ComboboxOption>
                }
                value="iad1"
            />,
        );
        expect(input()).toHaveValue('iad1');
    });

    /* ---- Clearing ---- */

    it('empties with the cross, which is there as long as there is text', () => {
        const calls: string[] = [];
        render(
            <Example
                defaultValue="b"
                onChange={(value) => calls.push(`change ${value}`)}
                onClear={() => calls.push('clear')}
            />,
        );
        expect(screen.queryByRole('button', { name: 'Open menu' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Clear selected value' }));
        expect(calls).toEqual(['clear', 'change null']);
        expect(input()).toHaveValue('');
        expect(input()).toHaveFocus();
        expect(listbox()).toBeNull();
        expect(screen.queryByRole('button', { name: 'Clear selected value' })).toBeNull();
        expect(screen.getByRole('button', { name: 'Open menu' })).toBeInTheDocument();
    });

    it('can do without the cross and without the arrow', () => {
        const { rerender } = render(<Example clearable={false} defaultValue="b" />);
        expect(screen.getAllByRole('button')).toEqual([screen.getByRole('button', { name: 'Open menu' })]);
        rerender(<Example clearable={false} showMenuButton={false} />);
        expect(screen.queryAllByRole('button')).toHaveLength(0);
    });

    it('is emptied from outside with `null`', () => {
        const { rerender } = render(<Example value="b" />);
        expect(input()).toHaveValue('Two');
        rerender(<Example value={null} />);
        expect(input()).toHaveValue('');
    });

    /* ---- Parts ---- */

    it('puts a prefix and a suffix on an option, and the suffix into the field when asked', () => {
        const option = (
            <ComboboxOption prefix="P" suffix="S" truncatePrefix truncateSuffix value="a">
                One
            </ComboboxOption>
        );
        const { container } = render(<Example defaultValue="a" displaySelectedSuffix options={option} />);
        expect(container.querySelector('.selectedSuffix')).toHaveTextContent('S');
        open();
        const row = options()[0];
        expect(row.querySelector('[data-oxobz-combobox-option-prefix]')).toHaveTextContent('P');
        expect(row.querySelector('[data-oxobz-combobox-option-suffix]')?.className).toContain('truncate');
        // The suffix stands where the check would.
        expect(row.querySelector('svg')).toBeNull();
    });

    it('counts the height of the panel from its rows, up to five and a half', () => {
        const many = Array.from({ length: 8 }, (_, index) => (
            <ComboboxOption key={index} value={`${index}`}>{`Option ${index}`}</ComboboxOption>
        ));
        const { rerender } = render(<Example />);
        open();
        const panel = () => screen.getByRole('dialog');
        expect(panel()).toHaveStyle({ height: '120px', maxHeight: '210px', overflowY: 'hidden' });
        rerender(<Example options={many} />);
        expect(panel()).toHaveStyle({ height: '300px', maxHeight: '210px', overflowY: 'auto' });
        rerender(<Example list={{ maxVisibleOptions: 3, maxWidth: 500, className: 'mine' }} options={many} />);
        expect(panel()).toHaveStyle({ maxHeight: '138px', maxWidth: '500px' });
        expect(panel()).toHaveClass('mine');
        rerender(<Example list={{ autoHeight: true, width: 300 }} options={many} />);
        expect(panel()).toHaveStyle({ height: 'auto', width: '300px', overflowY: 'auto' });
    });

    it('leads to the footer and back with the arrows, and closes when the focus leaves from there', () => {
        const add = vi.fn();
        render(
            <>
                <Example list={{ ListFooterComponent: <button onClick={add}>Add</button> }} />
                <button>Next</button>
            </>,
        );
        const footer = () => screen.getByRole('button', { name: 'Add' });
        open();
        press('ArrowUp');
        expect(footer()).toHaveFocus();
        expect(listbox()).toBeInTheDocument();
        press('ArrowDown');
        expect(input()).toHaveFocus();
        expect(active()).toHaveTextContent('One');
        press('End');
        press('ArrowDown');
        expect(footer()).toHaveFocus();
        press('ArrowUp');
        expect(active()).toHaveTextContent('Three');
        press('ArrowDown');
        act(() => screen.getByRole('button', { name: 'Next' }).focus());
        expect(listbox()).toBeNull();
    });

    it('leads to the footer when nothing matches, and gives the focus back after its click', () => {
        vi.useFakeTimers();
        const Footer = () => <button>Add</button>;
        render(<Example list={{ ListFooterComponent: Footer }} />);
        open();
        type('xyz');
        press('ArrowDown');
        const footer = screen.getByRole('button', { name: 'Add' });
        expect(footer).toHaveFocus();
        fireEvent.click(footer);
        later(0);
        expect(input()).toHaveFocus();
        expect(listbox()).toBeInTheDocument();
        press('ArrowDown');
        press('Escape');
        expect(input()).toHaveFocus();
        expect(listbox()).toBeNull();
    });

    it('passes on the props and refs of its parts', () => {
        const field = createRef<HTMLInputElement>();
        const list = createRef<HTMLUListElement>();
        const option = createRef<HTMLLIElement>();
        const onKeyDown = vi.fn();
        render(
            <Combobox>
                <ComboboxInput ref={field} className="field-class" data-testid="field" id="own" onKeyDown={onKeyDown} />
                <ComboboxList ref={list} data-testid="list">
                    <ComboboxOption
                        ref={option}
                        className="option-class"
                        data-testid="option"
                        ignoreDefaultHeight
                        value="a"
                    >
                        One
                    </ComboboxOption>
                </ComboboxList>
            </Combobox>,
        );
        open();
        expect(field.current).toBe(screen.getByTestId('field'));
        expect(field.current).toHaveAttribute('id', 'own');
        expect(field.current?.className).toMatch(/field-class$/);
        expect(list.current).toBe(screen.getByTestId('list'));
        expect(option.current).toBe(screen.getByTestId('option'));
        expect(option.current?.className).toMatch(/anyHeight option-class$/);
        press('ArrowDown');
        expect(onKeyDown).toHaveBeenCalledTimes(1);
    });

    it('lets the page have a key first, and keep it', () => {
        const onChange = vi.fn();
        const onKeyDown = vi.fn((event: React.KeyboardEvent) => event.preventDefault());
        render(<Example input={{ onKeyDown }} onChange={onChange} />);
        open();
        press('Enter');
        expect(onKeyDown).toHaveBeenCalledOnce();
        expect(onChange).not.toHaveBeenCalled();
        expect(listbox()).toBeInTheDocument();
    });

    it('has its parts as members, and they only work inside', () => {
        expect([Combobox.Input, Combobox.List, Combobox.Option]).toEqual([ComboboxInput, ComboboxList, ComboboxOption]);
        vi.spyOn(console, 'error').mockImplementation(() => {});
        expect(() => render(<ComboboxInput />)).toThrow('ComboboxInput must be used within a <Combobox>.');
    });

    it('can be steered by its ref, which is also its element', () => {
        const ref = createRef<ComboboxHandle>();
        const onChange = vi.fn();
        render(
            <Combobox ref={ref} onChange={onChange}>
                <ComboboxInput />
                <ComboboxList>{NUMBERS}</ComboboxList>
            </Combobox>,
        );
        const steer = (go: (combobox: ComboboxHandle) => void) => act(() => go(ref.current as ComboboxHandle));
        expect(ref.current).toBe(root());
        steer((combobox) => combobox.focus());
        expect(input()).toHaveFocus();
        steer((combobox) => combobox.setSelectedIndex(2));
        expect(active()).toHaveTextContent('Three');
        expect(ref.current?.getSelectedIndex()).toBe(2);
        steer((combobox) => combobox.close());
        expect(listbox()).toBeNull();
        steer((combobox) => combobox.setValue('Tw'));
        expect(input()).toHaveValue('Tw');
        steer((combobox) => combobox.setSelectedValue('b'));
        expect(screen.getByRole('option', { name: 'Two' })).toHaveAttribute('data-highlighted', 'true');
        steer((combobox) => combobox.clear());
        expect(input()).toHaveValue('');
        expect(onChange).not.toHaveBeenCalled();
    });
});

describe('Combobox on a phone', () => {
    const trigger = () => root().querySelector('[aria-haspopup="dialog"]') as HTMLElement;
    const drawer = () => screen.queryByRole('dialog');
    const finish = () => act(() => new Promise((resolve) => setTimeout(resolve, 60)));

    it('opens a drawer with the field and the list, and gives the focus back', async () => {
        onPhone();
        const onChange = vi.fn();
        const select = vi.spyOn(HTMLInputElement.prototype, 'select');
        render(<Example onChange={onChange} />);
        expect(screen.queryByRole('searchbox')).toBeNull();
        expect(trigger()).toHaveTextContent('Search...');
        expect(trigger()).toHaveAttribute('aria-haspopup', 'dialog');
        expect(trigger().className).toContain('isEmpty');
        fireEvent.click(trigger());
        await finish();
        expect(drawer()).toContainElement(input());
        // Chrome gives it the focus with that, and one can type at once.
        expect(select).toHaveBeenCalled();
        expect(drawer()).toContainElement(listbox());
        expect(listbox()).toHaveStyle({ minHeight: `${window.innerHeight}px` });
        type('tw');
        expect(names()).toEqual(['Two']);
        pick('Two');
        expect(onChange).toHaveBeenCalledExactlyOnceWith('b');
        await finish();
        expect(drawer()).toBeNull();
        expect(trigger()).toHaveFocus();
        await act(() => new Promise((resolve) => setTimeout(resolve, 150)));
        expect(trigger()).toHaveTextContent('Two');
    });

    it('starts at the first option in the drawer, where the selected one may be out of sight', async () => {
        onPhone();
        render(<Example defaultValue="c" />);
        fireEvent.click(trigger());
        await finish();
        expect(active()).toHaveTextContent('One');
    });

    it('takes the keyboard away under a finger, and leaves the focus alone under a mouse', async () => {
        onPhone();
        render(<Example />);
        fireEvent.click(trigger());
        await finish();
        open();
        fireEvent.pointerOver(options()[1], { pointerType: 'mouse' });
        await finish();
        expect(input()).toHaveFocus();
        fireEvent.pointerOver(options()[1], { pointerType: 'touch' });
        await finish();
        expect(input()).not.toHaveFocus();
    });

    it('stays open when the focus goes from the footer to the rest of the drawer', async () => {
        onPhone();
        render(<Example list={{ ListFooterComponent: <button>Add</button> }} />);
        fireEvent.click(trigger());
        await finish();
        const footer = screen.getByRole('button', { name: 'Add' });
        act(() => footer.focus());
        act(() => footer.blur());
        expect(listbox()).toBeInTheDocument();
    });

    it('is reached by the label that points to it', async () => {
        onPhone();
        render(
            <>
                <label htmlFor="country">Country</label>
                <Example id="country" />
            </>,
        );
        expect(screen.getByLabelText('Country')).toBe(trigger());
        fireEvent.click(screen.getByText('Country'));
        await finish();
        expect(input()).toHaveAttribute('id', 'country-search');
    });

    it('says on the button what it is for, and names the drawer', async () => {
        onPhone();
        const { rerender } = render(<Example aria-label="Search" />);
        // The text in it says so already.
        expect(trigger()).not.toHaveAttribute('aria-label');
        rerender(<Example aria-label="Country" value="b" />);
        expect(trigger()).toHaveAccessibleName('Country: Two');
        rerender(<Example aria-label="Country" value={null} />);
        expect(trigger()).toHaveAccessibleName('Country: Search...');
        fireEvent.click(trigger());
        await finish();
        expect(drawer()).toHaveAccessibleName('Country');
    });

    it('opens and closes with the arrow when the button of the mouse comes up again', async () => {
        onPhone();
        render(<Example />);
        const arrow = screen.getByRole('button', { name: 'Open menu' });
        fireEvent.mouseDown(arrow);
        await finish();
        // It would come up under the mouse, which then picks what it is released on.
        expect(drawer()).toBeNull();
        fireEvent.click(arrow);
        await finish();
        fireEvent.click(within(drawer() as HTMLElement).getByRole('button', { name: 'Close menu' }));
        await finish();
        expect(drawer()).toBeNull();
    });

    it('gives the focus to the button when the cross goes', () => {
        onPhone();
        render(<Example defaultValue="b" />);
        fireEvent.click(screen.getByRole('button', { name: 'Clear selected value' }));
        expect(trigger()).toHaveFocus();
        expect(drawer()).toBeNull();
    });

    it('does not hold the form for a `required` that nobody can see, unless the page says it itself', () => {
        onPhone();
        const form = (field: Partial<ComponentProps<typeof ComboboxInput>>) => (
            <form>
                <Example input={{ required: true, ...field }} />
            </form>
        );
        const { container, rerender } = render(form({}));
        expect(container.querySelector('form')).toBeValid();
        rerender(form({ onInvalid: () => {} }));
        expect(container.querySelector('form')).toBeInvalid();
    });

    it('names the button, and leaves the drawer out when told to', () => {
        onPhone();
        const { rerender } = render(<Example mobileTriggerLabel="Country" name="country" />);
        expect(trigger()).toHaveAccessibleName('Country');
        expect(trigger()).toHaveAttribute('data-field-name', 'country');
        rerender(<Example disableMobileDrawer />);
        open();
        expect(listbox()).toBeInTheDocument();
        expect(document.querySelector('[data-drawer-content]')).toBeNull();
    });

    it('puts the drawer into the modal Sheet around it, where the focus can go', async () => {
        onPhone();
        const portalContainer = { current: document.body.appendChild(document.createElement('div')) };
        render(
            <DialogContext.Provider value={{ portalContainer }}>
                <Example />
            </DialogContext.Provider>,
        );
        fireEvent.click(trigger());
        await finish();
        expect(portalContainer.current).toContainElement(drawer());
        portalContainer.current.remove();
    });
});
