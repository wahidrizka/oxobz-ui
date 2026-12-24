import { render, screen, fireEvent, act } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ThemeProvider, useTheme, type ThemeProviderProps } from './ThemeProvider';

const KEY = 'oxobz-ui-theme';
const root = document.documentElement;

/** jsdom has no window.matchMedia. `setDark` changes the system's theme. */
function mockSystem(dark: boolean) {
    const listeners = new Set<() => void>();
    const list = {
        matches: dark,
        addEventListener: (_: string, listener: () => void) => listeners.add(listener),
        removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
    };
    vi.stubGlobal('matchMedia', () => list);
    return {
        listeners,
        setDark(next: boolean) {
            list.matches = next;
            act(() => listeners.forEach((listener) => listener()));
        },
    };
}

function Consumer() {
    const { setTheme, ...rest } = useTheme();
    return (
        <>
            <output>{JSON.stringify(rest)}</output>
            {(['light', 'dark', 'system'] as const).map((theme) => (
                <button key={theme} onClick={() => setTheme(theme)}>
                    {theme}
                </button>
            ))}
            <button onClick={() => setTheme((theme) => (theme === 'dark' ? 'light' : 'dark'))}>other</button>
        </>
    );
}

const setup = (props: ThemeProviderProps = {}) =>
    render(
        <ThemeProvider {...props}>
            <Consumer />
        </ThemeProvider>,
    );
const value = () => JSON.parse(screen.getByRole('status').textContent ?? '');
const pick = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
/** The theme on the page: what the tokens and the browser's own controls look at. */
const shown = () => `${root.className} ${root.style.colorScheme}`;

beforeEach(() => {
    mockSystem(false);
    localStorage.clear();
    root.className = '';
    root.style.colorScheme = '';
});

afterEach(() => vi.unstubAllGlobals());

describe('ThemeProvider', () => {
    // ── Which theme ──

    it.each([
        [false, 'light'],
        [true, 'dark'],
    ])('follows the system by default (dark: %s)', (dark, theme) => {
        mockSystem(dark);
        setup();
        expect(value()).toMatchObject({ theme: 'system', resolvedTheme: theme, systemTheme: theme });
        expect(shown()).toBe(`${theme}-theme ${theme}`);
    });

    it.each(['light', 'dark'] as const)('starts with the defaultTheme %s', (theme) => {
        setup({ defaultTheme: theme });
        expect(value()).toMatchObject({ theme, resolvedTheme: theme });
        expect(shown()).toBe(`${theme}-theme ${theme}`);
    });

    it('remembers a choice, whatever the defaultTheme is', () => {
        localStorage.setItem(KEY, 'dark');
        setup({ defaultTheme: 'light' });
        expect(value().theme).toBe('dark');
        expect(shown()).toBe('dark-theme dark');
    });

    it('takes no notice of a stored value it does not know', () => {
        localStorage.setItem(KEY, 'neon');
        setup();
        expect(value().theme).toBe('system');
    });

    it('shows a forced theme and keeps the choice', () => {
        localStorage.setItem(KEY, 'light');
        setup({ forcedTheme: 'dark' });
        expect(shown()).toBe('dark-theme dark');
        expect(value()).toMatchObject({ theme: 'light', forcedTheme: 'dark' });
    });

    it('leaves everything to the provider around it', () => {
        render(
            <ThemeProvider defaultTheme="dark">
                <ThemeProvider defaultTheme="light" forcedTheme="light">
                    <Consumer />
                </ThemeProvider>
            </ThemeProvider>,
        );
        expect(value().theme).toBe('dark');
        expect(shown()).toBe('dark-theme dark');
    });

    // ── Changing it ──

    it('shows and stores a choice', () => {
        setup();
        pick('dark');
        expect(value()).toMatchObject({ theme: 'dark', resolvedTheme: 'dark', systemTheme: 'light' });
        expect(shown()).toBe('dark-theme dark');
        expect(localStorage.getItem(KEY)).toBe('dark');
        pick('system');
        expect(shown()).toBe('light-theme light');
        expect(localStorage.getItem(KEY)).toBe('system');
    });

    it('takes a function that gets the current theme', () => {
        setup({ defaultTheme: 'dark' });
        pick('other');
        expect(value().theme).toBe('light');
        pick('other');
        expect(value().theme).toBe('dark');
        expect(localStorage.getItem(KEY)).toBe('dark');
    });

    it('stores under a key of your own', () => {
        const { unmount } = setup({ storageKey: 'mine' });
        pick('dark');
        expect(localStorage.getItem('mine')).toBe('dark');
        expect(localStorage.getItem(KEY)).toBeNull();
        unmount();
        setup({ storageKey: 'mine' });
        expect(value().theme).toBe('dark');
    });

    it('keeps other classes of the page', () => {
        root.className = 'mine';
        setup({ defaultTheme: 'dark' });
        pick('light');
        expect(root.className).toBe('mine light-theme');
    });

    it('follows the system while nobody chose', () => {
        const system = mockSystem(false);
        setup();
        system.setDark(true);
        expect(shown()).toBe('dark-theme dark');
        pick('light');
        expect(shown()).toBe('light-theme light');
        system.setDark(false);
        system.setDark(true);
        expect(shown()).toBe('light-theme light');
        expect(value().systemTheme).toBe('dark');
        pick('system');
        expect(shown()).toBe('dark-theme dark');
    });

    it('takes over a choice from another tab', () => {
        setup();
        const inOtherTab = (key: string, theme: string | null) => {
            if (theme) localStorage.setItem(key, theme);
            else localStorage.removeItem(key);
            fireEvent(window, new StorageEvent('storage', { key, newValue: theme }));
        };
        inOtherTab(KEY, 'dark');
        expect(value().theme).toBe('dark');
        inOtherTab('mine', 'light');
        expect(value().theme).toBe('dark');
        inOtherTab(KEY, null);
        expect(value().theme).toBe('system');
    });

    it('changes the colors at once, without fading', () => {
        const rules: string[] = [];
        vi.stubGlobal('CSSStyleSheet', class { replaceSync = (css: string) => rules.push(css); });
        Object.defineProperty(document, 'adoptedStyleSheets', { value: [], writable: true, configurable: true });
        const seen: boolean[] = [];
        const add = vi.spyOn(root.classList, 'add').mockImplementation((...names) => {
            root.className = [root.className, ...names].join(' ').trim();
            if (names.includes('dark-theme')) seen.push(root.classList.contains('disable-transitions'));
        });
        vi.useFakeTimers();
        setup();
        pick('dark');
        expect(seen).toEqual([true]);
        expect(rules.join()).toContain('transition:none!important');
        act(() => vi.runAllTimers());
        expect(root.classList.contains('disable-transitions')).toBe(false);
        vi.useRealTimers();
        add.mockRestore();
        Reflect.deleteProperty(document, 'adoptedStyleSheets');
    });

    // ── Where something is missing ──

    it('works without matchMedia, as in the tests of an app', () => {
        vi.stubGlobal('matchMedia', undefined);
        setup();
        expect(value()).toMatchObject({ theme: 'system', resolvedTheme: 'light' });
    });

    it('works when the visitor blocks storage', () => {
        const blocked = () => {
            throw new Error('blocked');
        };
        vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
        setup();
        pick('dark');
        expect(value().theme).toBe('dark');
        expect(shown()).toBe('dark-theme dark');
    });

    it('stops listening once it is gone', () => {
        const system = mockSystem(false);
        const { unmount } = setup();
        expect(system.listeners.size).toBe(1);
        unmount();
        expect(system.listeners.size).toBe(0);
    });
});

describe('the script before the first paint', () => {
    /** Runs the script of a page that comes from a server. */
    const run = (props: ThemeProviderProps = {}) => {
        const page = document.createElement('div');
        page.innerHTML = renderToString(<ThemeProvider {...props} />);
        const script = page.querySelector('script')!;
        new Function(script.text)();
        return script;
    };

    it.each<[string, boolean, string | null, ThemeProviderProps, string]>([
        ['the system', true, null, {}, 'dark'],
        ['the system when that was chosen', true, 'system', { defaultTheme: 'light' }, 'dark'],
        ['the choice', false, 'dark', {}, 'dark'],
        ['the defaultTheme', true, null, { defaultTheme: 'light' }, 'light'],
        ['the forcedTheme', false, 'light', { forcedTheme: 'dark' }, 'dark'],
        ['the defaultTheme for a value it does not know', false, 'neon', { defaultTheme: 'dark' }, 'dark'],
    ])('shows %s', (_, dark, stored, props, theme) => {
        mockSystem(dark);
        if (stored) localStorage.setItem(KEY, stored);
        run(props);
        expect(shown()).toBe(`${theme}-theme ${theme}`);
    });

    it('follows the system until the provider is there', () => {
        const system = mockSystem(false);
        run();
        system.setDark(true);
        expect(shown()).toBe('dark-theme dark');
        expect(system.listeners.size).toBe(1);
        setup();
        expect(system.listeners.size).toBe(1);
    });

    it('is not there when the page does not come from a server', () => {
        const { container } = setup();
        expect(container.querySelector('script')).toBeNull();
    });
});

describe('useTheme', () => {
    it('has no theme outside a ThemeProvider, like production', () => {
        render(<Consumer />);
        expect(value()).toEqual({ themes: [] });
        pick('dark');
        expect(value()).toEqual({ themes: [] });
        expect(shown()).toBe(' ');
    });
});
