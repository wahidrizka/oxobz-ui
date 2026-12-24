'use client';

import {
    forwardRef,
    memo,
    useEffect,
    useRef,
    useState,
    type FocusEvent,
    type HTMLAttributes,
    type KeyboardEvent,
    type MouseEvent,
    type ReactNode,
} from 'react';
import { ChevronDownSmall, ChevronRightSmall } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import styles from './JsonView.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

/** Any value that can appear inside the `data` prop (a parsed JSON tree). */
export type JsonValue =
    | string
    | number
    | boolean
    | null
    | JsonValue[]
    | { [key: string]: JsonValue };

type JsonContainer = Extract<JsonValue, object>;

export interface JsonViewProps extends HTMLAttributes<HTMLSpanElement> {
    /** The parsed object or array to show. Do not stringify it first. */
    data: JsonValue | object;

    /**
     * How many levels start open: `0` shows a single closed line, `1` the fields
     * of the object, `2` also what is inside those fields. Counts for objects at
     * the moment they appear; after that the user opens and closes them.
     * @default 3
     */
    defaultExpandDepth?: number;

    /**
     * What to mark in field names and values, built with
     * {@link makeJsonViewHighlightPattern}. `null` while nothing is searched.
     */
    highlightPattern?: RegExp | null;
}

/**
 * Builds the `highlightPattern` of a JsonView from search terms. A term may be
 * part of a word, in upper or lower case; terms of one character are left out.
 * Returns `null` when no term is left.
 */
export function makeJsonViewHighlightPattern(terms: string[]): RegExp | null {
    const usable = terms.filter((term) => term.length > 1);
    if (usable.length === 0) return null;
    const escaped = usable.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return new RegExp(`(${escaped.join('|')})`, 'gi');
}

/* ------------------------------------------------------------------ */
/*  Values                                                             */
/* ------------------------------------------------------------------ */

function isContainer(value: JsonValue): value is JsonContainer {
    return typeof value === 'object' && value !== null;
}

/** Stops at the first field: a closed object can be huge. */
function isEmpty(value: JsonContainer): boolean {
    if (Array.isArray(value)) return value.length === 0;
    for (const _field in value) return false;
    return true;
}

function getEntries(value: JsonContainer): [string, JsonValue][] {
    return Array.isArray(value)
        ? value.map((item, index): [string, JsonValue] => [String(index), item])
        : Object.entries(value);
}

function formatValue(value: JsonValue): string {
    // JSON.stringify throws on a bigint, which takes the whole page down on Geist.
    return typeof value === 'bigint' ? String(value) : (JSON.stringify(value) ?? String(value));
}

/** What a screen reader says, and what typing a letter looks for. */
function getLabel(field: string | undefined, value: JsonValue): string {
    if (!isContainer(value)) return field ? `${field}: ${String(value)}` : String(value);
    const kind = Array.isArray(value) ? 'array' : 'object';
    return field ? `${field}: ${kind}` : `JSON ${kind}`;
}

/* ------------------------------------------------------------------ */
/*  Focus and keyboard                                                 */
/* ------------------------------------------------------------------ */

function getItems(tree: Element | null): HTMLElement[] {
    return tree ? [...tree.querySelectorAll<HTMLElement>('[role="treeitem"]')] : [];
}

/** Tab stops at one item of the tree: the last one that had the focus. */
function setTabStop(item: HTMLElement) {
    for (const other of getItems(item.closest('[role="tree"]'))) {
        other.tabIndex = other === item ? 0 : -1;
    }
}

function focusItem(item: HTMLElement | null | undefined) {
    if (!item) return;
    setTabStop(item);
    item.focus();
}

function handleFocus(event: FocusEvent<HTMLElement>) {
    if (event.target === event.currentTarget) setTabStop(event.currentTarget);
}

const TREE_KEYS = ['Enter', 'ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'];

function handleKeyDown(
    event: KeyboardEvent<HTMLElement>,
    branch?: { isExpanded: boolean; toggle: () => void },
) {
    const { key, currentTarget: item } = event;
    const isCharacter = key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey;
    // Geist stops every key here, also the Escape that has to close a Drawer around the tree.
    if (!isCharacter && !TREE_KEYS.includes(key)) return;
    event.stopPropagation();

    const items = getItems(item.closest('[role="tree"]'));
    const index = items.indexOf(item);

    switch (key) {
        case 'Enter':
        case ' ':
            if (!branch) return;
            event.preventDefault();
            branch.toggle();
            return;
        case 'ArrowRight':
            if (!branch) return;
            event.preventDefault();
            if (branch.isExpanded) focusItem(items[index + 1]);
            else branch.toggle();
            return;
        case 'ArrowLeft':
            event.preventDefault();
            if (branch?.isExpanded) branch.toggle();
            else focusItem(item.parentElement?.closest<HTMLElement>('[role="treeitem"]'));
            return;
        case 'ArrowDown':
            event.preventDefault();
            focusItem(items[index + 1]);
            return;
        case 'ArrowUp':
            event.preventDefault();
            focusItem(items[index - 1]);
            return;
        case 'Home':
            event.preventDefault();
            focusItem(items[0]);
            return;
        case 'End':
            event.preventDefault();
            focusItem(items[items.length - 1]);
            return;
        default:
            focusItem(
                [...items.slice(index + 1), ...items.slice(0, index)].find((other) =>
                    (other.dataset.jsonTreeLabel ?? '')
                        .trim()
                        .toLocaleLowerCase()
                        .startsWith(key.toLocaleLowerCase()),
                ),
            );
    }
}

/** Whether the user has just selected text that reaches into `element`. */
function hasSelectedText(element: Element): boolean {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) return false;
    for (let i = 0; i < selection.rangeCount; i += 1) {
        if (selection.getRangeAt(i).intersectsNode(element)) return true;
    }
    return false;
}

/* ------------------------------------------------------------------ */
/*  Nodes                                                              */
/* ------------------------------------------------------------------ */

/**
 * The text with its matches marked. Geist splits the text at the pattern, which
 * drops the matches of a pattern without a group around it; this one keeps them.
 */
function Highlighted({ text, pattern }: { text: string; pattern: RegExp | null }): ReactNode {
    if (!pattern) return text;

    const everywhere = new RegExp(pattern.source, `${pattern.flags.replace('g', '')}g`);
    const parts: ReactNode[] = [];
    let end = 0;
    for (const match of text.matchAll(everywhere)) {
        if (!match[0]) continue;
        parts.push(
            text.slice(end, match.index),
            <mark className={styles.mark} key={match.index}>
                {match[0]}
            </mark>,
        );
        end = match.index + match[0].length;
    }
    return [...parts, text.slice(end)];
}

function FieldName({ field, pattern }: { field?: string; pattern: RegExp | null }) {
    if (field === undefined) return null;
    return (
        <span className={styles.field}>
            <Highlighted pattern={pattern} text={field} />:{' '}
        </span>
    );
}

const VALUE_CLASSES: Record<string, string | undefined> = {
    object: styles.muted, // null
    number: styles.number,
    bigint: styles.number,
    boolean: styles.boolean,
};

interface NodeProps {
    /** Name of the field, or the position in an array. The root has none. */
    field?: string;
    value: JsonValue;
    level: number;
    posInSet: number;
    setSize: number;
    defaultExpandDepth: number;
    highlightPattern: RegExp | null;
}

function JsonNode({ isInline = false, ...props }: NodeProps & { isInline?: boolean }) {
    const { field, value, level, posInSet, setSize, highlightPattern } = props;
    if (isContainer(value)) return <JsonBranch {...props} value={value} />;

    const label = getLabel(field, value);
    return (
        <span
            aria-label={label}
            aria-level={level + 1}
            aria-posinset={posInSet}
            aria-setsize={setSize}
            className={cn(styles.item, !isInline && styles.nested)}
            data-json-tree-label={label}
            onFocus={handleFocus}
            onKeyDown={handleKeyDown}
            role="treeitem"
            tabIndex={level === 0 ? 0 : -1}
        >
            <span className={cn(styles.row, !isInline && styles.line)}>
                <FieldName field={field} pattern={highlightPattern} />
                <span className={VALUE_CLASSES[typeof value] ?? styles.string}>
                    <Highlighted pattern={highlightPattern} text={formatValue(value)} />
                </span>
                {posInSet < setSize ? ',' : null}
            </span>
        </span>
    );
}

function JsonBranch({
    field,
    value,
    level,
    posInSet,
    setSize,
    defaultExpandDepth,
    highlightPattern,
}: NodeProps & { value: JsonContainer }) {
    const [isOpen, setIsOpen] = useState(level < defaultExpandDepth);
    const isRoot = level === 0;
    const isExpandable = !isEmpty(value);
    // On Geist an empty object that starts open shows its closing bracket twice.
    const isExpanded = isOpen && isExpandable;
    const entries = isExpanded ? getEntries(value) : [];

    const isArray = Array.isArray(value);
    const label = getLabel(field, value);
    const closing = isArray ? ']' : '}';
    const comma = posInSet < setSize ? ',' : null;

    // An object with one short value stays on its line: { foo: "bar" }
    const only = !isArray && entries.length === 1 && !isContainer(entries[0][1]) ? entries[0] : undefined;
    const isOneLine =
        only !== undefined &&
        `${field === undefined ? '' : `${field}: `}{ ${only[0]}: ${formatValue(only[1])} }${comma ?? ''}`.length <= 50;

    const toggle = () => setIsOpen((open) => !open);

    const handleClick = (event: MouseEvent<HTMLElement>) => {
        if (hasSelectedText(event.currentTarget)) return;
        focusItem(event.currentTarget.closest<HTMLElement>('[role="treeitem"]'));
        toggle();
    };

    const children = entries.map(([entryField, entryValue], index) => (
        <JsonNode
            defaultExpandDepth={defaultExpandDepth}
            field={entryField}
            highlightPattern={highlightPattern}
            isInline={isOneLine}
            key={entryField}
            level={level + 1}
            posInSet={index + 1}
            setSize={entries.length}
            value={entryValue}
        />
    ));
    const end = (
        <span className={isRoot || isOneLine ? undefined : styles.block}>
            {closing}
            {comma}
        </span>
    );

    return (
        <span
            aria-expanded={isExpandable ? isExpanded : undefined}
            aria-label={label}
            aria-level={level + 1}
            aria-posinset={posInSet}
            aria-setsize={setSize}
            className={cn(styles.item, isRoot ? styles.root : styles.nested)}
            data-json-tree-label={label}
            onFocus={handleFocus}
            onKeyDown={(event) => handleKeyDown(event, isExpandable ? { isExpanded, toggle } : undefined)}
            role="treeitem"
            tabIndex={isRoot ? 0 : -1}
        >
            <span
                className={only && !isOneLine && !isRoot ? styles.block : undefined}
                data-json-inline-expanded={isOneLine || undefined}
            >
                <span
                    className={cn(styles.row, styles.line, isExpandable && styles.toggle)}
                    data-json-node-toggle={isExpandable || undefined}
                    onClick={isExpandable ? handleClick : undefined}
                    onMouseDown={
                        isExpandable
                            ? (event) => {
                                  // A double click opens and closes; it does not select the word.
                                  if (event.detail > 1) event.preventDefault();
                              }
                            : undefined
                    }
                >
                    {isExpandable ? (
                        <span aria-hidden className={styles.icon}>
                            {isExpanded ? <ChevronDownSmall /> : <ChevronRightSmall />}
                        </span>
                    ) : null}
                    <FieldName field={field} pattern={highlightPattern} />
                    {isArray ? '[' : '{'}
                    {isExpandable && !isExpanded ? <span className={styles.muted}>…</span> : null}
                    {isExpanded ? null : closing}
                    {isExpanded ? null : comma}
                </span>
                {only ? (
                    <>
                        {isOneLine ? ' ' : null}
                        <span className={isOneLine ? styles.inline : styles.block} role="group">
                            {children}
                        </span>
                        {isOneLine ? ' ' : null}
                        {end}
                    </>
                ) : null}
            </span>
            {isExpanded && !only ? (
                <>
                    <span className={styles.block} role="group">
                        {children}
                    </span>
                    {end}
                </>
            ) : null}
        </span>
    );
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * Shows JSON as a tree whose objects open and close, with its text selectable.
 *
 * The arrow keys, Home and End move through the visible fields and a letter goes
 * to the next field that starts with it. Enter and Space open and close an
 * object, the right arrow opens it and the left arrow closes it.
 */
const JsonView = memo(
    forwardRef<HTMLSpanElement, JsonViewProps>(
        (
            {
                data,
                defaultExpandDepth = 3,
                highlightPattern = null,
                className,
                'aria-label': label = 'JSON',
                'aria-labelledby': labelledBy,
                ...rest
            },
            ref,
        ) => {
            const treeRef = useRef<HTMLSpanElement>(null);
            const hasFocus = useRef(false);

            // New data can take away the item that Tab stops at, and the focus with it. On
            // Geist the tree is out of reach for the keyboard from then on.
            useEffect(() => {
                const items = getItems(treeRef.current);
                if (items.some((item) => item.tabIndex === 0)) return;
                setTabStop(items[0]);
                // React reports no blur of an element that it removes.
                if (hasFocus.current && document.activeElement === document.body) items[0].focus();
            }, [data]);

            return (
                <span {...rest} className={cn(styles.wrapper, className)} ref={ref}>
                    <span
                        aria-label={label}
                        aria-labelledby={labelledBy}
                        className={styles.tree}
                        onBlur={() => {
                            hasFocus.current = false;
                        }}
                        onFocus={() => {
                            hasFocus.current = true;
                        }}
                        ref={treeRef}
                        role="tree"
                    >
                        <JsonNode
                            defaultExpandDepth={defaultExpandDepth}
                            highlightPattern={highlightPattern}
                            level={0}
                            posInSet={1}
                            setSize={1}
                            value={data as JsonValue}
                        />
                    </span>
                </span>
            );
        },
    ),
);

JsonView.displayName = 'JsonView';

export { JsonView };
