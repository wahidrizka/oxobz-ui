'use client';

import {
    createContext,
    forwardRef,
    useContext,
    useEffect,
    useId,
    useState,
    type KeyboardEvent,
    type ReactNode,
} from 'react';
import * as Popover from '@radix-ui/react-popover';
import { useObjectRef } from 'react-aria';
import { ChevronDown } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { DialogContext } from '../../utils/dialog-context';
import { Button, type ButtonProps } from '../Button';
import { Checkbox } from '../Checkbox';
import styles from './MultiSelect.module.css';

interface MultiSelectContextValue {
    /** The row under the pointer or the arrow keys, by name. */
    currentRow: string | null;
    setCurrentRow: (name: string | null) => void;
    /** On its checkbox rather than its text: Enter then only checks or unchecks. */
    isOnCheckbox: boolean;
    setIsOnCheckbox: (isOnCheckbox: boolean) => void;
    isOpen: boolean;
    setIsOpen: (isOpen: boolean) => void;
    /** What the trigger says, which names the list. */
    labelId: string;
}

const MultiSelectContext = createContext<MultiSelectContextValue | null>(null);

function useMultiSelect() {
    const context = useContext(MultiSelectContext);
    if (!context) throw new Error('The parts of MultiSelect must be used within MultiSelectRoot');
    return context;
}

export interface MultiSelectRootProps {
    children?: ReactNode;
    /** Opens and closes the list from outside, together with `onOpenChange`. */
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    /** Keeps the focus and the clicks of the visitor in the list while it is open. */
    modal?: boolean;
}

/** Holds a `MultiSelectTrigger` and a `MultiSelectContent` with one `MultiSelectRow` per choice. */
export function MultiSelectRoot({ children, open, onOpenChange, modal }: MultiSelectRootProps) {
    const [currentRow, setCurrentRow] = useState<string | null>(null);
    const [isOnCheckbox, setIsOnCheckbox] = useState(false);
    const [isOpenByItself, setIsOpenByItself] = useState(false);
    const labelId = useId();
    const isOpen = open ?? isOpenByItself;
    const setIsOpen = (next: boolean) => {
        setIsOpenByItself(next);
        onOpenChange?.(next);
    };
    useEffect(() => {
        if (isOpen) return;
        setCurrentRow(null);
        setIsOnCheckbox(false);
    }, [isOpen]);
    return (
        <MultiSelectContext.Provider
            value={{ currentRow, setCurrentRow, isOnCheckbox, setIsOnCheckbox, isOpen, setIsOpen, labelId }}
        >
            <Popover.Root modal={modal} onOpenChange={setIsOpen} open={isOpen}>
                {children}
            </Popover.Root>
        </MultiSelectContext.Provider>
    );
}

export interface MultiSelectTriggerProps
    extends Omit<ButtonProps, 'size' | 'suffix' | 'typeName' | 'variant'> {}

/** The button that opens the list. Its children say what is selected. */
export const MultiSelectTrigger = forwardRef<HTMLButtonElement, MultiSelectTriggerProps>(
    ({ children, className, onKeyDown, ...props }, ref) => {
        const { isOpen, setIsOpen, labelId } = useMultiSelect();
        return (
            <Popover.Trigger asChild>
                <Button
                    {...props}
                    ref={ref}
                    className={cn(styles.trigger, className)}
                    onKeyDown={(event) => {
                        onKeyDown?.(event);
                        if (event.key !== 'ArrowDown' || isOpen || event.defaultPrevented) return;
                        event.preventDefault();
                        // Production does not tell the page about this way in.
                        setIsOpen(true);
                    }}
                    size="medium"
                    suffix={
                        <div className={styles.chevron} data-multi-select-trigger-suffix>
                            <ChevronDown size={14} />
                        </div>
                    }
                    typeName="button"
                    variant="secondary"
                >
                    <span className={styles.triggerLabel} id={isOpen ? labelId : undefined}>
                        {children}
                    </span>
                </Button>
            </Popover.Trigger>
        );
    },
);
MultiSelectTrigger.displayName = 'MultiSelectTrigger';

export interface MultiSelectContentProps extends Omit<Popover.PopoverContentProps, 'asChild'> {
    /** Element that holds the list, instead of `<body>` or the modal Sheet around it. */
    container?: HTMLElement | null;
}

/** The list. Up and Down go through the rows, Left and Right to the checkbox and back. */
export const MultiSelectContent = forwardRef<HTMLDivElement, MultiSelectContentProps>(
    ({ className, children, container, onOpenAutoFocus, onKeyDown, ...props }, ref) => {
        const contentRef = useObjectRef(ref);
        const { currentRow, setCurrentRow, isOnCheckbox, setIsOnCheckbox, setIsOpen, labelId } = useMultiSelect();
        // Outside of a modal Sheet the wheel would not scroll the list.
        const sheet = useContext(DialogContext)?.portalContainer.current;

        const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
            onKeyDown?.(event);
            if (event.key === 'Tab' && !event.defaultPrevented) {
                const stops = event.currentTarget.querySelectorAll<HTMLElement>('a, button, input, select, textarea, [tabindex]');
                if (Array.from(stops).some((stop) => stop.tabIndex >= 0)) return;
                // No row takes the Tab key, and the list is at the end of the page. The focus would leave the page
                // from there: it goes back to the trigger instead, and on from it with the next Tab.
                event.preventDefault();
                setIsOpen(false);
                return;
            }
            // A disabled row takes no focus: in production the arrows never get past it.
            const rows = [
                ...event.currentTarget.querySelectorAll<HTMLElement>('[data-multi-select-row-button]:enabled'),
            ];
            if (event.defaultPrevented || rows.length === 0) return;
            const focused = rows.find((row) => row === document.activeElement);
            const name = focused?.dataset.multiSelectRowName;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                const step = event.key === 'ArrowDown' ? 1 : -1;
                const from = focused ? rows.indexOf(focused) : step > 0 ? -1 : 0;
                const next = rows[(from + step + rows.length) % rows.length];
                next.focus();
                setCurrentRow(next.dataset.multiSelectRowName ?? null);
                setIsOnCheckbox(isOnCheckbox && currentRow === (name ?? null));
            } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                event.preventDefault();
                setIsOnCheckbox(event.key === 'ArrowLeft');
                if (name) setCurrentRow(name);
            }
        };

        return (
            <Popover.Portal container={container ?? sheet}>
                <Popover.Content
                    aria-labelledby={props['aria-label'] ? undefined : labelId}
                    align="end"
                    sideOffset={8}
                    tabIndex={-1}
                    {...props}
                    ref={contentRef}
                    className={cn(styles.content, className)}
                    onKeyDown={handleKeyDown}
                    onOpenAutoFocus={(event) => {
                        event.preventDefault();
                        contentRef.current?.focus();
                        onOpenAutoFocus?.(event);
                    }}
                >
                    {children}
                </Popover.Content>
            </Popover.Portal>
        );
    },
);
MultiSelectContent.displayName = 'MultiSelectContent';

export interface MultiSelectRowProps {
    /** What the row is called. Names in one list must differ. */
    name: string;
    /** Shown instead of the name. */
    children?: ReactNode;
    checked: boolean;
    /** Checks or unchecks the row. */
    onChange: () => void;
    /** Leaves this row as the only one. Without it `onChange` runs. */
    onSelectOnly?: () => void;
    /** Checks all rows. Without it `onChange` runs. */
    onSelectAll?: () => void;
    /** How many rows are checked, and how many there are: they decide what a click on the text does. */
    selectedCount: number;
    totalCount: number;
    /** `false`: a click on the text checks or unchecks, and no hint tells what it does. @default true */
    showActionLabel?: boolean;
    /** Before the name, for example an icon. */
    leading?: ReactNode;
    indeterminate?: boolean;
    disabled?: boolean;
    /** @default 'start' */
    checkboxPosition?: 'start' | 'end';
    /** The `name` of the checkbox, which a form around the MultiSelect does not send. @default name */
    checkboxName?: string;
    checkboxTestId?: string;
    className?: string;
}

/** One choice: a checkbox, and a text that selects only this one, or all of them. */
export const MultiSelectRow = forwardRef<HTMLDivElement, MultiSelectRowProps>(
    (
        {
            name,
            children,
            checked,
            onChange,
            onSelectOnly = onChange,
            onSelectAll = onChange,
            selectedCount,
            totalCount,
            showActionLabel = true,
            leading,
            indeterminate,
            disabled = false,
            checkboxPosition = 'start',
            checkboxName = name,
            checkboxTestId,
            className,
        },
        ref,
    ) => {
        const { currentRow, setCurrentRow, isOnCheckbox, setIsOnCheckbox } = useMultiSelect();
        const isCurrent = currentRow === name;
        const isAtEnd = checkboxPosition === 'end';

        /** What a click on the text does. */
        const action = (() => {
            if (!showActionLabel) return { run: onChange, hint: '' };
            if (selectedCount === totalCount) return { run: onSelectOnly, hint: 'Only' };
            if (selectedCount > 0) {
                return checked ? { run: onSelectAll, hint: 'Check All' } : { run: onSelectOnly, hint: 'Only' };
            }
            return { run: checked ? onSelectAll : onChange, hint: 'Check' };
        })();
        const toggle = { run: onChange, hint: showActionLabel ? (checked ? 'Uncheck' : 'Check') : '' };
        const { hint, run } = isCurrent && isOnCheckbox ? toggle : action;

        return (
            <div
                ref={ref}
                className={cn(styles.row, className)}
                data-multi-select-row
                onMouseEnter={() => setCurrentRow(name)}
                onMouseLeave={() => {
                    setCurrentRow(null);
                    setIsOnCheckbox(false);
                }}
            >
                <div
                    className={cn(styles.box, isAtEnd && styles.boxAtEnd)}
                    onMouseEnter={() => setIsOnCheckbox(true)}
                    onMouseLeave={() => setIsOnCheckbox(false)}
                >
                    <Checkbox
                        /* Production calls it what the button is called: "Tokens. Only". */
                        aria-label={name}
                        checked={checked}
                        className={cn(styles.checkbox, isCurrent && isOnCheckbox && styles.isCurrent)}
                        data-testid={checkboxTestId}
                        disabled={disabled}
                        indeterminate={indeterminate}
                        name={checkboxName}
                        onChange={() => onChange()}
                        tabIndex={-1}
                    />
                </div>
                <button
                    aria-label={hint ? `${name}. ${hint}` : name}
                    /* With a hint the name says it: "Check All" is only there for a row that is checked. */
                    aria-pressed={showActionLabel ? undefined : checked}
                    className={cn(
                        styles.action,
                        isAtEnd && styles.actionAtStart,
                        isCurrent && (isOnCheckbox ? styles.isBeside : styles.isCurrent),
                    )}
                    data-multi-select-row-button
                    data-multi-select-row-name={name}
                    disabled={disabled}
                    onClick={() => action.run()}
                    onKeyDown={(event) => {
                        if (event.key !== 'Enter' && event.key !== ' ') return;
                        event.preventDefault();
                        (isOnCheckbox ? onChange : action.run)();
                    }}
                    tabIndex={-1}
                    type="button"
                >
                    <div className={styles.main}>
                        {leading ? <span className={styles.leading}>{leading}</span> : null}
                        <span className={cn('text-label-14', styles.name)} data-multi-select-row-name>
                            {children ?? name}
                        </span>
                    </div>
                    <div className={styles.end}>
                        {hint ? (
                            <span
                                aria-hidden="true"
                                className={cn(styles.hint, isCurrent && isOnCheckbox && styles.hintShown)}
                                data-multi-select-row-label
                                onClick={(event) => {
                                    event.stopPropagation();
                                    run();
                                }}
                            >
                                {hint}
                            </span>
                        ) : null}
                    </div>
                </button>
            </div>
        );
    },
);
MultiSelectRow.displayName = 'MultiSelectRow';
