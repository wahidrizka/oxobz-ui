'use client';

import {
    createContext,
    forwardRef,
    useContext,
    useId,
    useMemo,
    type ChangeEvent,
    type HTMLAttributes,
    type InputHTMLAttributes,
    type ReactNode,
} from 'react';
import { cn } from '../../utils/cn';
import { useDisabled } from '../../utils/disabled-context';
import { Checkbox } from '../Checkbox';
import { Radio } from '../Radio';
import { Tooltip } from '../Tooltip';
import styles from './ChoiceboxGroup.module.css';

/* ------------------------------------------------------------------ */
/*  Context                                                            */
/* ------------------------------------------------------------------ */

interface ChoiceboxGroupContextValue {
    type: 'radio' | 'checkbox';
    name: string;
    disabled: boolean;
    controlPosition: 'start' | 'end';
    isSelected: (value: string) => boolean;
    changeSelection: (value: string, checked: boolean) => void;
}

const ChoiceboxGroupContext = createContext<ChoiceboxGroupContextValue>({
    type: 'radio',
    name: '',
    disabled: false,
    controlPosition: 'end',
    isSelected: (value) => value === '',
    changeSelection: () => {},
});

/* ------------------------------------------------------------------ */
/*  ChoiceboxGroup.Item                                                */
/* ------------------------------------------------------------------ */

/** `className` goes to the tile. Anything else not listed here, and `ref`, to the `<input>`. */
export interface ChoiceboxGroupItemProps
    extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
    /** Title text */
    title: string;

    /** Description text */
    description?: string | null;

    /** The value for this choice */
    value: string;

    /** Why the choice is disabled. Shows as a tooltip while it is. */
    disabledReason?: ReactNode;

    /** Content below the option, rendered only while the choice is selected */
    children?: ReactNode;

    /** Class for the content below the option */
    contentClassName?: string;

    /** Keeps the content outside the label, so buttons and inputs in it can be used */
    interactiveContent?: boolean;
}

/**
 * One tile. A disabled Fieldset or a native `<fieldset disabled>` further up
 * disables it as well.
 *
 * Rendered DOM:
 * ```html
 * <li>
 *   <fieldset role="presentation" data-slot="choicebox-group-item">
 *     <label for="choicebox-item-XXX">
 *       <div data-slot="choicebox-group-item-option">
 *         <span data-slot="choicebox-group-item-title-description">…</span>
 *         <!-- Radio or Checkbox -->
 *       </div>
 *       <span data-slot="choicebox-group-item-content">…</span>
 *     </label>
 *   </fieldset>
 * </li>
 * ```
 */
const ChoiceboxGroupItem = forwardRef<HTMLInputElement, ChoiceboxGroupItemProps>(
    (
        {
            checked,
            children,
            className,
            contentClassName,
            description = null,
            disabled,
            disabledReason,
            id,
            interactiveContent = false,
            onChange,
            title,
            value,
            ...rest
        },
        ref,
    ) => {
        const group = useContext(ChoiceboxGroupContext);
        const autoId = `choicebox-item-${useId()}`;
        const inputId = id ?? autoId;
        const titleId = `${autoId}-title`;
        const descriptionId = `${autoId}-description`;

        const isChecked = checked ?? group.isSelected(value);
        const isDisabled = useDisabled() || group.disabled || disabled;
        const isStart = group.controlPosition === 'start';
        const isOpen = isChecked && Boolean(children);

        const controlProps = {
            'aria-labelledby':
                description === null ? titleId : `${titleId} ${descriptionId}`,
            className: styles.control,
            name: group.name,
            onChange: (event: ChangeEvent<HTMLInputElement>) => {
                onChange?.(event);
                group.changeSelection(value, event.currentTarget.checked);
            },
            ...rest,
            checked: isChecked,
            disabled: isDisabled,
            id: inputId,
            ref,
            value,
        };
        const control =
            group.type === 'radio' ? (
                <Radio {...controlProps} iconClassName={styles.radioIcon} />
            ) : (
                <Checkbox
                    {...controlProps}
                    iconClassName={styles.checkboxIcon}
                    label={false}
                />
            );

        const Content = interactiveContent ? 'div' : 'span';
        const content = isOpen ? (
            <Content
                className={cn(
                    styles.content,
                    interactiveContent && styles.interactive,
                    contentClassName,
                )}
                data-slot="choicebox-group-item-content"
            >
                {children}
            </Content>
        ) : null;

        const label = (
            <label className={styles.label} htmlFor={inputId}>
                <div
                    className={cn(
                        styles.option,
                        isStart && styles.start,
                        isOpen && styles.open,
                    )}
                    data-slot="choicebox-group-item-option"
                >
                    {isStart && control}
                    <span
                        className={cn(styles.texts, isDisabled && styles.muted)}
                        data-slot="choicebox-group-item-title-description"
                    >
                        <span
                            className={styles.title}
                            data-slot="choicebox-group-item-title"
                            id={titleId}
                        >
                            {title}
                        </span>
                        {description !== null && (
                            <span
                                className={styles.description}
                                data-slot="choicebox-group-item-description"
                                id={descriptionId}
                            >
                                {description}
                            </span>
                        )}
                    </span>
                    {!isStart && control}
                </div>
                {!interactiveContent && content}
            </label>
        );

        return (
            <li className={styles.row}>
                <fieldset
                    className={cn(
                        styles.item,
                        isDisabled && styles.disabled,
                        isChecked && !isDisabled && styles.selected,
                        className,
                    )}
                    data-slot="choicebox-group-item"
                    role="presentation"
                >
                    {isDisabled && disabledReason ? (
                        <Tooltip as="div" className={styles.reason} text={disabledReason}>
                            {label}
                        </Tooltip>
                    ) : (
                        label
                    )}
                    {interactiveContent && content}
                </fieldset>
            </li>
        );
    },
);

ChoiceboxGroupItem.displayName = 'ChoiceboxGroup.Item';

/* ------------------------------------------------------------------ */
/*  ChoiceboxGroup                                                     */
/* ------------------------------------------------------------------ */

interface ChoiceboxGroupBaseProps
    extends Omit<HTMLAttributes<HTMLDivElement>, 'defaultChecked' | 'defaultValue' | 'onChange'> {
    /** Accessible name of the group */
    label?: string;

    /** Shows the label above the group */
    showLabel?: boolean;

    /** Class for the inner `<ul>`, for instance to stack the tiles */
    listClassName?: string;

    /** Name shared by the inputs. Generated when left out. */
    name?: string;

    /** Side of the text the radio or checkbox sits on */
    controlPosition?: 'start' | 'end';

    /** Disables all items */
    disabled?: boolean;

    /** Tells screen readers that a choice is required (single-select only) */
    required?: boolean;

    /** Children — should contain ChoiceboxGroup.Item */
    children?: ReactNode;
}

/** Controlled only: `value` and `onChange` follow `type`. */
export type ChoiceboxGroupProps = ChoiceboxGroupBaseProps &
    (
        | {
              /** Single-select */
              type?: 'radio';
              value?: string;
              onChange?: (value: string) => void;
          }
        | {
              /** Multi-select */
              type: 'checkbox';
              value?: string[];
              onChange?: (value: string[]) => void;
          }
    );

const ChoiceboxGroupRoot = forwardRef<HTMLDivElement, ChoiceboxGroupProps>(
    (
        {
            children,
            className,
            controlPosition = 'end',
            disabled,
            label,
            listClassName,
            name,
            onChange,
            required,
            showLabel = false,
            type, // no default here: TypeScript needs it bare to tell `value` apart
            value,
            ...rest
        },
        ref,
    ) => {
        const isDisabled = useDisabled() || Boolean(disabled);
        const autoId = useId();
        const labelId = `choicebox-${autoId}`;

        const context = useMemo<ChoiceboxGroupContextValue>(
            () => ({
                type: type ?? 'radio',
                name: name ?? `choicebox-name-${autoId}`,
                disabled: isDisabled,
                controlPosition,
                isSelected: (item) =>
                    type === 'checkbox' ? Boolean(value?.includes(item)) : value === item,
                changeSelection: (item, checked) => {
                    if (type !== 'checkbox') {
                        onChange?.(item);
                        return;
                    }
                    const selected = value ?? [];
                    if (checked !== selected.includes(item)) {
                        onChange?.(
                            checked ? [...selected, item] : selected.filter((v) => v !== item),
                        );
                    }
                },
            }),
            [autoId, controlPosition, isDisabled, name, onChange, type, value],
        );

        return (
            <ChoiceboxGroupContext.Provider value={context}>
                <div
                    aria-label={showLabel ? undefined : label}
                    aria-labelledby={showLabel ? labelId : undefined}
                    aria-required={type === 'checkbox' ? undefined : required}
                    {...rest}
                    className={cn(styles.root, className)}
                    data-slot="choicebox-group"
                    ref={ref}
                    role={type === 'checkbox' ? 'group' : 'radiogroup'}
                >
                    {showLabel && (
                        <span className={styles.groupLabel} id={labelId}>
                            {label}
                        </span>
                    )}
                    <ul
                        className={cn(styles.list, listClassName)}
                        data-slot="choicebox-group-list"
                    >
                        {children}
                    </ul>
                </div>
            </ChoiceboxGroupContext.Provider>
        );
    },
);

ChoiceboxGroupRoot.displayName = 'ChoiceboxGroup';

/* ------------------------------------------------------------------ */
/*  Compound export                                                    */
/* ------------------------------------------------------------------ */

const ChoiceboxGroup = Object.assign(ChoiceboxGroupRoot, {
    Item: ChoiceboxGroupItem,
});

// `ChoiceboxGroupItem` is exported standalone so it can be imported the way the
// official docs show (`import { ChoiceboxGroup, ChoiceboxGroupItem }`), while the
// compound `ChoiceboxGroup.Item` remains available.
export { ChoiceboxGroup, ChoiceboxGroupItem };
