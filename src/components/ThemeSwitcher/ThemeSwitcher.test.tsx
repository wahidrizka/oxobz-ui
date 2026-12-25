import { readFileSync } from 'node:fs';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRef } from 'react';
import { renderToString } from 'react-dom/server';
import { ThemeSwitcher } from './ThemeSwitcher';
import { ThemeProvider } from '../../ThemeProvider';
import { DisabledContext } from '../../utils/disabled-context';

type ChangeListener = (e: MediaQueryListEvent) => void;

/** jsdom has no window.matchMedia — ThemeProvider needs it to resolve 'system'. */
function mockMatchMedia(initialMatches: boolean) {
    let matches = initialMatches;
    const listeners = new Set<ChangeListener>();

    const mediaQueryList = {
        get matches() {
            return matches;
        },
        media: '(prefers-color-scheme: dark)',
        onchange: null,
        addEventListener: vi.fn((event: string, listener: ChangeListener) => {
            if (event === 'change') listeners.add(listener);
        }),
        removeEventListener: vi.fn((event: string, listener: ChangeListener) => {
            if (event === 'change') listeners.delete(listener);
        }),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
    };

    vi.stubGlobal(
        'matchMedia',
        vi.fn().mockReturnValue(mediaQueryList),
    );

    return {
        setMatches(next: boolean) {
            matches = next;
        },
    };
}

/** Renders ThemeSwitcher wrapped in a real ThemeProvider (defaultTheme fixed for determinism). */
function renderSwitcher(
    props: Parameters<typeof ThemeSwitcher>[0] = {},
    defaultTheme: 'light' | 'dark' | 'system' = 'light',
) {
    return render(
        <ThemeProvider defaultTheme={defaultTheme}>
            <ThemeSwitcher {...props} />
        </ThemeProvider>,
    );
}

function getRoot(container: HTMLElement) {
    return container.querySelector('fieldset');
}

describe('ThemeSwitcher', () => {
    beforeEach(() => {
        mockMatchMedia(false);
        localStorage.clear();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    // ── Rendering ──

    it('renders a fieldset root without a component marker, like production', () => {
        const { container } = renderSwitcher();
        const root = getRoot(container);
        expect(root?.className).toContain('fieldset');
        expect(root?.getAttributeNames()).toEqual(['class']);
    });

    it('renders a hidden legend describing the control', () => {
        renderSwitcher();
        expect(
            screen.getByText('Select a display theme:'),
        ).toBeInTheDocument();
    });

    it('renders exactly three radio options: system, light, dark', () => {
        renderSwitcher();
        expect(screen.getByRole('radio', { name: 'system' })).toBeInTheDocument();
        expect(screen.getByRole('radio', { name: 'light' })).toBeInTheDocument();
        expect(screen.getByRole('radio', { name: 'dark' })).toBeInTheDocument();
        expect(screen.getAllByRole('radio')).toHaveLength(3);
    });

    // ── Theme sync (reads from ThemeProvider) ──

    it('checks the radio matching the current theme (light default)', () => {
        renderSwitcher();
        expect(screen.getByRole('radio', { name: 'light' })).toBeChecked();
        expect(screen.getByRole('radio', { name: 'system' })).not.toBeChecked();
        expect(screen.getByRole('radio', { name: 'dark' })).not.toBeChecked();
    });

    it('checks "dark" when the provider defaultTheme is dark', () => {
        renderSwitcher({}, 'dark');
        expect(screen.getByRole('radio', { name: 'dark' })).toBeChecked();
    });

    it('checks "system" when the provider defaultTheme is system', () => {
        renderSwitcher({}, 'system');
        expect(screen.getByRole('radio', { name: 'system' })).toBeChecked();
    });

    it.each([
        ['the default', null, 'system'],
        ['what was chosen before', 'light', 'light'],
    ])('checks %s on a page from a server, which Geist does not', (_, stored, name) => {
        if (stored) localStorage.setItem('oxobz-ui-theme', stored);
        const page = (
            <ThemeProvider>
                <ThemeSwitcher />
            </ThemeProvider>
        );
        const container = document.body.appendChild(document.createElement('div'));
        vi.stubGlobal('window', undefined);
        container.innerHTML = renderToString(page);
        vi.unstubAllGlobals();
        mockMatchMedia(false);
        expect(container.querySelector(':checked')).toBeNull();
        render(page, { container, hydrate: true });
        expect(screen.getByRole('radio', { name })).toBeChecked();
    });

    // ── Interaction (writes to ThemeProvider) ──

    it('switches the checked option when a different one is clicked', () => {
        renderSwitcher();
        const darkRadio = screen.getByRole('radio', { name: 'dark' });
        fireEvent.click(darkRadio);
        expect(darkRadio).toBeChecked();
        expect(screen.getByRole('radio', { name: 'light' })).not.toBeChecked();
    });

    it('still shows the theme after a form around it was reset', () => {
        render(
            <form data-testid="form">
                <ThemeProvider defaultTheme="light">
                    <ThemeSwitcher />
                </ThemeProvider>
            </form>,
        );
        fireEvent.click(screen.getByRole('radio', { name: 'dark' }));
        screen.getByTestId<HTMLFormElement>('form').reset();
        expect(screen.getByRole('radio', { name: 'dark' })).toBeChecked();
        expect(screen.getByRole('radio', { name: 'light' })).not.toBeChecked();
    });

    it('keeps every radio a Tab stop of its own, like production', () => {
        renderSwitcher();
        screen.getAllByRole('radio').forEach((radio) => expect(radio).not.toHaveAttribute('name'));
    });

    it('keeps the hidden radios with it while focused, or the page jumps from inside a scrolled box', () => {
        const css = readFileSync('src/components/ThemeSwitcher/ThemeSwitcher.module.css', 'utf8');
        expect(css).toMatch(/\.fieldset:focus-within \{\s+position: relative/);
    });

    it('reports the picked theme', () => {
        const onThemeSwitch = vi.fn();
        renderSwitcher({ onThemeSwitch });
        fireEvent.click(screen.getByRole('radio', { name: 'dark' }));
        expect(onThemeSwitch).toHaveBeenCalledExactlyOnceWith('dark');
    });

    it('persists the new theme to localStorage', () => {
        renderSwitcher();
        fireEvent.click(screen.getByRole('radio', { name: 'system' }));
        expect(localStorage.getItem('oxobz-ui-theme')).toBe('system');
    });

    // ── small ──

    it('does not mark small on the fieldset by default', () => {
        const { container } = renderSwitcher();
        expect(getRoot(container)).not.toHaveAttribute('data-small');
    });

    it('marks data-small on the fieldset and each label when small is set', () => {
        const { container } = renderSwitcher({ small: true });
        expect(getRoot(container)).toHaveAttribute('data-small', '');
        const label = container.querySelector('label[for]');
        expect(label).toHaveAttribute('data-small', '');
    });

    // ── disabled ──

    it('disables every radio when disabled is set', () => {
        renderSwitcher({ disabled: true });
        expect(screen.getByRole('radio', { name: 'system' })).toBeDisabled();
        expect(screen.getByRole('radio', { name: 'light' })).toBeDisabled();
        expect(screen.getByRole('radio', { name: 'dark' })).toBeDisabled();
    });

    it('is disabled inside a disabled Fieldset, which it is not on Geist', () => {
        render(
            <DisabledContext.Provider value>
                <ThemeSwitcher />
            </DisabledContext.Provider>,
        );
        screen.getAllByRole('radio').forEach((radio) => expect(radio).toBeDisabled());
    });

    it('applies the disabled label class to every option', () => {
        const { container } = renderSwitcher({ disabled: true });
        const labels = container.querySelectorAll('label[for]');
        expect(labels).toHaveLength(3);
        labels.forEach((label) => expect(label.className).toContain('disabled'));
    });

    it('does not fire a theme change when a disabled option is clicked', () => {
        renderSwitcher({ disabled: true });
        fireEvent.click(screen.getByText('dark'));
        expect(localStorage.getItem('oxobz-ui-theme')).toBeNull();
    });

    // ── Custom className ──

    it('appends a custom className after the module class', () => {
        const { container } = renderSwitcher({ className: 'custom-switcher' });
        const root = getRoot(container);
        expect(root?.className).toContain('fieldset');
        expect(root?.className).toContain('custom-switcher');
        expect(root?.className.endsWith('custom-switcher')).toBe(true);
    });

    // ── Ref forwarding ──

    it('forwards ref to the root fieldset', () => {
        const ref = createRef<HTMLFieldSetElement>();
        render(
            <ThemeProvider defaultTheme="light">
                <ThemeSwitcher ref={ref} />
            </ThemeProvider>,
        );
        expect(ref.current).toBeInstanceOf(HTMLFieldSetElement);
    });

    // ── Prop forwarding ──

    it('forwards extra HTML attributes (id, aria-hidden)', () => {
        const { container } = renderSwitcher({ id: 'switcher-1', 'aria-hidden': 'true' });
        const root = getRoot(container);
        expect(root).toHaveAttribute('id', 'switcher-1');
        expect(root).toHaveAttribute('aria-hidden', 'true');
    });
    // ── Icons ──

    it('uses a separate set of glyphs for the small control', () => {
        const paths = (small: boolean) => {
            const { container, unmount } = renderSwitcher({ small });
            const drawn = Array.from(container.querySelectorAll('svg path'), (p) => p.getAttribute('d'));
            unmount();
            return drawn;
        };
        const regular = paths(false);
        const small = paths(true);
        expect(regular).toHaveLength(3);
        regular.forEach((d, i) => expect(small[i]).not.toBe(d));
        // DeviceAlternate, not DeviceDesktop.
        expect(regular[0]?.startsWith('M13.5 3.25')).toBe(true);
    });

    // ── displayName ──

    it('has the correct displayName', () => {
        expect(ThemeSwitcher.displayName).toBe('ThemeSwitcher');
    });

    // ── Provider ──

    it('is disabled while the provider forces a theme', () => {
        render(
            <ThemeProvider defaultTheme="light" forcedTheme="dark">
                <ThemeSwitcher />
            </ThemeProvider>,
        );
        screen.getAllByRole('radio').forEach((radio) => expect(radio).toBeDisabled());
        expect(screen.getByRole('radio', { name: 'light' })).toBeChecked();
    });

    it('shows no choice outside a ThemeProvider, like production', () => {
        render(<ThemeSwitcher />);
        screen.getAllByRole('radio').forEach((radio) => expect(radio).not.toBeChecked());
    });
});
