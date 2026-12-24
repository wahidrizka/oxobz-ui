'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useHydrating } from '../utils/use-hydrating';
import { useLayoutEffect } from '../utils/use-layout-effect';

type ResolvedTheme = 'light' | 'dark';
export type Theme = ResolvedTheme | 'system';

interface ThemeContextValue {
    /** What the visitor chose. A server does not know it yet: there it is undefined. */
    theme?: Theme;
    /** What `system` stands for at the moment; otherwise the same as `theme`. */
    resolvedTheme?: ResolvedTheme;
    systemTheme?: ResolvedTheme;
    /** Set when the page allows no other theme. */
    forcedTheme?: ResolvedTheme;
    themes: Theme[];
    setTheme: (theme: Theme | ((theme?: Theme) => Theme)) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);
ThemeContext.displayName = 'ThemeContext';

const WITHOUT_PROVIDER: ThemeContextValue = { setTheme: () => {}, themes: [] };

const THEMES: Theme[] = ['light', 'dark', 'system'];
const DARK = '(prefers-color-scheme: dark)';

// jsdom, where the tests of an app run, has no matchMedia.
const darkSystem = (): MediaQueryList | undefined => window.matchMedia?.(DARK);
const themeOf = (system?: MediaQueryList): ResolvedTheme => (system?.matches ? 'dark' : 'light');

const stored = (key: string): Theme | undefined => {
    try {
        const value = localStorage.getItem(key);
        return THEMES.find((theme) => theme === value);
    } catch {
        return undefined; // the visitor blocks storage
    }
};

/**
 * Goes into the page as text and runs before the first paint, so it cannot use anything from outside.
 * Until React is there, which the event `mounted` tells, it follows the system as well. Where the
 * visitor blocks storage the page stays light until then.
 */
function beforeFirstPaint(key: string, fallback: Theme, forced: ResolvedTheme | null, mounted: string) {
    const root = document.documentElement;
    const apply = (theme: string) => {
        root.classList.remove('light-theme', 'dark-theme');
        root.classList.add(`${theme}-theme`);
        root.style.colorScheme = theme;
    };
    if (forced) return apply(forced);
    try {
        const current = () => {
            const value = localStorage.getItem(key);
            return value === 'light' || value === 'dark' || value === 'system' ? value : fallback;
        };
        const theme = current();
        if (theme !== 'system') return apply(theme);
        const system = window.matchMedia('(prefers-color-scheme: dark)');
        const follow = () => {
            if (current() === 'system') apply(system.matches ? 'dark' : 'light');
        };
        follow();
        system.addEventListener('change', follow);
        window.addEventListener(mounted, () => system.removeEventListener('change', follow), { once: true });
    } catch {}
}

let still: CSSStyleSheet | undefined;

/** Hundreds of colors fading at once look slow. Returns how to let them fade again. */
function stopTransitions(): () => void {
    if (!('adoptedStyleSheets' in document)) return () => {};
    if (!still) {
        still = new CSSStyleSheet();
        still.replaceSync(
            ['', '::before', '::after'].map((part) => `.disable-transitions *${part}`).join() +
                '{transition:none!important}',
        );
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, still];
    }
    document.documentElement.classList.add('disable-transitions');
    return () => {
        window.getComputedStyle(document.body).getPropertyValue('color'); // makes the browser apply it now
        setTimeout(() => document.documentElement.classList.remove('disable-transitions'), 0);
    };
}

/** Puts a theme on the page, unless it is there already. */
function show(theme: ResolvedTheme, fade: boolean): void {
    const { classList, style } = document.documentElement;
    const other = theme === 'dark' ? 'light' : 'dark';
    if (classList.contains(`${theme}-theme`) && !classList.contains(`${other}-theme`) && style.colorScheme === theme) return;
    const done = fade ? undefined : stopTransitions();
    classList.remove(`${other}-theme`);
    classList.add(`${theme}-theme`);
    style.colorScheme = theme;
    done?.();
}

export interface ThemeProviderProps {
    children?: ReactNode;

    /** Theme of a visitor who has not chosen one. @default 'system' */
    defaultTheme?: Theme;

    /** Shows this theme whatever the visitor chose, and disables the ThemeSwitcher. */
    forcedTheme?: ResolvedTheme;

    /** Where the choice is kept in localStorage. @default 'oxobz-ui-theme' */
    storageKey?: string;

    /** `false` lets the colors fade when the theme changes. @default true */
    disableTransitionOnChange?: boolean;

    /** For a Content Security Policy that asks for one on every script. */
    nonce?: string;
}

function ThemeRoot({
    children,
    defaultTheme = 'system',
    disableTransitionOnChange = true,
    forcedTheme,
    nonce,
    storageKey = 'oxobz-ui-theme',
}: ThemeProviderProps) {
    const mounted = `oxobz-theme:${storageKey}:mounted`;
    // Only the page a server sends needs the script: React runs none that it adds itself.
    const fromServer = useHydrating();
    const [withScript] = useState(fromServer);

    const [theme, setThemeState] = useState<Theme | undefined>(() =>
        typeof window === 'undefined' ? undefined : (stored(storageKey) ?? defaultTheme),
    );
    // Until the effect below looks at the system it is the chosen theme, as in production.
    const [systemTheme, setSystemTheme] = useState<ResolvedTheme | undefined>(() =>
        theme === 'system' ? themeOf(darkSystem()) : theme,
    );
    const shown = forcedTheme ?? (theme === 'system' ? systemTheme : theme);

    const setTheme = useCallback<ThemeContextValue['setTheme']>(
        (next) => {
            const save = (value: Theme) => {
                try {
                    localStorage.setItem(storageKey, value);
                } catch {
                    // It lasts until the page is closed.
                }
                return value;
            };
            setThemeState(typeof next === 'function' ? (current) => save(next(current)) : save(next));
        },
        [storageKey],
    );

    useLayoutEffect(() => {
        const system = darkSystem();
        const follow = () => setSystemTheme(themeOf(system));
        follow();
        system?.addEventListener('change', follow);
        window.dispatchEvent(new Event(mounted));
        return () => system?.removeEventListener('change', follow);
    }, [mounted]);

    // A choice made in another tab.
    useEffect(() => {
        const follow = (event: StorageEvent) => {
            if (event.key !== storageKey) return;
            const chosen = stored(storageKey);
            if (chosen) setThemeState(chosen);
            else setTheme(defaultTheme);
        };
        window.addEventListener('storage', follow);
        return () => window.removeEventListener('storage', follow);
    }, [defaultTheme, setTheme, storageKey]);

    useLayoutEffect(() => {
        if (shown) show(shown, !disableTransitionOnChange);
    }, [disableTransitionOnChange, shown]);

    const value = useMemo<ThemeContextValue>(
        () => ({
            theme,
            resolvedTheme: theme === 'system' ? systemTheme : theme,
            systemTheme,
            forcedTheme,
            themes: THEMES,
            setTheme,
        }),
        [forcedTheme, setTheme, systemTheme, theme],
    );

    return (
        <ThemeContext.Provider value={value}>
            {withScript ? (
                <script
                    dangerouslySetInnerHTML={{
                        __html: `(${beforeFirstPaint.toString()})(${JSON.stringify([storageKey, defaultTheme, forcedTheme ?? null, mounted]).slice(1, -1)})`,
                    }}
                    id="theme-script"
                    // The browser hides it from the page, so the two never match.
                    nonce={typeof window === 'undefined' ? nonce : ''}
                    suppressHydrationWarning
                />
            ) : null}
            {children}
        </ThemeContext.Provider>
    );
}

/** Light, dark, or what the visitor's system says. Inside another one it does nothing. */
export function ThemeProvider(props: ThemeProviderProps) {
    return useContext(ThemeContext) ? <>{props.children}</> : <ThemeRoot {...props} />;
}

/** Outside a ThemeProvider there is no theme, and `setTheme` does nothing. */
export function useTheme(): ThemeContextValue {
    return useContext(ThemeContext) ?? WITHOUT_PROVIDER;
}
