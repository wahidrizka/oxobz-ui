import { createRef, useState, type FormEvent } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DisabledContext } from '../../utils/disabled-context';
import { AddressInput, type AddressInputProps, type AddressLookupContext, type AddressSuggestion } from './AddressInput';
import { getAddressErrors, type AddressValue } from './address';

type Answer = { resolve: (value: unknown) => void; reject: (reason: Error) => void };

const LEMON: AddressSuggestion[] = [
    { id: 'walnut', label: '340 S Lemon Avenue', description: 'Walnut, California, United States' },
    { id: 'austin', label: '120 Lemon Street', description: 'Austin, Texas, United States' },
];
const WALNUT = { line1: '340 S Lemon Avenue', city: 'Walnut', region: 'California', postalCode: '91789' };

/** A provider whose answers are given by the test, in any order. */
function fakeProvider() {
    const answers: Answer[] = [];
    const wait = () =>
        vi.fn(
            (_: unknown, _context: AddressLookupContext) =>
                new Promise<never>((resolve, reject) =>
                    answers.push({ resolve: (value) => resolve(value as never), reject }),
                ),
        );
    return { answers, search: wait(), resolve: wait() };
}

function Address({ value: start = { country: 'US' }, onChange, ...props }: AddressInputProps) {
    const [value, setValue] = useState<Partial<AddressValue>>(start);
    return (
        <AddressInput
            // All 252 make the tests slow.
            countries={['US', 'CA']}
            value={value}
            onChange={(next, details) => {
                setValue(next);
                onChange?.(next, details);
            }}
            {...props}
        />
    );
}

const later = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
const answer = async (request: Answer, value: unknown) => {
    request.resolve(value);
    await later();
};
const street = () => screen.getByLabelText<HTMLInputElement>('Street Address', { selector: 'input' });
const type = (text: string) => {
    act(() => street().focus());
    fireEvent.change(street(), { target: { value: text } });
};
const press = async (key: string, init = {}) => {
    fireEvent.keyDown(document.activeElement ?? document.body, { key, ...init });
    await later();
};
const options = () => screen.queryAllByRole('option').map((option) => option.textContent);
const markAsFilledIn = (field: HTMLInputElement) => {
    const matches = field.matches.bind(field);
    field.matches = (selector: string) => selector === ':autofill' || matches(selector);
};
/** The way Chrome fills in a field: no focus comes or goes. */
const autofill = (field: HTMLInputElement, text: string) => {
    markAsFilledIn(field);
    fireEvent.change(field, { target: { value: text } });
};
const names = (container: HTMLElement) =>
    Array.from(container.querySelectorAll<HTMLInputElement>('input, select'), (field) => field.name).filter(Boolean);

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('AddressInput without a provider', () => {
    it('asks for the fields of the country, in its order and with its words', () => {
        const { container } = render(<AddressInput defaultValue={{ country: 'DE' }} />);
        expect(screen.getByRole('group', { name: 'Address' })).toBeInTheDocument();
        expect(screen.getByLabelText('Country', { selector: 'input' })).toHaveValue('Germany');
        expect(names(container)).toEqual([
            'address.country',
            'address.line1',
            'address.line2',
            'address.postalCode',
            'address.city',
        ]);
        expect(screen.getByLabelText('Postal Code').closest('.row')).toContainElement(screen.getByLabelText('City'));
        expect(street()).toBeRequired();
        expect(screen.getByLabelText('Address Line 2 (Optional)')).not.toBeRequired();
    });

    it('lets a region be picked where the country has a list, beside the postal code', () => {
        const onChange = vi.fn();
        render(<Address countries={['US', 'CA']} onChange={onChange} />);
        const state = screen.getByRole('combobox', { name: 'State' });
        expect(within(state).getAllByRole('option')).toHaveLength(63);
        expect(within(state).getAllByRole('option')[0]).toHaveTextContent('Select a state');
        expect(state.closest('.row')).toContainElement(screen.getByLabelText('ZIP Code'));
        expect(state.closest('.row')).not.toContainElement(screen.getByLabelText('City'));
        fireEvent.change(state, { target: { value: 'CA' } });
        expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ country: 'US', region: 'CA' }), {
            complete: false,
            source: 'input',
        });
    });

    it('says when nothing required is missing any more', () => {
        const onChange = vi.fn();
        render(<Address onChange={onChange} value={{ country: 'US', ...WALNUT, postalCode: '' }} />);
        fireEvent.change(screen.getByLabelText('ZIP Code'), { target: { value: '91789' } });
        expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ region: 'CA', postalCode: '91789' }), {
            complete: true,
            source: 'input',
        });
    });

    it('starts over with what belongs to a country when that changes', async () => {
        const onChange = vi.fn();
        render(<Address countries={['US', 'JP']} onChange={onChange} value={{ country: 'us', ...WALNUT }} />);
        act(() => screen.getByLabelText('Country', { selector: 'input' }).focus());
        fireEvent.change(screen.getByLabelText('Country', { selector: 'input' }), { target: { value: 'jap' } });
        await press('Enter');
        expect(onChange).toHaveBeenLastCalledWith(
            expect.objectContaining({ country: 'JP', line1: '340 S Lemon Avenue', city: 'Walnut', region: '', postalCode: '' }),
            { complete: false, source: 'country' },
        );
        expect(screen.getByLabelText('Prefecture')).toHaveValue('');
        expect(screen.queryByLabelText('State')).toBeNull();
    });

    it.each(['kanada', 'ca', 'Canada'])('takes the country that the browser fills in as %s', (text) => {
        const onChange = vi.fn();
        render(<Address countries={['US', 'CA']} locale="de" onChange={onChange} />);
        const country = screen.getByLabelText<HTMLInputElement>('Country', { selector: 'input' });
        autofill(country, text);
        expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ country: 'CA' }), expect.anything());
        expect(country).toHaveValue('Kanada');
        expect(screen.queryByRole('listbox')).toBeNull();
    });

    it('keeps the country when the next field is filled in at once', () => {
        const onChange = vi.fn();
        render(<AddressInput countries={['US', 'CA']} onChange={onChange} />);
        const country = screen.getByLabelText<HTMLInputElement>('Country', { selector: 'input' });
        act(() => {
            country.focus();
            fireEvent.change(country, { target: { value: 'Canada' } });
            markAsFilledIn(country);
            type('1 Main St');
        });
        expect(onChange).toHaveBeenLastCalledWith(
            expect.objectContaining({ country: 'CA', line1: '1 Main St' }),
            expect.anything(),
        );
    });

    it('does not show a country that it cannot take', () => {
        render(<Address countries={['US', 'CA']} />);
        const country = screen.getByLabelText<HTMLInputElement>('Country', { selector: 'input' });
        autofill(country, 'Germany');
        expect(country).toHaveValue('United States');
        expect(screen.queryByRole('listbox')).toBeNull();
    });

    it('goes back to its first address with the form, unless the page prevents it', async () => {
        const onReset = vi.fn((event: FormEvent) => event.preventDefault());
        render(
            <form data-testid="form" onReset={onReset}>
                <AddressInput defaultValue={{ country: 'US', city: 'Walnut', region: 'CA' }} />
            </form>,
        );
        const form = screen.getByTestId<HTMLFormElement>('form');
        const reset = async () => {
            fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Austin' } });
            fireEvent.change(screen.getByLabelText('State'), { target: { value: 'TX' } });
            form.reset();
            await later();
            const sent = new FormData(form);
            return [sent.get('address.city'), sent.get('address.region')];
        };
        expect(await reset()).toEqual(['Austin', 'TX']);
        onReset.mockImplementation(() => {});
        expect(await reset()).toEqual(['Walnut', 'CA']);
    });

    it('asks for a country when a form is sent without one', async () => {
        render(<AddressInput countries={['US', 'HK']} />);
        const country = screen.getByLabelText<HTMLInputElement>('Country', { selector: 'input' });
        expect(country.validationMessage).toBe('Select a country.');
        fireEvent.invalid(country);
        await later();
        expect(screen.getByRole('alert')).toHaveTextContent('Select a country.');
        expect(country).toHaveFocus();
        expect(country).toHaveAccessibleDescription('Select a country.');
    });

    it('names the countries in the given language and sorts them by it', async () => {
        render(<AddressInput countries={['US', 'DE', 'AT', 'xx']} defaultValue={{ country: 'AT' }} locale="de" />);
        const country = screen.getByLabelText('Country', { selector: 'input' });
        expect(country).toHaveValue('Österreich');
        act(() => country.focus());
        expect(options()).toEqual(['Deutschland', 'Österreich', 'Vereinigte Staaten']);
    });

    it('follows the rules, the fields and the names it is given', () => {
        const ref = createRef<HTMLDivElement>();
        const { container } = render(
            <AddressInput
                ref={ref}
                aria-label="Shipping address"
                autoComplete="shipping"
                className="mine"
                countryRules={{ DE: { regions: [{ value: 'BE', label: 'Berlin' }], required: ['region'] } }}
                defaultValue={{ country: 'DE', region: 'berlin' }}
                fields={['line1', 'region']}
                id="home"
                name="ship"
            />,
        );
        expect(ref.current).toBe(screen.getByRole('group', { name: 'Shipping address' }));
        expect(ref.current).toHaveClass('root', 'mine');
        expect(ref.current).not.toHaveAttribute('id');
        expect(names(container)).toEqual(['ship.country', 'ship.line1', 'ship.region']);
        expect(screen.getByLabelText('Region')).toHaveValue('BE');
        expect(screen.getByLabelText('Street Address (Optional)')).toHaveAttribute('id', 'home-line1');
        expect(screen.getByLabelText('Street Address (Optional)')).toHaveAttribute('autocomplete', 'shipping address-line1');
    });

    it('is disabled with the fieldset around it', () => {
        const { container } = render(
            <DisabledContext.Provider value>
                <AddressInput defaultValue={{ country: 'US' }} />
            </DisabledContext.Provider>,
        );
        for (const field of container.querySelectorAll('input, select')) expect(field).toBeDisabled();
    });

    it('leaves the Enter key to the form', () => {
        render(<AddressInput defaultValue={{ country: 'US' }} />);
        expect(fireEvent.keyDown(street(), { key: 'Enter' })).toBe(true);
    });
});

describe('AddressInput with a provider', () => {
    it('shows the other fields only once they are needed', async () => {
        const provider = fakeProvider();
        const { container, rerender } = render(<Address provider={provider} />);
        expect(names(container)).toEqual(['address.country', 'address.line1']);
        rerender(<Address errors={{ line1: 'Enter street address.' }} provider={provider} />);
        expect(street()).toHaveAccessibleDescription('Enter street address.');
        expect(screen.queryByLabelText('City')).toBeNull();
        rerender(<Address errors={{ city: 'Enter city.' }} provider={provider} />);
        expect(screen.getByLabelText('City')).toHaveAccessibleDescription('Enter city.');
        rerender(<Address provider={provider} />);
        expect(screen.getByLabelText('City')).toBeInTheDocument();
    });

    it('shows them when the street is left with something in it', () => {
        render(<Address provider={fakeProvider()} />);
        act(() => street().focus());
        act(() => street().blur());
        expect(screen.queryByLabelText('City')).toBeNull();
        type('Le');
        fireEvent.keyDown(street(), { key: 'Tab' });
        expect(screen.getByLabelText('City')).toBeInTheDocument();
    });

    it('shows them to the browser that fills in the street, and leaves the list closed', () => {
        render(<Address provider={fakeProvider()} />);
        autofill(street(), '340 S Lemon Avenue');
        expect(screen.getByLabelText('City')).toBeInTheDocument();
        expect(screen.queryByRole('listbox')).toBeNull();
    });

    it('starts over with the form, also after a search that has failed', async () => {
        const provider = fakeProvider();
        render(
            <form>
                <AddressInput defaultValue={{ country: 'US' }} provider={provider} />
            </form>,
        );
        type('Lemon');
        await later(350);
        provider.answers[0].reject(new Error('Offline'));
        await later();
        street().form?.reset();
        await later();
        expect(street()).toHaveValue('');
        expect(street()).toHaveAttribute('role', 'searchbox');
        expect(screen.queryByText('Enter the remaining address details.')).toBeNull();
    });

    it('leaves a reset to the page when that keeps the address', async () => {
        const provider = fakeProvider();
        render(
            <form>
                <Address provider={provider} />
            </form>,
        );
        type('Lemon');
        street().form?.reset();
        await later(350);
        expect(street()).toHaveValue('Lemon');
        expect(provider.search).toHaveBeenCalledOnce();
    });

    it('searches after a pause, fills the address in and goes on to the next field', async () => {
        const provider = fakeProvider();
        const onChange = vi.fn();
        const onLookupStateChange = vi.fn();
        render(<Address locale="en" onChange={onChange} onLookupStateChange={onLookupStateChange} provider={provider} />);
        type('Le');
        expect(screen.getByRole('listbox')).toHaveTextContent('Start typing to find your address.');
        await later(1000);
        type('Lemon');
        await later(349);
        expect(provider.search).not.toHaveBeenCalled();
        expect(screen.getByText('Searching…')).toBeVisible();
        await later(1);
        expect(provider.search).toHaveBeenCalledExactlyOnceWith('Lemon', {
            country: 'US',
            locale: 'en',
            sessionId: expect.stringMatching(/-0$/),
            signal: expect.any(AbortSignal),
        });
        expect(onLookupStateChange).toHaveBeenLastCalledWith('searching');
        expect(screen.getByText('Searching for addresses…')).toHaveAttribute('aria-live', 'polite');

        await answer(provider.answers[0], [{ id: '', label: 'No id' }, ...LEMON, { ...LEMON[0], label: 'Twice' }]);
        expect(options()).toEqual([
            '340 S Lemon AvenueWalnut, California, United States',
            '120 Lemon StreetAustin, Texas, United States',
        ]);
        await press('ArrowDown');
        await press('Enter');
        expect(provider.resolve.mock.calls[0][0]).toBe(LEMON[1]);
        expect(provider.resolve.mock.calls[0][1].sessionId).toBe(provider.search.mock.calls[0][1].sessionId);
        expect(street()).toHaveValue('120 Lemon Street');
        expect(screen.getByText('Loading address…')).toBeVisible();
        expect(screen.getByRole('group')).toHaveAttribute('aria-busy', 'true');
        expect(onLookupStateChange).toHaveBeenLastCalledWith('resolving');

        await answer(provider.answers[1], { ...WALNUT, postalCode: '' });
        expect(onChange).toHaveBeenLastCalledWith(
            { country: 'US', ...WALNUT, region: 'CA', postalCode: '', line2: '', dependentLocality: '', sortingCode: '' },
            { complete: false, source: 'suggestion' },
        );
        expect(screen.getByLabelText('ZIP Code')).toHaveFocus();
        expect(screen.getByText('Address filled. Review the details below.')).toBeInTheDocument();
        expect(screen.queryByRole('listbox')).toBeNull();
        expect(onLookupStateChange).toHaveBeenLastCalledWith('idle');

        type('Lemon 2');
        await later(350);
        expect(provider.search.mock.calls[1][1].sessionId).toMatch(/-1$/);
    });

    it('drops the answer to an older search, however late it comes', async () => {
        const provider = fakeProvider();
        render(<Address provider={provider} />);
        type('Lem');
        await later(350);
        type('Lemon');
        expect(provider.search.mock.calls[0][1].signal.aborted).toBe(true);
        await later(350);
        await answer(provider.answers[1], [LEMON[1]]);
        await answer(provider.answers[0], [LEMON[0]]);
        expect(options()).toEqual(['120 Lemon StreetAustin, Texas, United States']);
    });

    it('waits for the running search on Enter and takes its first suggestion', async () => {
        const provider = fakeProvider();
        render(<Address provider={provider} />);
        type('Lemon');
        await later(350);
        await press('Enter');
        expect(screen.getByText('Completing address…')).toBeInTheDocument();
        await answer(provider.answers[0], LEMON);
        expect(provider.search).toHaveBeenCalledOnce();
        expect(provider.resolve.mock.calls[0][0]).toBe(LEMON[0]);
        await answer(provider.answers[1], { ...WALNUT, postalCode: 91789 });
        expect(screen.getByLabelText('City')).toHaveValue('Walnut');
        expect(screen.getByLabelText('ZIP Code')).toHaveValue('91789');
        expect(screen.getByLabelText('Address Line 2 (Optional)')).toHaveFocus();
    });

    it('picks with Enter from a list that is open, and goes on by hand after Escape', async () => {
        const provider = fakeProvider();
        render(<Address provider={provider} />);
        type('Lemon');
        await later(350);
        await answer(provider.answers[0], LEMON);
        await press('Escape');
        expect(screen.queryByRole('listbox')).toBeNull();
        await press('Enter');
        expect(provider.resolve).not.toHaveBeenCalled();
        expect(screen.getByLabelText('City')).toHaveFocus();

        type('Lemons');
        await later(350);
        await answer(provider.answers[1], LEMON);
        await press('Escape');
        fireEvent.mouseDown(street());
        await press('Enter');
        expect(provider.resolve.mock.calls[0][0]).toBe(LEMON[0]);
    });

    it('leaves alone what was typed elsewhere while an address was loading', async () => {
        const provider = fakeProvider();
        function Page() {
            const [form, setForm] = useState({ phone: '', address: { country: 'US' } as Partial<AddressValue> });
            return (
                <>
                    <AddressInput
                        onChange={(address) => setForm({ ...form, address })}
                        provider={provider}
                        value={form.address}
                    />
                    <input
                        aria-label="Phone"
                        onChange={(event) => setForm({ ...form, phone: event.currentTarget.value })}
                        value={form.phone}
                    />
                </>
            );
        }
        render(<Page />);
        type('Lemon');
        await press('Enter');
        await answer(provider.answers[0], LEMON);
        fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '0812' } });
        await answer(provider.answers[1], WALNUT);
        expect(screen.getByLabelText('City')).toHaveValue('Walnut');
        expect(screen.getByLabelText('Phone')).toHaveValue('0812');
    });

    it('keeps the street that was picked when another field is filled in before the rest has come', async () => {
        const provider = fakeProvider();
        render(<Address provider={provider} />);
        type('Lemon');
        await press('Enter');
        await answer(provider.answers[0], LEMON);
        fireEvent.keyDown(street(), { key: 'Tab' });
        fireEvent.change(screen.getByLabelText('Address Line 2 (Optional)'), { target: { value: 'Apt 4' } });
        await answer(provider.answers[1], { ...WALNUT, line1: 'Too late' });
        expect(street()).toHaveValue('340 S Lemon Avenue');
        expect(screen.getByLabelText('Address Line 2 (Optional)')).toHaveValue('Apt 4');
    });

    it('searches once on Enter before the pause is over', async () => {
        const provider = fakeProvider();
        render(<Address provider={provider} />);
        type('Lemon');
        await press('Enter');
        await later(1000);
        expect(provider.search).toHaveBeenCalledOnce();
        await answer(provider.answers[0], []);
        expect(screen.getByText('Enter the remaining address details.')).toBeInTheDocument();
        expect(screen.getByLabelText('City')).toHaveFocus();
    });

    it('can be used again with Enter when the answer changes nothing', async () => {
        const provider = fakeProvider();
        const known = { line1: '340 S Lemon Avenue', city: 'Walnut' };
        render(<Address provider={provider} value={{ country: 'US', ...known }} />);
        act(() => street().focus());
        await press('Enter');
        await answer(provider.answers[0], LEMON);
        await answer(provider.answers[1], known);
        act(() => street().focus());
        await press('Enter');
        expect(provider.search).toHaveBeenCalledTimes(2);
    });

    it('leaves a whole address as it is when nothing was typed before Enter', async () => {
        const provider = fakeProvider();
        const onChange = vi.fn();
        render(<Address onChange={onChange} provider={provider} value={{ country: 'US', ...WALNUT }} />);
        act(() => street().focus());
        await press('Enter');
        expect(provider.search).not.toHaveBeenCalled();
        expect(onChange).not.toHaveBeenCalled();
        expect(screen.getByLabelText('Address Line 2 (Optional)')).toHaveFocus();
    });

    it.each([
        ['fails', (provider: ReturnType<typeof fakeProvider>) => provider.answers[0].reject(new Error('Offline'))],
        ['takes too long', () => vi.advanceTimersByTime(10000)],
    ])('goes on by hand when the search %s, until the street is edited', async (_, happens) => {
        const provider = fakeProvider();
        render(<Address provider={provider} />);
        type('Lemon');
        await later(350);
        happens(provider);
        await later();
        expect(street()).toHaveValue('Lemon');
        expect(street()).toHaveFocus();
        expect(street()).not.toHaveAttribute('role');
        expect(screen.getByLabelText('City')).toBeInTheDocument();
        expect(screen.getByText('Enter the remaining address details.')).toBeInTheDocument();
        // A letter in the middle, and the next one goes there as well.
        fireEvent.change(street(), { target: { value: 'Lemmon', selectionStart: 3, selectionEnd: 3 } });
        expect(street()).toHaveAttribute('role', 'searchbox');
        expect(street()).toHaveFocus();
        expect([street().selectionStart, street().selectionEnd]).toEqual([3, 3]);
        await later(350);
        expect(provider.search).toHaveBeenCalledTimes(2);
        provider.answers[1].reject(new Error('Offline'));
        await later();
        expect(street()).not.toHaveAttribute('role');
        expect([street().selectionStart, street().selectionEnd]).toEqual([3, 3]);
    });

    it('keeps the field while an input method puts a word together in it', async () => {
        const provider = fakeProvider();
        render(<Address provider={provider} />);
        type('しぶy');
        const search = street();
        fireEvent.compositionStart(search);
        await later(350);
        provider.answers[0].reject(new Error('Offline'));
        await later();
        expect(street()).toBe(search);
        expect(screen.queryByRole('listbox')).toBeNull();
        expect(screen.getByLabelText('City')).toBeInTheDocument();
        fireEvent.compositionEnd(search);
        type('渋谷 1');
        await later(350);
        provider.answers[1].reject(new Error('Offline'));
        await later();
        const plain = street();
        expect(plain).not.toBe(search);
        fireEvent.compositionStart(plain);
        type('渋谷 1e');
        expect(street()).toBe(plain);
    });

    it('does not take the focus back when the search fails after the street was left', async () => {
        const provider = fakeProvider();
        render(<Address provider={provider} />);
        type('Lemon');
        await later(350);
        fireEvent.keyDown(street(), { key: 'Tab' });
        act(() => screen.getByLabelText('City').focus());
        provider.answers[0].reject(new Error('Offline'));
        await later();
        expect(street()).not.toHaveAttribute('role');
        expect(screen.getByLabelText('City')).toHaveFocus();
    });

    it('outlives a provider that throws at once', async () => {
        const provider = fakeProvider();
        provider.search.mockImplementation(() => {
            throw new Error('No key');
        });
        render(<Address provider={provider} />);
        type('Lemon');
        await later(350);
        expect(street()).toHaveFocus();
        expect(screen.getByLabelText('City')).toBeInTheDocument();
    });

    it.each([
        ['nothing', {}],
        ['an address in another country', { ...WALNUT, country: 'CA' }],
    ])('says that an address could not be loaded when the answer is %s', async (_, found) => {
        const provider = fakeProvider();
        const onChange = vi.fn();
        render(<Address onChange={onChange} provider={provider} />);
        type('Lemon');
        await later(350);
        await answer(provider.answers[0], LEMON);
        await press('Enter');
        onChange.mockClear();
        await answer(provider.answers[1], found);
        expect(screen.getByText('Failed to load this address. Enter your address manually.')).toHaveClass('failure');
        expect(street()).toHaveValue('Lemon');
        expect(onChange).not.toHaveBeenCalled();
    });

    it('stops loading an address with Escape', async () => {
        const provider = fakeProvider();
        const onChange = vi.fn();
        render(<Address onChange={onChange} provider={provider} />);
        type('Lemon');
        await later(350);
        await answer(provider.answers[0], LEMON);
        await press('Enter');
        onChange.mockClear();
        await press('Escape');
        expect(provider.resolve.mock.calls[0][1].signal.aborted).toBe(true);
        expect(street()).toHaveValue('Lemon');
        await answer(provider.answers[1], WALNUT);
        expect(onChange).not.toHaveBeenCalled();
        expect(screen.getByText('Enter the remaining address details.')).toBeInTheDocument();
    });

    it('says when nothing matches, and goes on with Enter', async () => {
        const provider = fakeProvider();
        render(<Address provider={provider} />);
        type('Qwerty');
        await later(350);
        await answer(provider.answers[0], []);
        expect(screen.getByRole('listbox')).toHaveTextContent('No addresses match “Qwerty”. Press Enter to continue.');
        await press('Enter');
        expect(screen.getByLabelText('City')).toHaveFocus();
        expect(street()).toHaveValue('Qwerty');
    });

    it('offers an address that was typed in full, once, and keeps its apartment', async () => {
        const provider = fakeProvider();
        const onChange = vi.fn();
        render(<Address locale="en" onChange={onChange} provider={provider} />);
        type('340 S. Lemon Ave Apt 4, Walnut, CA 91789');
        expect(options()).toEqual(['340 S. Lemon Ave, Apt 4Walnut, CA, 91789, United States']);
        await later(350);
        await answer(provider.answers[0], [LEMON[1]]);
        expect(options()).toHaveLength(2);

        type('340 S. Lemon Ave, Walnut, CA 91789');
        await later(350);
        await answer(provider.answers[1], LEMON);
        expect(options()).toEqual(['340 S. Lemon AveWalnut, CA, 91789, United States']);

        type('9 Elm St #4, Walnut, CA 91789');
        await later(350);
        await answer(provider.answers[2], [{ ...LEMON[0], address: { ...WALNUT, country: 'US' } }]);
        await press('ArrowDown');
        await press('Enter');
        expect(provider.resolve).not.toHaveBeenCalled();
        expect(onChange).toHaveBeenLastCalledWith(
            expect.objectContaining({ line1: '340 S Lemon Avenue', line2: '#4', region: 'CA' }),
            { complete: true, source: 'suggestion' },
        );
    });

    it('puts an address that was copied from several lines into one', () => {
        render(<Address locale="en" provider={fakeProvider()} />);
        type('to be replaced');
        street().setSelectionRange(0, 14);
        fireEvent.paste(street(), {
            clipboardData: { getData: () => '340 S Lemon Avenue\r\n Apt 4\nWalnut, CA 91789\n' },
        });
        expect(street()).toHaveValue('340 S Lemon Avenue, Apt 4, Walnut, CA 91789');
        expect(options()).toEqual(['340 S Lemon Avenue, Apt 4Walnut, CA, 91789, United States']);
        street().setSelectionRange(3, 3);
        fireEvent.paste(street(), { clipboardData: { getData: () => 'one\ntwo' } });
        expect(street()).toHaveValue('340one, two S Lemon Avenue, Apt 4, Walnut, CA 91789');
        expect(street().selectionStart).toBe('340one, two'.length);
    });

    it('does not search in a country that is not on the list', async () => {
        const provider = fakeProvider();
        render(<Address countries={['US']} provider={provider} value={{ country: 'FR', line1: '1 Rue' }} />);
        type('1 Rue de');
        await later(1000);
        expect(provider.search).not.toHaveBeenCalled();
        await press('Enter');
        expect(screen.getByLabelText('Country', { selector: 'input' })).toHaveFocus();
    });

    it('leaves the Enter key alone that ends a word of an input method', async () => {
        const provider = fakeProvider();
        render(<Address provider={provider} />);
        type('Lemon');
        await later(350);
        await answer(provider.answers[0], LEMON);
        await press('Enter', { keyCode: 229 });
        expect(provider.resolve).not.toHaveBeenCalled();
    });

    it('names the source below its suggestions only', async () => {
        const provider = { ...fakeProvider(), attribution: 'Powered by Maps' };
        render(<Address provider={provider} />);
        type('9 Elm St, Walnut, CA 91789');
        expect(options()).toHaveLength(1);
        expect(screen.queryByText('Powered by Maps')).toBeNull();
        await later(350);
        await answer(provider.answers[0], LEMON);
        expect(screen.getByText('Powered by Maps')).toHaveClass('attribution');
    });

    it('asks for nothing more once it is gone, and says so', async () => {
        const provider = fakeProvider();
        const onLookupStateChange = vi.fn();
        const { unmount } = render(
            <Address
                onLookupStateChange={onLookupStateChange}
                provider={provider}
                value={{ country: 'US', line1: 'Lemon' }}
            />,
        );
        act(() => street().focus());
        await press('Enter');
        expect(onLookupStateChange).toHaveBeenLastCalledWith('resolving');
        unmount();
        expect(provider.search.mock.calls[0][1].signal.aborted).toBe(true);
        expect(onLookupStateChange).toHaveBeenLastCalledWith('idle');
    });

    it('calls back for another state only, and not for another callback', () => {
        const onLookupStateChange = vi.fn();
        const address = () => <AddressInput onLookupStateChange={(state) => onLookupStateChange(state)} />;
        const { rerender, unmount } = render(address());
        rerender(address());
        unmount();
        expect(onLookupStateChange).toHaveBeenCalledExactlyOnceWith('idle');
    });
});

describe('getAddressErrors', () => {
    it('names every required field that is empty, in the words of the country', () => {
        expect(getAddressErrors({ country: 'US', line1: ' ' })).toEqual({
            line1: 'Enter street address.',
            city: 'Enter city.',
            region: 'Select a state.',
            postalCode: 'Enter zip code.',
        });
        expect(getAddressErrors({ country: 'hk', line1: '1 Queen’s Road' })).toEqual({ region: 'Enter region.' });
        expect(getAddressErrors({ country: 'US', ...WALNUT })).toEqual({});
    });

    it('needs a country that exists', () => {
        expect(getAddressErrors({})).toMatchObject({ country: 'Select a country.', city: 'Enter city.' });
        expect(getAddressErrors({ country: 'ZZ' })).toHaveProperty('country');
    });

    it('takes the rules and the fields of an AddressInput into account', () => {
        expect(getAddressErrors({ country: 'US' }, { required: ['line2', 'city'] }, ['line1', 'line2'])).toEqual({
            line2: 'Enter address line 2.',
        });
    });
});
