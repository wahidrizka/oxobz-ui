'use client';

import {
    createContext,
    forwardRef,
    useContext,
    useId,
    type FocusEvent,
    type HTMLAttributes,
    type InputHTMLAttributes,
    type ReactElement,
    type ReactNode,
} from 'react';
import { cn } from '../../utils/cn';
import { useDisabled } from '../../utils/disabled-context';
import { Radio } from './Radio';
import styles from './RadioGroup.module.css';

/* ------------------------------------------------------------------ */
/*  Context                                                            */
/* ------------------------------------------------------------------ */

interface RadioGroupContextValue {
    name: string;
    disabled?: boolean;
    required?: boolean;
    selectedValue?: string;
    setSelected?: (value: string) => void;
}

const RadioGroupContext = createContext<RadioGroupContextValue>({
    name: '',
    disabled: false,
    required: false,
    selectedValue: '',
    setSelected: () => {},
});

/* ------------------------------------------------------------------ */
/*  RadioGroupItem Props                                               */
/* ------------------------------------------------------------------ */

export interface RadioGroupItemProps
    extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
    /** The value of this radio option */
    value: string;

    /** Label content rendered next to the radio */
    children?: ReactNode;

    /** `false` renders a <span>, for use inside a <label> of your own */
    label?: boolean;

    /** Makes the label text take 100 % width */
    fullWidth?: boolean;

    /** Drops the space between the radio and the label text */
    noMarginLeft?: boolean;
}

/* ------------------------------------------------------------------ */
/*  RadioGroupItem                                                     */
/* ------------------------------------------------------------------ */

/**
 * A single labelled radio item inside a RadioGroup.
 *
 * Exposed both as the compound `RadioGroup.Item` and as the top-level
 * `RadioGroupItem` named export (Geist docs parity).
 *
 * Rendered DOM (Geist production structure, geist→oxobz prefix rename):
 * ```html
 * <label class="group item" data-oxobz-radio-item="">
 *   <span class="check group" data-slot="radio">
 *     <input class="input oxobz-sr-only" type="radio" />
 *     <span class="icon" aria-hidden="true" />
 *   </span>
 *   <span class="text">Label</span>
 * </label>
 * ```
 */
const RadioGroupItem = forwardRef<HTMLInputElement, RadioGroupItemProps>(
    (
        {
            children,
            className,
            disabled,
            fullWidth,
            label = true,
            noMarginLeft,
            value,
            ...rest
        },
        ref,
    ) => {
        const { selectedValue, setSelected, ...group } = useContext(RadioGroupContext);
        const isDisabled = group.disabled || disabled;
        const hasText = Boolean(children) || children === 0;
        const Tag = label ? 'label' : 'span';

        return (
            <Tag
                className={cn(
                    'group',
                    styles.item,
                    isDisabled && styles.disabled,
                    className,
                )}
                data-oxobz-radio-item=""
            >
                <Radio
                    {...rest}
                    {...group}
                    alignRadioToText={hasText}
                    checked={value === selectedValue}
                    disabled={isDisabled}
                    onChange={() => setSelected?.(value)}
                    ref={ref}
                    value={value}
                />
                {hasText ? (
                    <span
                        className={cn(
                            styles.text,
                            noMarginLeft && styles.noMarginLeft,
                            fullWidth && styles.fullWidth,
                        )}
                    >
                        {children}
                    </span>
                ) : null}
            </Tag>
        );
    },
);

RadioGroupItem.displayName = 'RadioGroup.Item';

/* ------------------------------------------------------------------ */
/*  useRadio (headless)                                                 */
/* ------------------------------------------------------------------ */

export interface UseRadioOptions {
    /** The value of this radio option */
    value: string;

    /** Whether this option is disabled (so is every option of a disabled group) */
    disabled?: boolean;
}

/** Everything but `component` describes the group the hook itself is called in. */
export interface UseRadioReturn
    extends Omit<RadioGroupContextValue, 'selectedValue'> {
    /** Ready-to-render radio control that consumes the RadioGroup context */
    component: ReactElement;

    /** Whether this option is the selected one */
    checked: boolean;
}

/**
 * Headless radio hook (Geist docs parity).
 *
 * Returns a ready-to-render `component` that must be placed inside a
 * `RadioGroup`. It reads the group's context where it is rendered, so the hook
 * itself may be called outside the group.
 *
 * @example
 * const { component } = useRadio({ value: 'one', disabled: false });
 * return <RadioGroup value={value} onChange={setValue}>{component}</RadioGroup>;
 */
function useRadio({ value, disabled }: UseRadioOptions): UseRadioReturn {
    const { selectedValue, ...group } = useContext(RadioGroupContext);

    return {
        component: <RadioGroupItem disabled={disabled} label={false} value={value} />,
        checked: value === selectedValue,
        ...group,
    };
}

/* ------------------------------------------------------------------ */
/*  RadioGroup Props                                                   */
/* ------------------------------------------------------------------ */

/**
 * Props for RadioGroup.
 *
 * RadioGroup is a controlled-only component: to make it interactive you must
 * provide both `value` (the currently selected option) and `onChange` (called
 * with the newly selected value). There is no `defaultValue` prop and no
 * uncontrolled mode — without `value` + `onChange`, selection will not update.
 */
export interface RadioGroupProps
    extends Omit<HTMLAttributes<HTMLDivElement>, 'defaultChecked' | 'defaultValue' | 'onChange'> {
    /** Accessible label for the radio group (rendered as sr-only text) */
    label?: string;

    /** Name shared by the radio inputs. Generated when left out. */
    name?: string;

    /** Currently selected value (controlled; required for interactivity) */
    value?: string;

    /** Called with the newly selected value (required for interactivity) */
    onChange?: (value: string) => void;

    /** Disables all radio items in the group */
    disabled?: boolean;

    /** Makes all radio inputs required */
    required?: boolean;

    /** Children — should contain RadioGroup.Item or custom layout */
    children?: ReactNode;
}

/* ------------------------------------------------------------------ */
/*  RadioGroup                                                         */
/* ------------------------------------------------------------------ */

/** Focus moving from one radio to the next inside the group does not count. */
function onlyFromOutside(handler?: (event: FocusEvent<HTMLDivElement>) => void) {
    return handler && ((event: FocusEvent<HTMLDivElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget)) handler(event);
    });
}

/**
 * Compound component providing radio group context.
 *
 * Controlled-only: pass `value` and `onChange` to make the group interactive.
 *
 * Rendered DOM (Geist production structure, geist→oxobz prefix rename):
 * ```html
 * <div data-oxobz-radio-group="" data-version="v1" role="radiogroup"
 *      aria-labelledby="radio-XXX">
 *     <span class="oxobz-sr-only" id="radio-XXX">Label</span>
 *     {children}
 * </div>
 * ```
 */
const RadioGroupRoot = forwardRef<HTMLDivElement, RadioGroupProps>(
    (
        {
            children,
            className,
            disabled,
            label,
            name,
            onBlur,
            onChange,
            onFocus,
            required,
            value,
            ...rest
        },
        ref,
    ) => {
        const inherited = useDisabled();
        const autoId = useId();
        const labelId = label ? `radio-${autoId}` : undefined;

        return (
            <RadioGroupContext.Provider
                value={{
                    name: name ?? `radio-name-${autoId}`,
                    disabled: disabled || inherited,
                    required,
                    selectedValue: value,
                    setSelected: onChange,
                }}
            >
                <div
                    aria-labelledby={labelId}
                    aria-required={required || undefined}
                    {...rest}
                    className={className}
                    data-oxobz-radio-group=""
                    data-version="v1"
                    onBlur={onlyFromOutside(onBlur)}
                    onFocus={onlyFromOutside(onFocus)}
                    ref={ref}
                    role="radiogroup"
                >
                    {label && (
                        <span className="oxobz-sr-only" id={labelId}>
                            {label}
                        </span>
                    )}
                    {children}
                </div>
            </RadioGroupContext.Provider>
        );
    },
);

RadioGroupRoot.displayName = 'RadioGroup';

/* ------------------------------------------------------------------ */
/*  Compound export                                                    */
/* ------------------------------------------------------------------ */

const RadioGroup = Object.assign(RadioGroupRoot, {
    Item: RadioGroupItem,
});

export { RadioGroup, RadioGroupItem, useRadio };
