'use client';

import { forwardRef, useId, type HTMLAttributes } from 'react';
import {
    DeviceAlternate,
    DeviceAlternateSmall,
    Moon,
    MoonSmall,
    Sun,
    SunSmall,
} from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { useDisabled } from '../../utils/disabled-context';
import { useHydrating } from '../../utils/use-hydrating';
import { useTheme, type Theme } from '../../ThemeProvider';
import styles from './ThemeSwitcher.module.css';

export interface ThemeSwitcherProps extends HTMLAttributes<HTMLFieldSetElement> {
    /** The dense 24px control, for footers and dropdowns. */
    small?: boolean;
    /** Every option at once, for a read-only preview of the control. */
    disabled?: boolean;
    /** Called with the theme that was just picked. */
    onThemeSwitch?: (theme: Theme) => void;
}

/** Production draws a separate set of glyphs for the small control. */
const OPTIONS: ReadonlyArray<{ value: Theme; Icon: typeof Sun; SmallIcon: typeof Sun }> = [
    { value: 'system', Icon: DeviceAlternate, SmallIcon: DeviceAlternateSmall },
    { value: 'light', Icon: Sun, SmallIcon: SunSmall },
    { value: 'dark', Icon: Moon, SmallIcon: MoonSmall },
];

/**
 * Segmented System / Light / Dark control. It reads from and writes to
 * `ThemeProvider`, the way production's is wired to `next-themes`.
 *
 * As there, the root carries no component marker and the radios share no
 * `name`: each one is its own Tab stop, and Space picks it.
 */
const ThemeSwitcher = forwardRef<HTMLFieldSetElement, ThemeSwitcherProps>(
    ({ small, disabled: disabledProp, onThemeSwitch, className, ...rest }, ref) => {
        const { theme: chosen, setTheme, forcedTheme } = useTheme();
        // A server does not know the choice, and React leaves the radios of its page as they are: on Geist
        // none is checked then. So the first render has none either, and the next one checks it.
        const theme = useHydrating() ? undefined : chosen;
        const id = useId();
        // On Geist a disabled Fieldset leaves it on.
        const disabled = useDisabled() || disabledProp || Boolean(forcedTheme);

        return (
            <fieldset
                {...rest}
                className={cn(styles.fieldset, className)}
                data-small={small ? '' : undefined}
                ref={ref}
            >
                <legend className="oxobz-sr-only">Select a display theme:</legend>
                {OPTIONS.map(({ value, Icon, SmallIcon }) => {
                    const Glyph = small ? SmallIcon : Icon;
                    const optionId = `theme-switch-${value}-${id}`;

                    return (
                        <span className={styles.item} key={value}>
                            <input
                                aria-label={value}
                                checked={theme === value}
                                className={styles.input}
                                disabled={disabled}
                                id={optionId}
                                onChange={() => {
                                    setTheme(value);
                                    onThemeSwitch?.(value);
                                }}
                                // What a form that is reset goes back to.
                                ref={(input) => {
                                    if (input) input.defaultChecked = theme === value;
                                }}
                                type="radio"
                                value={value}
                            />
                            <label
                                className={cn(styles.label, disabled ? styles.disabled : styles.enabled)}
                                data-small={small ? '' : undefined}
                                htmlFor={optionId}
                            >
                                <span className="oxobz-sr-only">{value}</span>
                                <span className={styles.icon}>
                                    <Glyph />
                                </span>
                            </label>
                        </span>
                    );
                })}
            </fieldset>
        );
    },
);

ThemeSwitcher.displayName = 'ThemeSwitcher';

export { ThemeSwitcher };
