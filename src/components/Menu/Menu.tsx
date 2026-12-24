'use client';

import {
    Children,
    createContext,
    forwardRef,
    isValidElement,
    useCallback,
    useContext,
    useEffect,
    useId,
    useMemo,
    useRef,
    useState,
    type AnchorHTMLAttributes,
    type CSSProperties,
    type ElementType,
    type HTMLAttributes,
    type KeyboardEvent as ReactKeyboardEvent,
    type ReactNode,
    type Ref,
    type RefObject,
} from 'react';
import { Drawer as BaseDrawer } from '@base-ui/react';
import { Portal } from '@radix-ui/react-portal';
import { mergeRefs, useInteractOutside } from 'react-aria';
import { ChevronDown, LockClosed } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { DialogContext } from '../../utils/dialog-context';
import { usePhase } from '../../utils/phase';
import { useIsMobile } from '../../utils/use-is-mobile';
import { useLayoutEffect } from '../../utils/use-layout-effect';
import { Button, type ButtonProps } from '../Button';
import { Drawer } from '../Drawer';
import { Link } from '../Link';
import { usePopper, type MenuPosition } from './use-popper';
import styles from './Menu.module.css';

/*
 * Port of production's Menu, read from the live bundle of vercel.com/geist/menu on 24 Dec 2026
 * (modules 167024, 87825, 75383 and 524321; the small parts are in the page's own chunk).
 */

/* ------------------------------------------------------------------ */
/*  Context                                                            */
/* ------------------------------------------------------------------ */

/** What closed the menu: a key, or a mouse, a pen or a finger. */
export type MenuCloseReason = 'keyboard' | 'pointer';

interface MenuContextValue {
    open: boolean;
    setOpen: (open: boolean) => void;
    close: (reason: MenuCloseReason) => void;
    afterSelect: (reason: MenuCloseReason) => void;
    /** id of the item that the pointer or the arrow keys are on. */
    selected: string | null;
    select: (id: string | null) => void;
    unselect: (id: string) => void;
    selectFirst: () => void;
    handleKey: (event: ReactKeyboardEvent<HTMLUListElement>) => void;
    /** What typing looks for, by the id of the item. */
    texts: Map<string, string>;
    menuId: string;
    buttonId: string;
    position: MenuPosition;
    buttonRef: RefObject<HTMLButtonElement | null>;
    listRef: RefObject<HTMLUListElement | null>;
}

const MenuContext = createContext<MenuContextValue | null>(null);

function useMenuContext(component: string): MenuContextValue {
    const context = useContext(MenuContext);
    if (!context) throw new Error(`${component} must be used within a <MenuContainer>.`);
    return context;
}

/* ------------------------------------------------------------------ */
/*  MenuContainer                                                      */
/* ------------------------------------------------------------------ */

export interface MenuContainerProps {
    /** Side of the trigger the menu opens on. Without room there it takes another. @default 'bottom-start' */
    position?: MenuPosition;
    /** id of the menu. The trigger gets the same with `-button` behind it. */
    id?: string;
    /** Opens the menu right away, provided the trigger is on display. */
    defaultOpen?: boolean;
    /** `false` keeps the menu open after an item was used. @default true */
    closeOnSelect?: boolean;
    /** The arrow keys go on at the other end of the list. */
    rotate?: boolean;
    /** Typing goes to the first item that starts with it. @default true */
    enableTypeahead?: boolean;
    /** A click beside the menu leaves it open. */
    disableInteractOutside?: boolean;
    /** Opens the menu under the mouse as well. */
    hoverMode?: boolean;
    /** How long the menu stays once the mouse has left it in `hoverMode`, in ms. @default 150 */
    hoverCloseDelay?: number;
    onClose?: (reason: MenuCloseReason) => void;
    /** Escape was pressed. `event.preventDefault()` keeps the menu open. */
    onEscapePressed?: (
        event: ReactKeyboardEvent<HTMLUListElement>,
        listRef: RefObject<HTMLUListElement | null>,
    ) => void;
    children?: ReactNode;
}

const isField = (target: EventTarget) =>
    target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

const isDisplayed = (element: Element | null): boolean =>
    !element || (getComputedStyle(element).display !== 'none' && isDisplayed(element.parentElement));

/** Ties a `MenuButton` to its `Menu`. It has no element of its own. */
function MenuContainer({
    children,
    id,
    position = 'bottom-start',
    defaultOpen = false,
    closeOnSelect = true,
    rotate = false,
    enableTypeahead = true,
    disableInteractOutside = false,
    hoverMode = false,
    hoverCloseDelay = 150,
    onClose,
    onEscapePressed,
}: MenuContainerProps) {
    const reactId = useId();
    const menuId = id ?? `menu-${reactId}`;
    const buttonId = id ? `${id}-button` : `menu-button-${reactId}`;
    const buttonRef = useRef<HTMLButtonElement | null>(null);
    const listRef = useRef<HTMLUListElement | null>(null);
    const isMobile = useIsMobile();
    const [open, setOpen] = useState(false);
    const [selected, select] = useState<string | null>(null);
    const [texts] = useState(() => new Map<string, string>());

    const typed = useRef('');
    const typedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    useEffect(() => {
        if (defaultOpen && buttonRef.current && isDisplayed(buttonRef.current)) setOpen(true);
        return () => {
            clearTimeout(typedTimer.current);
            clearTimeout(hoverTimer.current);
        };
        // No dependencies: a default counts once.
    }, []);

    useEffect(() => {
        if (!open) select(null);
    }, [open]);

    const close = useCallback(
        (reason: MenuCloseReason) => {
            setOpen(false);
            if (reason === 'keyboard') requestAnimationFrame(() => buttonRef.current?.focus());
            onClose?.(reason);
        },
        [onClose],
    );

    useInteractOutside({
        ref: listRef,
        // The Drawer has an outside of its own.
        isDisabled: disableInteractOutside || !open || isMobile,
        onInteractOutside: (event) => {
            if (!buttonRef.current?.contains(event.target as Node)) close('pointer');
        },
    });

    const value = useMemo<MenuContextValue>(() => {
        const getItems = () =>
            Array.from(listRef.current?.querySelectorAll<HTMLElement>('[data-descendant]') ?? [], (element) => ({
                element,
                id: element.id,
                isDisabled: element.getAttribute('aria-disabled') === 'true',
            }));

        /* Production scrolls for the arrow keys only and leaves what Home, End or typing find out of sight. */
        const goTo = (item?: { element: HTMLElement; id: string }) => {
            if (!item) return;
            // Not in jsdom, where a page may be tested.
            item.element.scrollIntoView?.({ block: 'nearest' });
            select(item.id);
        };

        const move = (step: number) => {
            const items = getItems();
            const from = items.findIndex((item) => item.id === selected);
            if (from < 0 && step < 0) {
                goTo(items[rotate ? items.length - 1 : 0]);
                return;
            }
            const before = items.slice(0, Math.max(from, 0));
            const after = items.slice(from + 1);
            const ahead = step > 0 ? after : before.reverse();
            const behind = step > 0 ? before : after.reverse();
            goTo((rotate ? [...ahead, ...behind] : ahead).find((item) => !item.isDisabled));
        };

        const search = (character: string) => {
            typed.current += character.toLowerCase();
            clearTimeout(typedTimer.current);
            typedTimer.current = setTimeout(() => {
                typed.current = '';
            }, 1000);
            goTo(
                getItems().find(
                    (item) => !item.isDisabled && texts.get(item.id)?.toLowerCase().startsWith(typed.current),
                ),
            );
        };

        const handleKey = (event: ReactKeyboardEvent<HTMLUListElement>) => {
            const { key } = event;
            // Belongs to a word that is being put together in a field, in Japanese for example.
            if (event.keyCode === 229) return;
            if (key === 'Escape') {
                // Only the menu closes, and not the Drawer or the Modal it is in.
                event.stopPropagation();
                const wasPrevented = event.defaultPrevented;
                onEscapePressed?.(event, listRef);
                if (wasPrevented || !event.defaultPrevented) close('keyboard');
                return;
            }
            /* Production also takes these keys away from a field in the menu, where Space then uses an item. */
            if (isField(event.target) && !/^(ArrowUp|ArrowDown|Enter|Tab)$/.test(key)) return;

            const items = getItems();
            if (/^(Arrow\w+|Home|End|Tab| )$/.test(key)) event.preventDefault();
            if (key === 'ArrowDown' || key === 'ArrowRight') move(1);
            else if (key === 'ArrowUp' || key === 'ArrowLeft') move(-1);
            else if (key === 'Home') goTo(items[0]);
            else if (key === 'End') goTo(items[items.length - 1]);
            else if (key === 'Backspace') typed.current = '';
            else if (key === 'Enter' || key === ' ') {
                const item = items.find((candidate) => candidate.id === selected);
                if (!item?.isDisabled) item?.element.click();
            } else if (key.length === 1) {
                const field = listRef.current?.querySelector('input');
                if (field) field.focus();
                else if (enableTypeahead) search(key);
            }
        };

        return {
            open,
            setOpen,
            close,
            afterSelect: (reason) => {
                if (closeOnSelect) close(reason);
            },
            selected,
            select,
            unselect: (item) => select((current) => (current === item ? null : current)),
            selectFirst: () => select(getItems().find((item) => !item.isDisabled)?.id ?? null),
            handleKey,
            texts,
            menuId,
            buttonId,
            position,
            buttonRef,
            listRef,
        };
    }, [open, selected, close, closeOnSelect, rotate, enableTypeahead, onEscapePressed, texts, menuId, buttonId, position]);

    return (
        <MenuContext.Provider value={value}>
            {hoverMode ? (
                <div
                    /* Not for a finger: a tap on the trigger would open the menu and close it again, as in production. */
                    onPointerEnter={(event) => {
                        if (event.pointerType === 'touch') return;
                        clearTimeout(hoverTimer.current);
                        setOpen(true);
                    }}
                    onPointerLeave={(event) => {
                        if (event.pointerType === 'touch') return;
                        hoverTimer.current = setTimeout(() => setOpen(false), hoverCloseDelay);
                    }}
                    role="presentation"
                    style={{ display: 'contents' }}
                >
                    {children}
                </div>
            ) : (
                children
            )}
        </MenuContext.Provider>
    );
}
MenuContainer.displayName = 'MenuContainer';

/* ------------------------------------------------------------------ */
/*  MenuButton                                                         */
/* ------------------------------------------------------------------ */

export interface MenuButtonProps extends ButtonProps {
    /** Puts an arrow at the end that turns while the menu is open. */
    showChevron?: boolean;
    /** `unstyled` leaves only the content, for example an Avatar. */
    type?: 'unstyled';
}

const hasText = (node: ReactNode): boolean =>
    Children.toArray(node).some(
        (child) => !isValidElement<{ children?: ReactNode }>(child) || hasText(child.props.children),
    );

/** Opens the menu. A `Button` with all of its props. */
const MenuButton = forwardRef<HTMLButtonElement, MenuButtonProps>(
    (
        {
            children,
            className,
            id,
            type,
            variant = 'default',
            showChevron = false,
            align = 'center',
            svgOnly = typeof Children.toArray(children)[0] !== 'string',
            // Production leaves it at `submit`, so opening the menu also sends the form around it.
            typeName = 'button',
            onClick,
            onPointerDown,
            onKeyDown,
            ...rest
        },
        ref,
    ) => {
        const { open, setOpen, close, select, selectFirst, menuId, buttonId, buttonRef } = useMenuContext('MenuButton');
        const setRef = useMemo(() => mergeRefs(ref, buttonRef), [ref, buttonRef]);
        const pointerType = useRef('');
        const look = type ?? variant;

        return (
            <Button
                /* Production calls every trigger that starts with an element "Menu", over the text in it. */
                aria-label={hasText(children) ? undefined : 'Menu'}
                {...rest}
                ref={setRef}
                align={showChevron ? 'flex-grow' : align}
                aria-controls={menuId}
                aria-expanded={open}
                aria-haspopup
                className={cn(
                    showChevron && styles.withChevron,
                    look === 'secondary' && styles.secondary,
                    look === 'unstyled' && styles.unstyled,
                    svgOnly && open && (look === 'default' ? styles.open : styles.openOther),
                    className,
                )}
                data-is-open={open}
                data-oxobz-menu-button=""
                id={id ?? buttonId}
                /* A mouse opens and closes the menu on the way down, everything else with the click. */
                onPointerDown={(event) => {
                    onPointerDown?.(event);
                    pointerType.current = event.pointerType;
                    if (event.pointerType !== 'mouse' || event.button !== 0 || event.currentTarget.disabled) return;
                    onClick?.(event);
                    if (event.defaultPrevented) return;
                    select(null);
                    if (open) close('pointer');
                    else setOpen(true);
                }}
                onClick={(event) => {
                    if (event.detail > 0 && pointerType.current === 'mouse') return;
                    onClick?.(event);
                    if (event.defaultPrevented) return;
                    if (open) close(event.detail > 0 ? 'pointer' : 'keyboard');
                    else setOpen(true);
                }}
                /* On the way down to the Button, which would answer the release of the key with a click. */
                onKeyDownCapture={(event) => {
                    onKeyDown?.(event);
                    if (event.defaultPrevented || !/^(ArrowDown|ArrowUp|Enter| )$/.test(event.key)) return;
                    event.preventDefault();
                    event.stopPropagation();
                    setOpen(true);
                    selectFirst();
                }}
                svgOnly={svgOnly}
                typeName={typeName}
                variant={look}
            >
                <span className={styles.label}>
                    {children}
                    {showChevron ? (
                        <span className={styles.chevron} data-open={open}>
                            <ChevronDown className={cn(styles.chevronIcon, open && styles.chevronOpen)} />
                        </span>
                    ) : null}
                </span>
            </Button>
        );
    },
);
MenuButton.displayName = 'MenuButton';

/* ------------------------------------------------------------------ */
/*  Menu                                                               */
/* ------------------------------------------------------------------ */

export interface MenuProps extends Omit<HTMLAttributes<HTMLUListElement>, 'children' | 'id'> {
    /** Width on screens wider than a phone. A number is pixels. @default 150 */
    width?: CSSProperties['width'];
    /** Longer lists scroll. A number is pixels. */
    height?: CSSProperties['maxHeight'];
    /** `loose` leaves 32px around the items. */
    variant?: 'loose';
    /** Element to render the menu into, instead of `<body>` or the modal Sheet around it. */
    containerRef?: RefObject<HTMLElement | null>;
    /** Class for the element that holds the menu in its place. */
    portalClassName?: string;
    /** Class for the drawer that holds the menu on a phone. */
    mobileContainerClassName?: string;
    children?: ReactNode;
}

/** The list of items: beside its trigger or, on a phone, in a drawer. */
const MenuList = forwardRef<HTMLUListElement, MenuProps>(
    (
        {
            width = 150,
            height,
            variant,
            containerRef,
            portalClassName,
            mobileContainerClassName,
            className,
            style,
            children,
            ...rest
        },
        ref,
    ) => {
        const { open, close, selected, handleKey, menuId, position, buttonRef, listRef } = useMenuContext('Menu');
        const isMobile = useIsMobile();
        // A modal Sheet takes neither clicks nor the focus in the rest of the page.
        const sheet = useContext(DialogContext)?.portalContainer?.current;
        const container = containerRef?.current ?? sheet;
        const { phase, mounted, ref: phaseRef } = usePhase({ show: open, enter: 'instant', exitDuration: 400 });
        const [popper, setPopper] = useState<HTMLDivElement | null>(null);
        const spot = usePopper(open ? buttonRef.current : null, popper, position);
        const setPopperRef = useMemo(() => mergeRefs<HTMLDivElement>(phaseRef, setPopper), [phaseRef]);
        const setListRef = useMemo(() => mergeRefs(ref, listRef), [ref, listRef]);

        /*
         * Only once the list is in the page. Production does not wait for that. A menu opened with
         * Enter there leaves the focus on the trigger, where neither Escape nor the second arrow key work.
         */
        const isInPage = open && (isMobile || mounted);
        useEffect(() => {
            if (!isInPage) return undefined;
            const frame = requestAnimationFrame(() => listRef.current?.focus({ preventScroll: true }));
            return () => cancelAnimationFrame(frame);
        }, [isInPage, listRef]);

        const list = (
            <ul
                aria-labelledby={buttonRef.current?.id}
                {...rest}
                ref={setListRef}
                /* Production has none, and a screen reader never hears where the arrow keys are. */
                aria-activedescendant={selected ?? undefined}
                className={cn(
                    styles.menu,
                    variant === 'loose' && styles.loose,
                    isMobile && styles.inDrawer,
                    className,
                )}
                data-oxobz-menu=""
                data-version="v1"
                id={menuId}
                onKeyDown={(event) => {
                    rest.onKeyDown?.(event);
                    handleKey(event);
                }}
                role="menu"
                style={{ width, maxHeight: height, ...style }}
                tabIndex={-1}
            >
                {children}
            </ul>
        );

        if (isMobile) {
            return (
                <Drawer
                    className={mobileContainerClassName}
                    container={container}
                    onDismiss={() => close('pointer')}
                    show={open}
                >
                    <BaseDrawer.Title className="oxobz-sr-only">Menu</BaseDrawer.Title>
                    {list}
                </Drawer>
            );
        }

        return (
            <Portal container={container}>
                {mounted ? (
                    <div
                        ref={setPopperRef}
                        className={cn(styles.popper, portalClassName)}
                        data-phase={phase}
                        data-popper-escaped={spot.isAway}
                        data-popper-placement={spot.placement}
                        data-popper-reference-hidden={spot.isTriggerHidden}
                        style={spot.style}
                    >
                        {list}
                    </div>
                ) : null}
            </Portal>
        );
    },
);
MenuList.displayName = 'Menu';

/* ------------------------------------------------------------------ */
/*  Items                                                              */
/* ------------------------------------------------------------------ */

export interface MenuItemProps extends Omit<AnchorHTMLAttributes<HTMLElement>, 'prefix' | 'type'> {
    /** Greys the item out and takes its action away. */
    disabled?: boolean;
    /** `error` is for an action that destroys something. */
    type?: 'error';
    /** Icon before the text. */
    prefix?: ReactNode;
    /** Icon at the end of the row. */
    suffix?: ReactNode;
    /** What typing finds the item by. By default its text, when that is a plain string. */
    value?: string;
    /** Makes the item a link. An address outside the site opens in a new tab. */
    href?: string;
    /** Opens the link in a new tab and puts an arrow after it. */
    external?: boolean;
    /** Component for the link, for example a router's. @default Link */
    LinkComponent?: ElementType;
}

interface RowProps extends MenuItemProps {
    name: string;
    isLink?: boolean;
    rowRef?: Ref<HTMLLIElement>;
    linkRef?: Ref<HTMLAnchorElement>;
}

function Row({
    name,
    href,
    isLink = Boolean(href),
    external,
    LinkComponent = Link,
    rowRef,
    linkRef,
    id,
    disabled,
    type,
    prefix,
    suffix,
    value,
    className,
    style,
    onClick,
    onPointerMove,
    onPointerLeave,
    children,
    ...rest
}: RowProps) {
    const { selected, select, unselect, afterSelect, texts } = useMenuContext(name);
    const reactId = useId();
    const itemId = id ?? `menu-item-${reactId}`;
    const labelId = `${itemId}-label`;
    const isText = typeof children === 'string';

    const text = value ?? (isText ? children : undefined);
    useLayoutEffect(() => {
        if (text === undefined) return undefined;
        texts.set(itemId, text);
        return () => {
            texts.delete(itemId);
        };
    }, [texts, itemId, text]);

    const props: HTMLAttributes<HTMLElement> & { [key: `data-${string}`]: string | undefined } = {
        role: 'menuitem',
        ...rest,
        id: itemId,
        'aria-disabled': disabled || undefined,
        'aria-labelledby': isText ? labelId : undefined,
        className: cn(styles.item, type === 'error' && styles.error, className),
        'data-descendant': itemId,
        'data-oxobz-menu-item': '',
        'data-selected': selected === itemId ? '' : undefined,
        onClick: (event) => {
            if (disabled) {
                event.preventDefault();
                return;
            }
            onClick?.(event);
            // No press of a pointer: Enter, Space or a screen reader.
            if (!event.isDefaultPrevented()) afterSelect(event.detail === 0 ? 'keyboard' : 'pointer');
        },
        onPointerMove: (event) => {
            onPointerMove?.(event);
            if (!disabled) select(itemId);
        },
        onPointerLeave: (event) => {
            onPointerLeave?.(event);
            unselect(itemId);
        },
        style: { ...style, '--oxobz-icon-size': '18px' } as CSSProperties,
        tabIndex: -1,
        children: (
            <>
                {prefix ? (
                    <span aria-hidden="true" className={styles.prefix}>
                        {prefix}
                    </span>
                ) : null}
                {isText ? (
                    <span className={styles.text} id={labelId}>
                        {children}
                    </span>
                ) : (
                    children
                )}
                {suffix ? (
                    <span aria-hidden="true" className={styles.suffix}>
                        {suffix}
                    </span>
                ) : null}
            </>
        ),
    };

    if (!isLink) return <li {...props} ref={rowRef} />;
    return (
        <li ref={rowRef} data-oxobz-menu-item="" data-oxobz-menu-link="" role="none">
            <LinkComponent {...props} ref={linkRef} external={external} href={href} />
        </li>
    );
}

/** One action. With `href` it is a link. */
const MenuItem = forwardRef<HTMLLIElement, MenuItemProps>((props, ref) => (
    <Row {...props} name="MenuItem" rowRef={ref} />
));
MenuItem.displayName = 'MenuItem';

export interface MenuItemLockedProps extends MenuItemProps {}

/** An action the visitor has no permission for: disabled, with a lock at the end. */
const MenuItemLocked = forwardRef<HTMLLIElement, MenuItemLockedProps>((props, ref) => (
    <Row disabled suffix={<LockClosed color="gray-700" />} {...props} name="MenuItemLocked" rowRef={ref} />
));
MenuItemLocked.displayName = 'MenuItemLocked';

export interface MenuLinkProps extends MenuItemProps {}

/** A link among the actions. The ref is that of the link. */
const MenuLink = forwardRef<HTMLAnchorElement, MenuLinkProps>((props, ref) => (
    <Row {...props} isLink linkRef={ref} name="MenuLink" />
));
MenuLink.displayName = 'MenuLink';

/* ------------------------------------------------------------------ */
/*  Section and divider                                                */
/* ------------------------------------------------------------------ */

export interface MenuSectionProps extends HTMLAttributes<HTMLLIElement> {
    /** Heading of the items, one or two words. */
    title?: string;
    children?: ReactNode;
}

/** Items that belong together, under a heading. */
const MenuSection = forwardRef<HTMLLIElement, MenuSectionProps>(({ title, children, ...rest }, ref) => {
    const titleId = `menu-section-${useId()}`;
    return (
        <li {...rest} ref={ref} data-oxobz-menu-section="" role="presentation">
            {title ? (
                <span aria-hidden="true" className={cn('text-label-14', styles.title)} id={titleId}>
                    {title}
                </span>
            ) : null}
            <ul aria-labelledby={title ? titleId : undefined} className={styles.sectionList} role="group">
                {children}
            </ul>
        </li>
    );
});
MenuSection.displayName = 'MenuSection';

export interface MenuDividerProps extends HTMLAttributes<HTMLLIElement> {}

/** A line between two groups of items. */
const MenuDivider = forwardRef<HTMLLIElement, MenuDividerProps>(({ className, ...rest }, ref) => (
    <li {...rest} ref={ref} className={cn(styles.divider, className)} data-oxobz-menu-divider="" role="separator" />
));
MenuDivider.displayName = 'MenuDivider';

const Menu = Object.assign(MenuList, {
    Container: MenuContainer,
    Button: MenuButton,
    Item: MenuItem,
    ItemLocked: MenuItemLocked,
    Link: MenuLink,
    Section: MenuSection,
    Divider: MenuDivider,
});

export {
    Menu,
    MenuContainer,
    MenuButton,
    MenuItem,
    MenuItemLocked,
    MenuLink,
    MenuSection,
    MenuDivider,
    type MenuPosition,
};
