'use client';

import {
    Fragment,
    useContext,
    useEffect,
    useId,
    useMemo,
    useRef,
    useState,
    type ReactElement,
    type ReactNode,
} from 'react';
import * as Popover from '@radix-ui/react-popover';
import { CrossSmall, Information, ListFilter } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { DialogContext } from '../../utils/dialog-context';
import { ContextCardTrigger } from '../ContextCard';
import { FilterMenu, type FilterMenuProps, type FilterMenuSettings } from './FilterMenu';
import {
    encodeOf,
    labelOf,
    valueIn,
    type AnyFilterParam,
    type MultiSelectFilterParam,
    type ReadonlyFilterParam,
} from './filter-params';
import { setParam, useSearchParamState } from './search-params';
import beam from './FilterBeam.module.css';
import styles from './FilterParams.module.css';

/** Stands for "Add Filter" where the pills are told apart by the keys of their filters. */
const ADD_FILTER = '$add';

/** What a bar hands to each of its pills. */
export interface FilterPillSettings extends FilterMenuSettings {
    onOpenChange: (key: string, isOpen: boolean) => void;
}

/* ------------------------------------------------------------------ */
/*  Parts                                                              */
/* ------------------------------------------------------------------ */

/** Color and edge of a pill. They stand apart from the text, so that only they stretch when the pill grows. */
function Background({ isSuggestion = false }: { isSuggestion?: boolean }) {
    return (
        <div className={styles.background} data-pill-background="true">
            <div className={isSuggestion ? styles.solidEdge : styles.shade} />
        </div>
    );
}

/**
 * The light that runs around "Filtering…". Production has it from the package `border-beam`,
 * which writes a stylesheet for each use. There is one use here, so that is its own file.
 */
const Beam = () => (
    <div className={beam.beam} data-beam="">
        <div className={beam.bloom} data-beam-bloom="true" />
    </div>
);

/** Up to three values with the round end of a pill between them. */
function Values({ param, values }: { param: MultiSelectFilterParam<unknown>; values: unknown[] }) {
    if (values.length === 0) return <span className={styles.option}>None</span>;
    return values.map((value, index) => (
        <Fragment key={index}>
            {index > 0 ? <div aria-hidden="true" className={styles.divider} /> : null}
            <span className={styles.option}>{param.optionLabel(value)}</span>
        </Fragment>
    ));
}

interface FilterPopoverProps extends Omit<FilterMenuProps, 'onClose' | 'search'> {
    pillKey: string;
    isOpen: boolean;
    setIsOpen: (isOpen: boolean) => void;
    onOpenChange: FilterPillSettings['onOpenChange'];
    /** The button that opens the menu. */
    trigger: ReactElement;
    /** What stands beside it. */
    children?: ReactNode;
}

/** A pill and its menu, which is a popover below it, or the whole screen on a phone. */
function FilterPopover({
    pillKey,
    isOpen,
    setIsOpen,
    onOpenChange,
    trigger,
    children,
    ...menu
}: FilterPopoverProps) {
    useEffect(() => {
        if (!isOpen) return;
        onOpenChange(pillKey, true);
        return () => onOpenChange(pillKey, false);
    }, [isOpen, onOpenChange, pillKey]);

    const dialog = useContext(DialogContext);
    const [search] = useSearchParamState();
    return (
        <Popover.Root onOpenChange={setIsOpen} open={isOpen}>
            <div className={styles.pill} data-animation-key={pillKey}>
                <Popover.Trigger asChild>{trigger}</Popover.Trigger>
                {children}
            </div>
            <Popover.Portal container={dialog?.portalContainer.current}>
                <div className={styles.layer}>
                    <Popover.Content
                        align="start"
                        aria-label={menu.param?.key ?? 'Add Filter'}
                        className={styles.popover}
                        collisionPadding={16}
                        sideOffset={12}
                    >
                        <FilterMenu {...menu} onClose={() => setIsOpen(false)} search={search} />
                    </Popover.Content>
                </div>
            </Popover.Portal>
        </Popover.Root>
    );
}

/* ------------------------------------------------------------------ */
/*  Add Filter                                                         */
/* ------------------------------------------------------------------ */

export interface AddFilterProps extends FilterPillSettings {
    params: readonly AnyFilterParam[];
    hasShortcut: boolean;
    isThinking?: boolean;
    onAbort?: () => void;
    onAiQuery?: (query: string) => void;
}

const isTextField = (element: Element | null) =>
    element?.matches('input, select, textarea, [contenteditable]:not([contenteditable="false"])');

/** Whether a dialog that keeps the visitor to itself lies over an element. */
const isBehindDialog = (element: Element) =>
    element.closest('[inert], [aria-hidden="true"]') !== null ||
    [...document.querySelectorAll('[aria-modal="true"], dialog[open]')].some(
        (dialog) => dialog.checkVisibility?.() !== false && !dialog.contains(element),
    );

/** The button with all filters. While the AI thinks it shows so, and a click calls that off. */
export function AddFilter({ hasShortcut, isThinking = false, onAbort, ...menu }: AddFilterProps) {
    const [isOpen, setIsOpen] = useState(false);
    const buttonRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!hasShortcut || isThinking) return;
        const handleKeyDown = (event: KeyboardEvent) => {
            const button = buttonRef.current;
            const hasModifier = event.ctrlKey || event.metaKey;
            const isSlash = event.key === '/' && !hasModifier && !event.altKey;
            const isFind = event.key === 'f' && hasModifier && !event.altKey;
            if (event.defaultPrevented || event.isComposing || !(isSlash || isFind)) return;
            if (!button || button.matches(':disabled') || button.checkVisibility?.() === false) return;
            // On Geist the menu then opens over the dialog, and takes the focus out of it.
            if (isBehindDialog(button)) return;
            // A second Ctrl+F searches the page, as everywhere. On Geist never on a page with two bars.
            const openMenu = document.querySelector(`[data-animation-key="${ADD_FILTER}"] [aria-expanded="true"]`);
            if (isFind ? openMenu : isTextField(document.activeElement)) return;
            event.preventDefault();
            // From further down the page. On Geist the menu opens out of sight.
            button.scrollIntoView({ block: 'nearest' });
            setIsOpen(true);
        };
        window.addEventListener('keydown', handleKeyDown, true);
        return () => window.removeEventListener('keydown', handleKeyDown, true);
    }, [hasShortcut, isThinking]);

    const button = (
        <button
            ref={buttonRef}
            className={cn(styles.trigger, styles.isAdd)}
            onClick={isThinking ? onAbort : undefined}
            title={isThinking ? 'Cancel filtering' : undefined}
            type="button"
        >
            <Background />
            {isThinking ? <Beam /> : null}
            <div className={styles.body}>
                <span className={styles.icon}>
                    <ListFilter color="gray-900" />
                </span>
                <span className={styles.text}>
                    <span className={styles.addLabel} data-wide-only="true">
                        {isThinking ? 'Filtering…' : 'Add Filter'}
                    </span>
                </span>
            </div>
        </button>
    );
    return isThinking ? (
        <div className={styles.pill} data-animation-key={ADD_FILTER}>
            {button}
        </div>
    ) : (
        <FilterPopover {...menu} isOpen={isOpen} pillKey={ADD_FILTER} setIsOpen={setIsOpen} trigger={button} />
    );
}

/* ------------------------------------------------------------------ */
/*  Pills                                                              */
/* ------------------------------------------------------------------ */

export interface FilterPillProps extends FilterPillSettings {
    param: AnyFilterParam;
    /** A value that is on offer. The pill is dashed until the filter has a value. */
    suggestion?: unknown;
    onTakeSuggestion?: (param: AnyFilterParam, value: unknown) => void;
}

/** A filter with its value. A click opens its values, takes a suggestion, or turns an on/off filter off. */
export function FilterPill({ param, suggestion, onTakeSuggestion, ...settings }: FilterPillProps) {
    const [search] = useSearchParamState();
    const [isOpen, setIsOpen] = useState(false);

    const current = useMemo(() => {
        const value = valueIn<unknown>(param, search);
        // A value that is not in the URL is the default of `decode`.
        const isInUrl = () => Object.keys(encodeOf(param, value)).some((key) => search.has(key));
        return value !== undefined && (param.persistent || isInUrl()) ? value : undefined;
    }, [search, param]);

    const value = current ?? suggestion;
    const isSuggestion = suggestion !== undefined && current === undefined;
    const isBoolean = param.type === 'boolean';
    const isRemovable =
        suggestion === undefined &&
        !param.persistent &&
        (param.type === 'multi-select' || param.default === undefined);
    const removeLabel = `Remove ${param.key} filter`;
    const remove = () => setParam(param, undefined);

    let handleClick: (() => void) | undefined;
    if (isSuggestion) handleClick = () => onTakeSuggestion?.(param, suggestion);
    else if (isBoolean && isRemovable) handleClick = remove;

    const button = (
        <button
            /* The dashes are the only other sign that the filter does not hold yet. */
            aria-pressed={isSuggestion ? false : undefined}
            className={cn(styles.trigger, isSuggestion && styles.isSuggestion, isRemovable && styles.isRemovable)}
            onClick={handleClick}
            onKeyDown={(event) => {
                if (event.key !== 'Backspace' || !isRemovable || isOpen) return;
                event.preventDefault();
                event.stopPropagation();
                remove();
            }}
            title={isBoolean && isRemovable ? removeLabel : undefined}
            type="button"
        >
            <Background isSuggestion={isSuggestion} />
            <div className={styles.body}>
                <span className={styles.text}>
                    {isBoolean ? null : <span className={styles.name}>{param.key}</span>}
                    {param.type === 'multi-select' && Array.isArray(value) && value.length <= 3 ? (
                        <Values param={param} values={value} />
                    ) : (
                        <span className={styles.value} data-wide-only="false">
                            {labelOf(param, value)}
                        </span>
                    )}
                </span>
            </div>
        </button>
    );
    const removeButton = isRemovable ? (
        <button
            aria-label={removeLabel}
            className={styles.remove}
            data-wide-only="true"
            onClick={remove}
            tabIndex={-1}
            type="button"
        >
            <CrossSmall className={styles.removeIcon} />
        </button>
    ) : null;

    if (isSuggestion || isBoolean) {
        return (
            <div
                className={styles.pill}
                data-animation-key={param.key}
                data-is-suggestion={isSuggestion ? 'true' : undefined}
            >
                {button}
                {removeButton}
            </div>
        );
    }
    return (
        <FilterPopover
            {...settings}
            isOpen={isOpen}
            param={param}
            pillKey={param.key}
            setIsOpen={setIsOpen}
            trigger={button}
        >
            {removeButton}
        </FilterPopover>
    );
}

/** A pill that only tells, with its note in a card. */
export function ReadonlyPill({ param, value }: { param: ReadonlyFilterParam<unknown>; value: unknown }) {
    const noteId = useId();
    const pill = (
        <div className={styles.pill} data-animation-key={param.key}>
            <div className={styles.readonly}>
                <Background />
                <div className={styles.body}>
                    <span className={styles.text}>
                        <span className={styles.name}>{param.key}</span>
                        <span>{param.label(value)}</span>
                    </span>
                    {param.note ? (
                        /* The focus opens the card too. On Geist only a pointer gets to the note. */
                        <span
                            aria-describedby={noteId}
                            aria-label="More information"
                            className={styles.noteIcon}
                            role="img"
                            tabIndex={0}
                        >
                            <Information size={14} />
                        </span>
                    ) : null}
                </div>
            </div>
        </div>
    );
    if (!param.note) return pill;
    return (
        <ContextCardTrigger
            className={styles.hasNote}
            content={
                <span className="text-copy-14" id={noteId}>
                    {param.note}
                </span>
            }
            side="bottom"
        >
            {pill}
        </ContextCardTrigger>
    );
}
