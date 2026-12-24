import { StrictMode, createRef, useState } from 'react';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DialogContext } from '../../utils/dialog-context';
import { ContextCardProvider } from '../ContextCard';
import { toasts } from '../Toast';
import {
    FilterParamsBar,
    decodeDateRangeValue,
    encodeDateRangeValue,
    useFilterParam,
    useSearchParamState,
    type BooleanFilterParam,
    type DateRangePreset,
    type DateRangeValue,
    type FilterParam,
    type FilterParamsBarProps,
} from '.';

const text = (value: string | string[] | undefined) => (typeof value === 'string' ? value : undefined);

const environment: FilterParam<string> = {
    key: 'Environment',
    type: 'select',
    options: ['Production', 'Preview', 'Development'],
    label: (value) => value ?? 'All Environments',
    encode: (value) => ({ environment: value }),
    decode: (params) => text(params.environment),
};
const branch: FilterParam<string> = {
    key: 'Branch',
    type: 'select',
    options: ['main', 'canary'],
    label: (value) => value ?? 'All Branches',
    encode: (value) => ({ branch: value }),
    decode: (params) => text(params.branch),
};
const status: FilterParam<string[]> = {
    key: 'Status',
    type: 'multi-select',
    options: ['Ready', 'Building', 'Error', 'Queued'],
    label: (value) => (value ? `${value.length} Statuses` : 'All Statuses'),
    optionLabel: (option) => option,
    optionDescription: (option) => (option === 'Ready' ? 'Can be visited.' : undefined),
    encode: (value) => ({ status: value?.join(',') }),
    decode: (params) => (typeof params.status === 'string' ? params.status.split(',').filter(Boolean) : undefined),
};
const pinned: BooleanFilterParam = {
    key: 'Pinned',
    type: 'boolean',
    description: 'Only pinned ones.',
    label: () => 'Pinned',
    encode: (value) => ({ pinned: value ? 'true' : undefined }),
    decode: (params) => (params.pinned === 'true' ? true : undefined),
};
const presets: DateRangePreset[] = [
    { label: 'Last 7 Days', range: () => ({ from: new Date(2026, 11, 18), to: new Date(2026, 11, 25) }) },
];
const created: FilterParam<DateRangeValue> = {
    key: 'Created',
    type: 'date-range',
    presets,
    label: (value) => {
        if (!value) return 'Any Time';
        return value.kind === 'preset' ? value.preset.label : `${value.from.toDateString()} to ${value.to.toDateString()}`;
    },
    encode: (value) => ({ created: encodeDateRangeValue(value) }),
    decode: (params) => decodeDateRangeValue(params.created, presets),
};

const go = (address: string) => window.history.replaceState(null, '', address);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const field = () => screen.getByPlaceholderText(/^(Filter|Jan 1)/);
const press = (key: string, target: Element = field()) => fireEvent.keyDown(target, { key });
const type = (value: string) => fireEvent.change(field(), { target: { value } });
/** The menu, line by line. */
const lines = () =>
    [...screen.getByRole('dialog').querySelectorAll('button[data-index]')].map(
        (line) => line.getAttribute('aria-label') ?? line.textContent,
    );
const pick = (name: string) => {
    const line = [...screen.getByRole('dialog').querySelectorAll('button[data-index]')].find(
        ({ textContent }) => textContent?.startsWith(name),
    );
    if (!line) throw new Error(`No line "${name}" in ${lines().join(' | ')}`);
    fireEvent.click(line);
};
/** The line that Enter takes. */
const current = () => document.getElementById(field().getAttribute('aria-activedescendant') ?? '');
const pills = () => [...document.querySelectorAll('[data-animation-key]')].map(({ textContent }) => textContent);
const wait = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));

const Bar = (props: Partial<FilterParamsBarProps>) => <FilterParamsBar params={[environment, branch]} {...props} />;

beforeEach(() => go('/list'));
afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe('the value in the URL', () => {
    it('writes a preset by its name and a custom range as two times', () => {
        const range = { kind: 'custom' as const, from: new Date(-5), to: new Date(1000) };
        expect(encodeDateRangeValue(undefined)).toBeUndefined();
        expect(encodeDateRangeValue({ kind: 'preset', preset: presets[0] })).toBe('last-7-days');
        expect(encodeDateRangeValue(range)).toBe('-5-1000');
        expect(decodeDateRangeValue('last-7-days', presets)).toEqual({ kind: 'preset', preset: presets[0] });
        expect(decodeDateRangeValue('-5-1000', presets)).toEqual(range);
    });

    it('reads nothing out of a text that is no range', () => {
        for (const value of [undefined, '', 'last-9-days', ['1-2', '3-4'], '1-99999999999999999999', '99999999999999999999-1']) {
            expect(decodeDateRangeValue(value, presets)).toBeUndefined();
        }
        // The last days that a date can hold. The calendar would take the page down with one of them.
        expect(decodeDateRangeValue('1-8640000000000000', presets)).toBeUndefined();
        expect(decodeDateRangeValue('-8639996544000000-1', presets)).toBeUndefined();
    });

    it('keeps the rest of the address and adds no page to the history', () => {
        window.history.replaceState({ key: 'router' }, '', '/list?page=2&environment=Preview&tag=a&tag=b#top');
        const entries = window.history.length;
        render(<Bar />);
        fireEvent.click(button(/^Environment/));
        pick('Production');
        expect(window.location.href).toMatch(/\/list\?page=2&environment=Production&tag=a&tag=b#top$/);
        expect(window.history.length).toBe(entries);
        expect(window.history.state).toEqual({ key: 'router' });
    });

    // Next.js takes no notice of a change that carries the state it has put there itself.
    it('leaves the state of Next.js to Next.js', () => {
        window.history.replaceState({ __NA: true }, '', '/list');
        render(<Bar />);
        const replace = vi.spyOn(window.history, 'replaceState');
        fireEvent.click(button('Add Filter'));
        pick('Branch');
        pick('main');
        expect(replace.mock.calls).toEqual([[null, '', '/list?branch=main']]);
    });

    // On the way back it shows the page of the address in the state, and without one the page stays as it is.
    it('gives the Pages Router of Next.js the new address in its state', () => {
        window.history.replaceState({ __N: true, key: 'a', url: '/list', as: '/list' }, '', '/list');
        render(<Bar />);
        fireEvent.click(button('Add Filter'));
        pick('Branch');
        pick('main');
        const address = '/list?branch=main';
        expect(window.history.state).toEqual({ __N: true, key: 'a', url: address, as: address });
    });

    // Without `window.navigation` nothing tells the bar.
    it('leaves alone what a router has changed unheard', async () => {
        go('/list?branch=main&pinned=true');
        render(<Bar params={[branch, pinned, { ...environment, suggestion: () => 'Preview' }]} />);
        const suggestion = await screen.findByRole('button', { name: /^Environment/ });
        const push = (query: string) => window.history.pushState(null, '', `/list${query}`);
        push('?branch=main&pinned=true&page=2');
        fireEvent.click(button('Remove Branch filter'));
        expect(window.location.search).toBe('?pinned=true&page=2');
        push('?pinned=true&page=3');
        fireEvent.click(button('Pinned'));
        expect(window.location.search).toBe('?page=3');
        push('?page=4');
        fireEvent.click(suggestion);
        expect(window.location.search).toBe('?page=4&environment=Preview');
        push('?page=5');
        fireEvent.click(button('Add Filter'));
        pick('Branch');
        push('?page=6');
        pick('main');
        expect(window.location.search).toBe('?page=6&branch=main');
    });

    // Safari throws from the 101st change in 10 seconds on.
    it('makes up for a change that the browser refuses, but not on another page', () => {
        vi.useFakeTimers();
        const { result } = renderHook(() => useFilterParam(branch));
        const replace = vi.spyOn(window.history, 'replaceState');
        const refuse = () => {
            throw new Error('too many');
        };
        replace.mockImplementationOnce(refuse);
        act(() => result.current[1]('main'));
        expect(result.current[0]).toBeUndefined();
        act(() => vi.advanceTimersByTime(1000));
        expect(result.current[0]).toBe('main');

        replace.mockImplementationOnce(refuse);
        act(() => result.current[1]('canary'));
        window.history.pushState(null, '', '/detail');
        act(() => vi.advanceTimersByTime(1000));
        expect(window.location.href).toMatch(/\/detail$/);
    });

    it('keeps every bar and hook on the page in step, also with the back button', () => {
        function Hooks() {
            const [value, setValue] = useFilterParam(branch);
            const [search, setSearch] = useSearchParamState();
            return (
                <>
                    <output>{`${value} ${search}`}</output>
                    <button onClick={() => setValue('canary')}>Set</button>
                    <button onClick={() => setSearch(new URLSearchParams('environment=Preview'))}>Replace</button>
                </>
            );
        }
        render(
            <>
                <Hooks />
                <Bar />
                <Bar />
            </>,
        );
        const output = screen.getByRole('status');
        fireEvent.click(button('Set'));
        expect(output).toHaveTextContent('canary branch=canary');
        expect(pills()).toEqual(['Add Filter', 'Branchcanary', 'Add Filter', 'Branchcanary']);
        fireEvent.click(button('Replace'));
        expect(pills()).toEqual(['Add Filter', 'EnvironmentPreview', 'Add Filter', 'EnvironmentPreview']);

        go('/list?branch=main');
        fireEvent.popState(window);
        expect(output).toHaveTextContent('main branch=main');
        expect(pills()).toEqual(['Add Filter', 'Branchmain', 'Add Filter', 'Branchmain']);
    });

    // Next.js and the like push their links into the history, and the browser tells nobody but `navigation`.
    it('follows the links of a router', async () => {
        Object.assign(window, { navigation: new EventTarget() });
        render(<Bar />);
        const { navigation }: { navigation?: EventTarget } = { ...window };
        window.history.pushState(null, '', '/list?branch=main');
        navigation?.dispatchEvent(new Event('currententrychange'));
        expect(pills()).toEqual(['Add Filter']);
        await waitFor(() => expect(pills()).toEqual(['Add Filter', 'Branchmain']));
        Reflect.deleteProperty(window, 'navigation');
    });

    it('sets two filters in one go, and takes one out without the other', () => {
        const withDefault = { ...environment, default: 'Production' };
        function Hooks() {
            const [first, setFirst] = useFilterParam(withDefault);
            const [, setSecond] = useFilterParam(branch);
            return (
                <button
                    onClick={() => {
                        setFirst('Preview');
                        setSecond('main');
                    }}
                    onDoubleClick={() => setFirst(undefined)}
                >
                    {first}
                </button>
            );
        }
        render(<Hooks />);
        expect(button('Production')).toBeInTheDocument();
        fireEvent.click(button('Production'));
        expect(window.location.search).toBe('?environment=Preview&branch=main');
        fireEvent.doubleClick(button('Preview'));
        expect(window.location.search).toBe('?branch=main');
        expect(button('Production')).toBeInTheDocument();
    });

    it('starts out empty on the server and writes nothing by being drawn', () => {
        go('/list?branch=main');
        const replace = vi.spyOn(window.history, 'replaceState');
        const params = [{ ...environment, persistent: true, default: 'Production' }, branch];
        const html = renderToString(<Bar params={params} />);
        expect(html).toContain('Production');
        expect(html).not.toContain('Remove Branch filter');
        render(<StrictMode><Bar params={params} /></StrictMode>);
        expect(button('Remove Branch filter')).toBeInTheDocument();
        expect(replace).not.toHaveBeenCalled();
    });
});

describe('Add Filter', () => {
    it('goes from the filters to the values of one, sets it, and gives the focus back', async () => {
        render(<Bar />);
        fireEvent.click(button('Add Filter'));
        expect(field()).toHaveFocus();
        expect(lines()).toEqual(['Environment', 'Branch']);
        pick('Branch');
        expect(field()).toHaveAttribute('placeholder', 'Filter to…');
        expect(lines()).toEqual(['All Branches', 'main', 'canary']);
        pick('canary');
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(window.location.search).toBe('?branch=canary');
        expect(pills()).toEqual(['Add Filter', 'Branchcanary']);
        await waitFor(() => expect(button('Add Filter')).toHaveFocus());
    });

    it('works with the keyboard alone', () => {
        render(<Bar />);
        fireEvent.click(button('Add Filter'));
        expect(current()).toHaveTextContent('Environment');
        press('ArrowUp');
        press('ArrowDown');
        press('ArrowDown');
        expect(current()).toHaveTextContent('Branch');
        press('Enter');
        expect(lines()).toEqual(['All Branches', 'main', 'canary']);
        press('Backspace');
        expect(lines()).toEqual(['Environment', 'Branch']);
        press('ArrowDown');
        press('Enter');
        press('ArrowDown');
        press('Enter');
        expect(window.location.search).toBe('?branch=main');
    });

    it('leaves the Enter alone that ends a Chinese or Japanese word, or that is meant for the Close button', () => {
        render(<Bar />);
        fireEvent.click(button('Add Filter'));
        fireEvent.keyDown(field(), { key: 'Enter', isComposing: true });
        expect(lines()).toEqual(['Environment', 'Branch']);
        const close = button('Close');
        close.focus();
        expect(close).toHaveFocus();
        expect(fireEvent.keyDown(close, { key: 'Enter' })).toBe(true);
        expect(lines()).toEqual(['Environment', 'Branch']);
    });

    it('takes the line under the pointer, but not when the list has slid under a pointer that rests', () => {
        render(<Bar />);
        fireEvent.click(button('Add Filter'));
        const line = (name: string | RegExp) => within(screen.getByRole('dialog')).getByRole('button', { name });
        fireEvent.pointerOver(line('Branch'));
        expect(current()).toHaveTextContent('Environment');
        fireEvent.pointerMove(line('Branch'));
        expect(current()).toHaveTextContent('Branch');
        fireEvent.pointerMove(line('Branch'));
        fireEvent.pointerOver(line('Environment'));
        expect(current()).toHaveTextContent('Environment');

        fireEvent.pointerMove(line('Environment'));
        type('m');
        fireEvent.pointerOver(line(/^Branch\s*main$/));
        expect(current()).toHaveTextContent('Environment');
    });

    it('finds values in all filters, and says when there are none', () => {
        render(<Bar params={[environment, branch, pinned, created]} />);
        fireEvent.click(button('Add Filter'));
        type('PR');
        expect(lines()).toEqual(['Environment Production', 'Environment Preview']);
        type('last 7');
        expect(lines()).toEqual(['Created Last 7 Days']);
        type('xyz');
        expect(lines()).toEqual([]);
        expect(screen.getByRole('status')).toHaveTextContent('No matches found.');
        type('pin');
        press('Enter');
        expect(window.location.search).toBe('?pinned=true');
    });

    it('turns a value off again, unless the filter always has one', () => {
        go('/list?environment=Preview&branch=main');
        render(<Bar params={[{ ...environment, persistent: true, default: 'Production' }, branch]} />);
        expect(pills()).toEqual(['Add Filter', 'EnvironmentPreview', 'Branchmain']);
        expect(screen.queryByRole('button', { name: 'Remove Environment filter' })).toBeNull();

        fireEvent.click(button(/^Environment/));
        expect(lines()).toEqual(['Production', 'Preview', 'Development']);
        pick('Preview');
        expect(window.location.search).toBe('?environment=Preview&branch=main');

        fireEvent.click(button('Add Filter'));
        pick('Branch');
        pick('main');
        expect(window.location.search).toBe('?environment=Preview');
    });

    // On Geist the dialog and the field have no name, and nothing but a mark tells which value holds.
    it('tells screen readers what is open and what is chosen', () => {
        go('/list?branch=main');
        render(<Bar />);
        fireEvent.click(button('Add Filter'));
        expect(screen.getByRole('dialog')).toHaveAccessibleName('Add Filter');
        expect(field()).toHaveAccessibleName('Filter by…');
        press('Escape');
        fireEvent.click(button(/^Branch/));
        expect(screen.getByRole('dialog')).toHaveAccessibleName('Branch');
        expect(field()).toHaveAccessibleName('Filter to…');
        expect(screen.getAllByRole('button', { pressed: true })).toEqual([button('main')]);
    });

    it('is left out when there is nothing to add', () => {
        const { rerender } = render(<Bar params={[{ ...branch, persistent: true }]} />);
        expect(pills()).toEqual(['BranchAll Branches']);
        rerender(<Bar params={[{ ...branch, persistent: true }, environment]} />);
        expect(pills()).toEqual(['Add Filter', 'BranchAll Branches']);
    });

    it('puts what the page gives before and after a line', () => {
        render(
            <Bar
                renderOptionPrefix={({ param, value }) => (param?.key === 'Branch' ? `${value}>` : null)}
                renderOptionSuffix={({ label }) => (label === 'main' ? '<' : undefined)}
            />,
        );
        fireEvent.click(button('Add Filter'));
        pick('Branch');
        expect(lines()).toEqual(['undefined>All Branches', 'main>main<', 'canary>canary']);
    });

    describe('shortcut', () => {
        const isOpen = () => screen.queryByRole('dialog') !== null;

        it('opens with / and with Ctrl+F, once', () => {
            render(<><input aria-label="Other" /><Bar /><Bar /></>);
            fireEvent.keyDown(document.body, { key: '/' });
            expect(screen.getAllByRole('dialog')).toHaveLength(1);
            press('Escape');
            expect(isOpen()).toBe(false);

            expect(fireEvent.keyDown(document.body, { key: 'f', ctrlKey: true })).toBe(false);
            expect(isOpen()).toBe(true);
        });

        it('leaves the browser its own search when the menu is open, and a text field its slash', () => {
            render(<><input aria-label="Other" /><Bar /></>);
            const other = screen.getByRole('textbox', { name: 'Other' });
            other.focus();
            expect(fireEvent.keyDown(other, { key: '/' })).toBe(true);
            expect(isOpen()).toBe(false);
            fireEvent.keyDown(other, { key: 'f', metaKey: true });
            expect(isOpen()).toBe(true);
            expect(fireEvent.keyDown(field(), { key: 'f', metaKey: true })).toBe(true);
        });

        // On Geist that is out of reach on a page with two bars.
        it('leaves the browser its own search when the menu of another bar is open', () => {
            render(<><Bar /><Bar /></>);
            expect(fireEvent.keyDown(document.body, { key: 'f', ctrlKey: true })).toBe(false);
            expect(fireEvent.keyDown(field(), { key: 'f', ctrlKey: true })).toBe(true);
            expect(screen.getAllByRole('dialog')).toHaveLength(1);
        });

        it('opens the same bar each time, and brings it into view', () => {
            const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
            render(<><Bar /><Bar /></>);
            const [first] = screen.getAllByRole('button', { name: 'Add Filter' });
            for (let time = 0; time < 2; time++) {
                fireEvent.keyDown(document.body, { key: '/' });
                expect(first).toHaveAttribute('aria-expanded', 'true');
                press('Escape');
            }
            expect(scroll.mock.contexts).toEqual([first, first]);
        });

        it('leaves a visitor alone who is in a dialog over the bar', () => {
            const { rerender } = render(<div aria-hidden="true"><Bar /></div>);
            fireEvent.keyDown(document.body, { key: '/' });
            rerender(<><Bar /><div aria-modal="true" role="dialog" /></>);
            expect(fireEvent.keyDown(document.body, { key: 'f', ctrlKey: true })).toBe(true);
            expect(document.querySelector('[data-index]')).toBeNull();
            rerender(<div aria-modal="true" role="dialog"><Bar /></div>);
            fireEvent.keyDown(document.body, { key: '/' });
            expect(document.querySelector('[data-index]')).not.toBeNull();
        });

        it('does nothing for a bar that is not on show', () => {
            const checkVisibility = vi.fn().mockReturnValue(false);
            Object.assign(Element.prototype, { checkVisibility });
            render(<Bar />);
            expect(fireEvent.keyDown(document.body, { key: '/' })).toBe(true);
            expect(isOpen()).toBe(false);
            Reflect.deleteProperty(Element.prototype, 'checkVisibility');
        });

        it('can be turned off', () => {
            render(<Bar openOnPageSearchShortcut={false} />);
            fireEvent.keyDown(document.body, { key: '/' });
            fireEvent.keyDown(document.body, { key: 'f', ctrlKey: true });
            expect(isOpen()).toBe(false);
        });
    });
});

describe('pills', () => {
    it('stand in the order of the URL and go with a click or Backspace', () => {
        go('/list?branch=main&page=2&environment=Preview');
        render(<Bar />);
        expect(pills()).toEqual(['Add Filter', 'Branchmain', 'EnvironmentPreview']);
        fireEvent.click(button('Remove Branch filter'));
        expect(window.location.search).toBe('?page=2&environment=Preview');
        press('Backspace', button(/^Environment/));
        expect(window.location.search).toBe('?page=2');
        expect(pills()).toEqual(['Add Filter']);
    });

    it('stay while their menu is open, also without a value', async () => {
        go('/list?status=Ready&branch=main');
        render(<Bar params={[branch, status]} />);
        fireEvent.click(button(/^Status/));
        pick('Any Status');
        expect(window.location.search).toBe('?branch=main');
        expect(pills()).toEqual(['Add Filter', 'StatusAll Statuses', 'Branchmain']);
        press('Escape');
        expect(pills()).toEqual(['Add Filter', 'Branchmain']);
    });

    it('turn an on/off filter off with a click', () => {
        go('/list?pinned=true');
        render(<Bar params={[pinned]} />);
        expect(pills()).toEqual(['Add Filter', 'Pinned']);
        expect(button('Pinned')).toHaveAttribute('title', 'Remove Pinned filter');
        fireEvent.click(button('Pinned'));
        expect(window.location.search).toBe('');
    });

    // On Geist the focus is lost with the pill, and the next Tab starts somewhere else.
    it('hand the focus on when they go, but only to the keyboard', () => {
        go('/list?branch=main&environment=Preview');
        render(<Bar />);
        const pill = button(/^Branch/);
        pill.focus();
        press('Backspace', pill);
        expect(button('Add Filter')).toHaveFocus();

        const remove = button('Remove Environment filter');
        fireEvent.pointerDown(remove);
        remove.focus();
        fireEvent.click(remove);
        expect(document.body).toHaveFocus();
    });

    it('explain an on/off filter in the menu, without choosing it', async () => {
        render(<Bar params={[pinned, branch]} />);
        fireEvent.click(button('Add Filter'));
        const line = button('Pinned');
        expect(line).toHaveAccessibleDescription('Only pinned ones.');
        const dot = line.querySelector('[data-filter-description]') ?? line;
        fireEvent.click(dot);
        fireEvent.pointerEnter(dot.parentElement ?? line);
        // A finger that opens the tooltip lands on what covers the page then, which React counts as part of the line.
        fireEvent.click(await screen.findByRole('tooltip'));
        expect(window.location.search).toBe('');
        fireEvent.click(line);
        expect(window.location.search).toBe('?pinned=true');
    });
});

describe('a multi-select', () => {
    const open = (query = '') => {
        go(`/list${query}`);
        render(<Bar params={[status]} />);
        fireEvent.click(button(query ? /^Status/ : 'Add Filter'));
        if (!query) pick('Status');
    };
    const box = (name: RegExp) => screen.getByRole('checkbox', { name });

    it('starts with all of them, and the first click leaves one', () => {
        open();
        expect(lines()).toEqual(['Any Status', 'Ready. Only', 'Building. Only', 'Error. Only', 'Queued. Only']);
        expect(screen.getAllByRole('checkbox').every((input) => (input as HTMLInputElement).checked)).toBe(true);
        pick('Error');
        expect(window.location.search).toBe('?status=Error');
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(field()).toHaveFocus();
    });

    it('checks and unchecks with the checkbox', () => {
        open('?status=Error');
        expect(box(/^Any/)).toBePartiallyChecked();
        fireEvent.click(box(/^Ready/));
        expect(window.location.search).toBe('?status=Error%2CReady');
        fireEvent.click(box(/^Error/));
        expect(window.location.search).toBe('?status=Ready');
        fireEvent.click(box(/^Ready/));
        expect(window.location.search).toBe('?status=');
        expect(pills()).toEqual(['Add Filter', 'StatusNone']);
    });

    // On Geist the line under the pointer takes over while someone types, and Enter picks the wrong one.
    it('tells the current checkbox to screen readers, and keeps it while someone types', () => {
        open('?status=Error');
        press('ArrowDown');
        expect(current()).toBe(box(/^Ready/));
        // Without the "Only" of its text, which is not what Enter does.
        expect(current()).toHaveAccessibleName('Ready');
        expect(current()).toHaveAccessibleDescription('Can be visited.');
        fireEvent.pointerOver(box(/^Queued/));
        expect(current()).toBe(box(/^Ready/));
        fireEvent.pointerMove(box(/^Queued/));
        expect(current()).toBe(box(/^Queued/));
        fireEvent.pointerOver(box(/^Building/));
        expect(current()).toBe(box(/^Building/));
    });

    it('says what a click on the text does', () => {
        open('?status=Error');
        expect(lines()).toEqual(['Any Status', 'Ready. Only', 'Building. Only', 'Error. Check All', 'Queued. Only']);
        fireEvent.mouseEnter(box(/^Error/).closest('div') as HTMLElement);
        expect(lines()).toContain('Error. Uncheck');
        fireEvent.mouseLeave(box(/^Error/).closest('div') as HTMLElement);
        pick('Error');
        expect(window.location.search).toBe('?status=Ready%2CBuilding%2CError%2CQueued');
        pick('Any Status');
        expect(window.location.search).toBe('?status=');
        expect(lines()).toContain('Ready. Check');
        pick('Any Status');
        expect(window.location.search).toBe('');
        expect(lines()).toContain('Ready. Only');
    });

    it('shows up to three values one by one, more as its label', () => {
        go('/list?status=Ready,Error,Queued');
        const { unmount } = render(<Bar params={[status]} />);
        expect(pills()).toEqual(['Add Filter', 'StatusReadyErrorQueued']);
        unmount();
        go('/list?status=Ready,Error,Queued,Building');
        render(<Bar params={[status]} />);
        expect(pills()).toEqual(['Add Filter', 'Status4 Statuses']);
    });
});

describe('options from a server', () => {
    const remote = (load: (query: string) => Promise<string[]>): FilterParam<string> => ({
        ...branch,
        persistent: true,
        default: 'main',
        options: ({ query }) => load(query),
    });

    it('are asked for once, and take part in the search when they are there', async () => {
        const load = vi.fn(async (query: string) => (query ? ['canary-2'] : ['main', 'canary']));
        const params = [remote(load), environment];
        const { unmount } = render(<Bar params={params} />);
        fireEvent.click(button('Add Filter'));
        type('can');
        expect(lines()).toEqual([]);
        await waitFor(() => expect(lines()).toEqual(['Branch canary']));
        pick('Branch canary');

        fireEvent.click(button(/^Branch/));
        expect(lines()).toEqual(['main', 'canary']);
        expect(load.mock.calls).toEqual([['']]);
        type('can');
        await waitFor(() => expect(lines()).toEqual(['canary', 'canary-2']));
        expect(load.mock.calls).toEqual([[''], ['can']]);
        unmount();
    });

    it('get the parameters of the route, and are kept apart by them', async () => {
        const load = vi.fn(({ params }: { params: Readonly<Record<string, string | string[] | undefined>> }) =>
            Promise.resolve([`main of ${params.team}`]),
        );
        const params = [{ ...branch, persistent: true, default: 'main', options: load }, environment];
        const { rerender } = render(<Bar params={params} routeParams={{ team: 'a' }} />);
        fireEvent.click(button(/^Branch/));
        await waitFor(() => expect(lines()).toEqual(['main of a']));
        press('Escape');
        rerender(<Bar params={params} routeParams={{ team: 'b' }} />);
        fireEvent.click(button(/^Branch/));
        await waitFor(() => expect(lines()).toEqual(['main of b']));
        expect(load).toHaveBeenCalledTimes(2);
    });

    it('show that they load, and are asked for again when that has failed', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const load = vi.fn<(query: string) => Promise<string[]>>().mockRejectedValueOnce(new Error('offline'));
        load.mockResolvedValue(['main']);
        render(<Bar params={[remote(load)]} />);
        fireEvent.click(button(/^Branch/));
        expect(screen.getByLabelText('Loading')).toBeInTheDocument();
        await waitFor(() => expect(error).toHaveBeenCalled());
        press('Escape');
        fireEvent.click(button(/^Branch/));
        await waitFor(() => expect(lines()).toEqual(['main']));
        expect(screen.queryByLabelText('Loading')).toBeNull();
    });

    it('do not move the current line away', async () => {
        let answer: (options: string[]) => void = () => {};
        const load = (query: string) =>
            query
                ? new Promise<string[]>((resolve) => {
                      answer = resolve;
                  })
                : Promise.resolve(['main', 'maintenance']);
        render(<Bar params={[remote(load)]} />);
        fireEvent.click(button(/^Branch/));
        await waitFor(() => expect(lines()).toEqual(['main', 'maintenance']));
        type('mai');
        press('ArrowDown');
        await act(async () => answer(['mail']));
        expect(lines()).toEqual(['main', 'maintenance', 'mail']);
        press('Enter');
        expect(window.location.search).toBe('?branch=maintenance');
    });
});

describe('suggestions', () => {
    const suggested = [
        { ...environment, suggestion: () => 'Preview' },
        { ...branch, suggestion: async () => 'main' },
        { ...status, suggestion: () => Promise.reject(new Error('offline')) },
    ];
    const bar = () => document.querySelector('[data-animation-key]')?.closest('[data-oxobz-scroller]') as HTMLElement;

    it('wait as dashed pills, and are filters once they are taken', async () => {
        render(<Bar params={suggested} />);
        expect(await screen.findByRole('button', { name: /^Environment/, pressed: false })).toBeInTheDocument();
        expect(pills()).toEqual(['Add Filter', 'EnvironmentPreview', 'Branchmain']);
        expect(document.querySelectorAll('[data-is-suggestion]')).toHaveLength(2);
        expect(window.location.search).toBe('');
        fireEvent.click(button(/^Environment/));
        expect(window.location.search).toBe('?environment=Preview');
        expect(document.querySelectorAll('[data-is-suggestion]')).toHaveLength(1);
        expect(button('Remove Environment filter')).toBeInTheDocument();
        expect(button(/^Environment/)).not.toHaveAttribute('aria-pressed');
    });

    it('can be a value like 0', async () => {
        const level: FilterParam<number> = {
            key: 'Level',
            type: 'select',
            options: [0, 1],
            label: (value) => (value === undefined ? 'Any Level' : `Level ${value}`),
            encode: (value) => ({ level: value?.toString() }),
            decode: (params) => (text(params.level) ? Number(params.level) : undefined),
            suggestion: () => 0,
        };
        render(<Bar params={[level]} />);
        fireEvent.click(await screen.findByRole('button', { name: /Level 0/ }));
        expect(window.location.search).toBe('?level=0');
        expect(button('Remove Level filter')).toBeInTheDocument();
    });

    it('stay where they are until the pointer has left, and then go behind the other filters', async () => {
        go('/list?status=Ready');
        render(<Bar params={suggested} />);
        await screen.findByRole('button', { name: /^Branch/ });
        fireEvent.pointerOver(bar());
        fireEvent.click(button(/^Branch/));
        expect(pills()).toEqual(['Add Filter', 'StatusReady', 'EnvironmentPreview', 'Branchmain']);
        expect(screen.queryByRole('button', { name: 'Remove Branch filter' })).toBeNull();
        fireEvent.pointerOut(bar());
        await waitFor(() => expect(button('Remove Branch filter')).toBeInTheDocument());
        expect(pills()).toEqual(['Add Filter', 'StatusReady', 'Branchmain', 'EnvironmentPreview']);
        expect(window.location.search).toBe('?status=Ready&branch=main');
    });

    it('move when the pointer rests, in the order in which they stand', async () => {
        render(<Bar params={suggested} />);
        await screen.findByRole('button', { name: /^Branch/ });
        fireEvent.pointerMove(bar());
        fireEvent.click(button(/^Branch/));
        fireEvent.click(button(/^Environment/));
        expect(window.location.search).toBe('?branch=main&environment=Preview');
        expect(pills()).toEqual(['Add Filter', 'EnvironmentPreview', 'Branchmain']);
        await wait(350);
        expect(window.location.search).toBe('?environment=Preview&branch=main');
        expect(button('Remove Environment filter')).toBeInTheDocument();
    });

    it('come back at the end when the filter is removed, and keep the focus of the keyboard', async () => {
        render(<Bar params={suggested} />);
        const pill = await screen.findByRole('button', { name: /^Environment/ });
        pill.focus();
        press('Enter', pill);
        fireEvent.click(pill);
        expect(button(/^Environment/)).toHaveFocus();
        press('Backspace', button(/^Environment/));
        expect(pills()).toEqual(['Add Filter', 'Branchmain', 'EnvironmentPreview']);
        expect(button(/^Environment/)).toHaveFocus();
    });

    it('slide to their new place, except for visitors who want less motion', async () => {
        const animate = vi.fn();
        const matchMedia = vi.fn().mockReturnValue({ matches: false });
        Object.assign(Element.prototype, { animate });
        vi.stubGlobal('matchMedia', matchMedia);
        const { unmount } = render(<Bar params={suggested} />);
        await screen.findByRole('button', { name: /^Branch/ });
        expect(animate).toHaveBeenCalledTimes(2);
        fireEvent.click(button(/^Branch/));
        // Add Filter and the taken one move, the suggestion that is left appears anew.
        expect(animate).toHaveBeenCalledTimes(5);
        unmount();

        animate.mockClear();
        matchMedia.mockReturnValue({ matches: true });
        go('/list');
        render(<Bar params={suggested} />);
        fireEvent.click(await screen.findByRole('button', { name: /^Branch/ }));
        expect(animate).not.toHaveBeenCalled();
        Reflect.deleteProperty(Element.prototype, 'animate');
        vi.unstubAllGlobals();
    });

    it('forget an answer for an older route', async () => {
        const answers: Array<(value: string) => void> = [];
        const params = [{ ...branch, suggestion: () => new Promise<string>((resolve) => answers.push(resolve)) }];
        const { rerender } = render(<Bar params={params} routeParams={{ team: 'a' }} />);
        await wait(0);
        rerender(<Bar params={params} routeParams={{ team: 'b' }} />);
        await wait(0);
        await act(async () => answers[1]('new'));
        await act(async () => answers[0]('old'));
        expect(pills()).toEqual(['Add Filter', 'Branchnew']);
    });
});

describe('dates', () => {
    const openCalendar = (param: Partial<Extract<FilterParam<DateRangeValue>, { type: 'date-range' }>> = {}) => {
        render(<Bar params={[{ ...created, ...param } as FilterParam<DateRangeValue>]} />);
        fireEvent.click(button('Add Filter'));
        pick('Created');
        pick('Custom Date Range');
    };
    const shown = () => {
        const value = decodeDateRangeValue(new URLSearchParams(window.location.search).get('created') ?? undefined);
        return value?.kind === 'custom' ? [value.from, value.to] : value;
    };
    const day = (date: string) => within(screen.getByRole('dialog')).getAllByText(date, { selector: 'button' })[0];
    const nameOf = (date: Date) => date.toLocaleDateString(undefined, { dateStyle: 'full' });

    beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 11, 25, 15), toFake: ['Date'] }));

    it('offer the presets, and mark the one that is set', () => {
        render(<Bar params={[created]} />);
        fireEvent.click(button('Add Filter'));
        pick('Created');
        expect(lines()).toEqual(['Any Time', 'Last 7 Days', 'Custom Date Range']);
        pick('Last 7 Days');
        expect(window.location.search).toBe('?created=last-7-days');
        fireEvent.click(button(/^Created/));
        expect(button('Last 7 Days').querySelectorAll('svg')).toHaveLength(1);
        expect(button('Any Time').querySelectorAll('svg')).toHaveLength(0);
    });

    it('are read from what is typed in the menu, when that is all there is', () => {
        render(<Bar params={[created]} />);
        fireEvent.click(button('Add Filter'));
        type('Dec 3 2026 - Dec 9 2026');
        expect(lines()).toEqual(['Created Thu Dec 03 2026 to Wed Dec 09 2026']);
        type('of yesterday');
        expect(lines()).toEqual([]);
        type('yesterday');
        press('Enter');
        expect(shown()).toEqual([new Date(2026, 11, 24), new Date(2026, 11, 24, 23, 59, 59, 999)]);
    });

    it('are picked in the calendar and applied with the button', () => {
        openCalendar();
        expect(screen.getByRole('heading', { name: 'December 2026' })).toBeInTheDocument();
        fireEvent.click(button('Previous month'));
        fireEvent.click(day('19'));
        fireEvent.click(day('10'));
        expect(window.location.search).toBe('');
        fireEvent.click(button(/^Apply/));
        expect(shown()).toEqual([new Date(2026, 10, 10), new Date(2026, 10, 19, 23, 59)]);
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('are picked with the arrow keys and Enter', () => {
        openCalendar();
        const enter = () => fireEvent.keyDown(field(), { key: 'Enter' });
        press('ArrowLeft');
        enter();
        press('ArrowDown');
        expect(screen.getByRole('heading', { name: 'December 2026' })).toBeInTheDocument();
        enter();
        fireEvent.click(button(/^Apply/));
        expect(shown()).toEqual([new Date(2026, 11, 24), new Date(2026, 11, 31, 23, 59)]);
    });

    it('are taken with Enter as they are typed above the calendar', () => {
        openCalendar();
        type('Jan 5 2027 - Jan 1 2027');
        expect(screen.getByRole('heading', { name: 'January 2027' })).toBeInTheDocument();
        press('Enter');
        expect(shown()).toEqual([new Date(2027, 0, 1, 12), new Date(2027, 0, 5, 12)]);
    });

    it('go back to the presets with Backspace', () => {
        openCalendar();
        press('Backspace');
        expect(lines()).toEqual(['Any Time', 'Last 7 Days', 'Custom Date Range']);
    });

    it('keep to the limits of the filter', () => {
        openCalendar({ options: () => ({ minValue: new Date(2026, 11, 10), maxValue: new Date(2026, 11, 20), showTimeInput: false }) });
        expect(button('Previous month')).toBeDisabled();
        expect(button('Next month')).toBeDisabled();
        expect(day('9')).toBeDisabled();
        expect(day('10')).toBeEnabled();
        type('Dec 1 - Dec 12');
        press('Enter');
        expect(window.location.search).toBe('');
    });

    // On Geist a limit of now shuts out all of today.
    it.each([true, false])('go up to a limit that lies within the day, time fields: %s', (showTimeInput) => {
        const now = new Date();
        openCalendar({ options: () => ({ maxValue: now, showTimeInput }) });
        fireEvent.click(day('20'));
        fireEvent.click(day('25'));
        fireEvent.click(button(/^Apply/));
        expect(shown()).toEqual([new Date(2026, 11, 20), now]);
        fireEvent.click(button('Add Filter'));
        type('last 3 days');
        press('Enter');
        expect(shown()).toEqual([new Date(2026, 11, 22), now]);
        fireEvent.click(button('Add Filter'));
        type('Dec 20 - Dec 26');
        expect(lines()).toEqual([]);
    });

    it('start from a limit that lies within the day', () => {
        const start = new Date(2026, 11, 10, 9, 30, 20);
        openCalendar({ options: () => ({ minValue: start }) });
        fireEvent.click(day('10'));
        fireEvent.click(day('12'));
        fireEvent.click(button(/^Apply/));
        expect(shown()).toEqual([start, new Date(2026, 11, 12, 23, 59)]);
    });

    // On Geist no arrow key gets out of a month that lies beyond the limits.
    it('begin on a day that can be picked', () => {
        openCalendar({ options: () => ({ maxValue: new Date(2026, 5, 20, 12) }) });
        expect(screen.getByRole('heading', { name: 'June 2026' })).toBeInTheDocument();
        press('ArrowLeft');
        press('Enter');
        press('Enter');
        fireEvent.click(button(/^Apply/));
        expect(shown()).toEqual([new Date(2026, 5, 19), new Date(2026, 5, 19, 23, 59)]);
    });

    it('say to screen readers what the keys do', () => {
        openCalendar();
        expect(field()).toHaveAccessibleName('Date range');
        expect(day('24')).toHaveAccessibleName(nameOf(new Date(2026, 11, 24)));
        press('ArrowLeft');
        const spoken = screen.getByText(nameOf(new Date(2026, 11, 24)));
        expect(spoken).toHaveAttribute('aria-live', 'polite');
        press('Enter');
        press('ArrowDown');
        press('Enter');
        expect(spoken).toHaveTextContent(`${nameOf(new Date(2026, 11, 24))} to ${nameOf(new Date(2026, 11, 31))}`);
    });

    it('leave the caret to the arrow keys while a text is being typed', () => {
        openCalendar();
        expect(press('ArrowLeft')).toBe(false);
        type('Jan 5');
        expect(press('ArrowLeft')).toBe(true);
        expect(press('ArrowDown')).toBe(false);
    });

    it('are those of a pinned time zone', () => {
        openCalendar({ options: () => ({ pinnedTimezone: 'Pacific/Kiritimati' }) });
        type('Dec 3 2026 10:00 - Dec 4 2026 11:00');
        press('Enter');
        expect(shown()).toEqual([new Date('2026-12-02T20:00:00Z'), new Date('2026-12-03T21:00:00Z')]);
    });
});

describe('AI', () => {
    it('gets what was typed, and says how many filters it applied', async () => {
        const onQuery = vi.fn().mockResolvedValue(2);
        render(<Bar ai={{ onQuery }} />);
        fireEvent.click(button('Add Filter'));
        type(' broken builds ');
        expect(lines()).toEqual(['broken builds']);
        press('Enter');
        expect(onQuery).toHaveBeenCalledWith('broken builds');
        expect(await screen.findByText('Applied 2 filters')).toHaveAttribute('aria-live', 'polite');
    });

    it('says that nothing matched, or that it failed', async () => {
        const error = vi.spyOn(toasts, 'error').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const onQuery = vi.fn().mockResolvedValueOnce(0).mockRejectedValueOnce(new Error('offline'));
        render(<Bar ai={{ onQuery }} />);
        for (const message of ['No filters matched your request', 'Failed to generate filters. Try again.']) {
            fireEvent.click(button('Add Filter'));
            type('x');
            press('Enter');
            await waitFor(() => expect(error).toHaveBeenLastCalledWith(message));
        }
    });

    it('can be called off while it thinks', () => {
        function Example() {
            const [isThinking, setIsThinking] = useState(false);
            return (
                <Bar
                    ai={{ isThinking, onAbort: () => setIsThinking(false), onQuery: () => setIsThinking(true) }}
                />
            );
        }
        render(<Example />);
        fireEvent.click(button('Add Filter'));
        type('x');
        press('Enter');
        const thinking = button('Filtering…');
        expect(thinking).toHaveAttribute('title', 'Cancel filtering');
        expect(thinking).toHaveFocus();
        fireEvent.click(thinking);
        expect(button('Add Filter')).toHaveFocus();
    });
});

describe('a readonly filter', () => {
    const team: FilterParam<string> = {
        key: 'Team',
        type: 'readonly',
        label: (value) => value ?? 'No team',
        encode: (value) => ({ team: value }),
        decode: (params) => text(params.team),
    };

    it('shows the value of the page, not that of the URL', () => {
        go('/list?team=Other');
        const { rerender } = render(<Bar params={[branch, team]} readonlyValues={{ Team: 'Acme' }} />);
        expect(pills()).toEqual(['Add Filter', 'TeamAcme']);
        rerender(<Bar params={[branch, team]} />);
        expect(pills()).toEqual(['Add Filter']);
        rerender(<Bar params={[branch, { ...team, persistent: true }]} />);
        expect(pills()).toEqual(['Add Filter', 'TeamNo team']);
    });

    // On Geist only a pointer gets to it.
    it('gives its note to the keyboard and to screen readers', async () => {
        render(
            <ContextCardProvider>
                <Bar params={[branch, { ...team, note: 'Set by the page.' }]} readonlyValues={{ Team: 'Acme' }} />
            </ContextCardProvider>,
        );
        const icon = screen.getByRole('img', { name: 'More information' });
        // jsdom cannot tell that the focus comes from the keyboard.
        vi.spyOn(icon, 'matches').mockReturnValue(true);
        act(() => icon.focus());
        expect(icon).toHaveFocus();
        await waitFor(() => expect(icon).toHaveAccessibleDescription('Set by the page.'));
    });

    it('waits for a promise, without the rest of the bar', async () => {
        let settle: (value: string) => void = () => {};
        const value = new Promise<string>((resolve) => {
            settle = resolve;
        });
        const readonlyValues = { Team: value };
        await act(async () => {
            render(<Bar params={[branch, team]} readonlyValues={readonlyValues} />);
        });
        expect(pills()).toEqual(['Add Filter']);
        await act(async () => settle('Acme'));
        expect(pills()).toEqual(['Add Filter', 'TeamAcme']);
    });
});

describe('the search field', () => {
    const search: FilterParam<string> = {
        key: 'Search',
        type: 'text-search',
        label: () => 'Search deployments',
        encode: (value) => ({ q: value || undefined }),
        decode: (params) => text(params.q),
    };
    const input = () => screen.getByRole('textbox', { name: 'Search deployments' });

    it('writes to the URL as you type and follows it', () => {
        render(<Bar params={[search]} />);
        expect(pills()).toEqual([]);
        expect(input()).toHaveAttribute('placeholder', 'Search deployments…');
        fireEvent.change(input(), { target: { value: 'fix' } });
        expect(window.location.search).toBe('?q=fix');
        // The button beside it must not name it.
        expect(input()).toHaveValue('fix');

        go('/list?q=docs');
        fireEvent.popState(window);
        expect(input()).toHaveValue('docs');
        fireEvent.click(button('Clear search'));
        expect(window.location.search).toBe('');
        expect(input()).toHaveValue('');
        expect(input()).toHaveFocus();
        expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
    });

    it('starts with what the URL has', () => {
        go('/list?q=docs');
        render(<Bar params={[search, branch]} />);
        expect(input()).toHaveValue('docs');
        expect(pills()).toEqual(['Add Filter']);
    });
});

describe('text of your own', () => {
    it('is taken from the menu', () => {
        const message: FilterParam<string> = {
            key: 'Message',
            type: 'text-input',
            label: (value) => (value ? `“${value}”` : 'Any Message'),
            encode: (value) => ({ message: value }),
            decode: (params) => text(params.message),
        };
        render(<Bar params={[message]} />);
        fireEvent.click(button('Add Filter'));
        pick('Message');
        expect(lines()).toEqual(['Any Message']);
        type('typo');
        expect(lines()).toEqual(['“typo”']);
        press('Enter');
        expect(window.location.search).toBe('?message=typo');
        expect(pills()).toEqual(['Add Filter', 'Message“typo”']);
    });
});

describe('the element', () => {
    it('takes a ref, a class and the attributes and handlers of a div', () => {
        const ref = createRef<HTMLDivElement>();
        const onPointerMove = vi.fn();
        const { container } = render(
            <FilterParamsBar
                ref={ref}
                className="mine"
                data-testid="bar"
                onPointerMove={onPointerMove}
                params={[branch]}
            />,
        );
        expect(ref.current).toBe(container.firstChild);
        expect(ref.current).toHaveClass('bar', 'mine');
        expect(ref.current?.className).toMatch(/mine$/);
        fireEvent.pointerMove(screen.getByTestId('bar'));
        expect(onPointerMove).toHaveBeenCalledTimes(1);
    });

    it('opens its menus inside a dialog that it stands in', () => {
        const portal = createRef<HTMLDivElement>();
        render(
            <DialogContext.Provider value={{ portalContainer: portal }}>
                <Bar />
                <div ref={portal} data-testid="portal" />
            </DialogContext.Provider>,
        );
        fireEvent.click(button('Add Filter'));
        expect(screen.getByTestId('portal')).toContainElement(screen.getByRole('dialog'));
    });
});
