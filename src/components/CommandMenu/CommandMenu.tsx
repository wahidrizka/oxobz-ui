'use client';

import {
    createContext,
    forwardRef,
    Fragment,
    isValidElement,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type ComponentPropsWithoutRef,
    type ReactNode,
} from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Command, defaultFilter, useCommandState } from 'cmdk';
import { cn } from '../../utils/cn';
import { openerOf } from '../../utils/opener';
import { useIsMobile } from '../../utils/use-is-mobile';
import { useScrollLock } from '../../utils/scroll-lock';
import { Drawer } from '../Drawer';
import styles from './CommandMenu.module.css';

const MenuContext = createContext<{
    setOpen: (open: boolean) => void;
    setQuery: (query: string) => void;
}>({ setOpen: () => {}, setQuery: () => {} });

/** What is in the search field. It starts empty every time the menu opens. */
const useQuery = () => useCommandState((state: { search: string }) => state.search);

/* ------------------------------------------------------------------ */
/*  Menu                                                               */
/* ------------------------------------------------------------------ */

export interface CommandMenuProps {
    open: boolean;
    setOpen: (open: boolean) => void;
    /** Read out after the name of the dialog. Production's own sentence names Vercel. */
    description?: string;
    children?: ReactNode;
}

/** cmdk would also sort the items inside a group. Production only filters them, so every match weighs the same. */
const matches = (value: string, query: string, keywords?: string[]) =>
    defaultFilter(value, query, keywords) > 0 ? 1 : 0;

/**
 * Command palette, on the libraries production uses: `cmdk` for the search and
 * the list, Radix Dialog for the modal, and up to 600px wide a {@link Drawer}
 * of 80vh instead, without the title and description.
 *
 * cmdk's own `Command.Dialog` is not used because it puts the title and
 * description inside the cmdk root, while production has them next to it.
 *
 * Opening it from a keyboard shortcut is up to the caller.
 */
function CommandMenuRoot({ open, setOpen, description, children }: CommandMenuProps) {
    const isMobile = useIsMobile();
    const [query, setQuery] = useState('');
    const context = useMemo(() => ({ setOpen, setQuery }), [setOpen]);

    // While rendering: a field with `autoFocus` has the focus before any effect runs.
    const openerRef = useRef<Element | null>(null);
    const wasOpen = useRef(false);
    if (open && !wasOpen.current && typeof document !== 'undefined') openerRef.current = openerOf(document.activeElement);
    wasOpen.current = open;

    // Production's own lock, on top of Radix's. The drawer brings it along.
    useScrollLock(open && !isMobile);

    const menu = (
        <MenuContext.Provider value={context}>
            <Command filter={matches}>{children}</Command>
        </MenuContext.Provider>
    );

    if (isMobile) {
        return (
            <Drawer
                aria-label="Command Menu"
                height="80vh"
                onDismiss={() => setOpen(false)}
                resetScroll={query}
                show={open}
            >
                {menu}
            </Drawer>
        );
    }

    return (
        <Dialog.Root
            open={open}
            onOpenChange={(next) => {
                // Production drops the focus as soon as the closing starts.
                if (!next && document.activeElement instanceof HTMLElement) document.activeElement.blur();
                setOpen(next);
            }}
        >
            <Dialog.Portal>
                <Dialog.Overlay className={styles.overlay} cmdk-overlay="" oxobz-overlay="" />
                <Dialog.Content
                    className={styles.dialog}
                    cmdk-dialog=""
                    onCloseAutoFocus={(event) => {
                        event.preventDefault();
                        // Production leaves it nowhere, and Tab starts over at the top of the page.
                        const opener = document.activeElement === document.body ? openerRef.current : null;
                        if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
                    }}
                    oxobz-dialog=""
                >
                    <Dialog.Title className="oxobz-sr-only">Command Menu</Dialog.Title>
                    <Dialog.Description className="oxobz-sr-only">{description}</Dialog.Description>
                    {menu}
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root>
    );
}

/* ------------------------------------------------------------------ */
/*  Search field                                                       */
/* ------------------------------------------------------------------ */

export type CommandMenuInputProps = ComponentPropsWithoutRef<typeof Command.Input>;

export const CommandMenuInput = forwardRef<HTMLInputElement, CommandMenuInputProps>(
    ({ className, onValueChange, ...props }, ref) => {
        const { setOpen, setQuery } = useContext(MenuContext);
        return (
            <div className={styles.inputWrapper}>
                <div className={styles.inputRow}>
                    <Command.Input
                        {...props}
                        className={cn(styles.input, className)}
                        onValueChange={(value) => {
                            onValueChange?.(value);
                            setQuery(value);
                        }}
                        ref={ref}
                    />
                    <button className={styles.esc} onClick={() => setOpen(false)} type="button">
                        Esc
                    </button>
                </div>
            </div>
        );
    },
);

CommandMenuInput.displayName = 'CommandMenuInput';

/* ------------------------------------------------------------------ */
/*  List                                                               */
/* ------------------------------------------------------------------ */

/** Holds the items and says so when none of them matches. */
export function CommandMenuList({ children }: { children?: ReactNode }) {
    const query = useQuery();
    const listRef = useRef<HTMLDivElement>(null);
    const writtenRef = useRef<Element[]>([]);

    // A search moves the elements themselves, and cmdk never moves them back. Made anew once the
    // field is empty again, they are in the order they were written in.
    const [made, setMade] = useState({ query, times: 0 });
    if (made.query !== query) setMade({ query, times: query ? made.times : made.times + 1 });

    /*
     * Searching puts the group with the best match first. cmdk means to do this
     * too, but 1.1.1 looks its groups up by the wrong attribute. It has to happen
     * before cmdk selects the first item, which it does in the layout effect of
     * its root.
     */
    useLayoutEffect(() => {
        const box = listRef.current?.querySelector('[cmdk-list-sizer]');
        if (!box) return;
        if (!query) {
            writtenRef.current = [...box.children];
            return;
        }

        const best = (group: Element) =>
            Math.max(
                0,
                ...[...group.querySelectorAll('[cmdk-item]')].map((item) =>
                    defaultFilter(item.getAttribute('data-value') ?? '', query),
                ),
            );
        const groups = [...new Set([...writtenRef.current, ...box.children])].filter(
            (child) => child.parentElement === box && child.hasAttribute('cmdk-group') && best(child) > 0,
        );
        box.append(...groups.sort((a, b) => best(b) - best(a)));
    }, [query]);

    useEffect(() => {
        const frame = requestAnimationFrame(() => {
            if (listRef.current) listRef.current.scrollTop = 0;
        });
        return () => cancelAnimationFrame(frame);
    }, [query]);

    return (
        <Command.List className={styles.list} ref={listRef}>
            <Command.Empty className={styles.empty}>
                <p className={cn('text-copy-14', styles.emptyText)}>
                    No results found for <span className={styles.emptyQuery}>&quot;{query}&quot;</span>.
                </p>
            </Command.Empty>
            <Fragment key={made.times}>{children}</Fragment>
        </Command.List>
    );
}

export interface CommandMenuGroupProps {
    /** Title Case, one or two words. */
    heading?: ReactNode;
    children?: ReactNode;
}

export function CommandMenuGroup({ heading, children }: CommandMenuGroupProps) {
    return (
        <Command.Group className={styles.group} heading={heading}>
            {children}
        </Command.Group>
    );
}

export interface CommandMenuItemProps
    extends Omit<ComponentPropsWithoutRef<typeof Command.Item>, 'onSelect' | 'prefix' | 'value'> {
    /** Called when the item is picked, by click or with Enter. */
    callback: (value: string) => void;
    /** Closes the menu after `callback`. Default `true`. */
    closeOnCallback?: boolean;
    /** Sits in a 20px box before the text. */
    prefix?: ReactNode;
    /** Pushed to the end of the row. */
    suffix?: ReactNode;
    /**
     * What the search looks at. Default: all the text in the item. An item with a component in it
     * that comes in while something is typed is not found without one.
     */
    value?: string | string[];
}

/** What an item reads, or `undefined` when a component in it decides that. */
const textOf = (node: ReactNode): string | undefined => {
    if (node == null || typeof node === 'boolean') return '';
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) {
        const texts = node.map(textOf);
        return texts.includes(undefined) ? undefined : texts.join('');
    }
    if (!isValidElement<{ children?: ReactNode }>(node)) return undefined;
    return typeof node.type === 'string' || node.type === Fragment ? textOf(node.props.children) : undefined;
};

export function CommandMenuItem({
    callback,
    closeOnCallback = true,
    prefix,
    suffix,
    value,
    className,
    children,
    ...props
}: CommandMenuItemProps) {
    const { setOpen } = useContext(MenuContext);
    return (
        <Command.Item
            {...props}
            className={cn(styles.item, className)}
            onSelect={(picked) => {
                callback(picked);
                if (closeOnCallback) setOpen(false);
            }}
            // Without a value cmdk reads the text off the page, where an item that comes in while
            // something else is typed has never been: it would not be found.
            value={Array.isArray(value) ? value.join(' ') : (value ?? textOf([children, suffix]))}
        >
            {prefix ? <div className={styles.itemPrefix}>{prefix}</div> : null}
            {children}
            {suffix ? <div className={styles.itemSuffix}>{suffix}</div> : null}
        </Command.Item>
    );
}

/** A line between items. It goes away while something is typed. */
export function CommandMenuDivider() {
    return <Command.Separator className={styles.divider} />;
}

export const CommandMenu = Object.assign(CommandMenuRoot, {
    Input: CommandMenuInput,
    List: CommandMenuList,
    Group: CommandMenuGroup,
    Item: CommandMenuItem,
    Divider: CommandMenuDivider,
});
