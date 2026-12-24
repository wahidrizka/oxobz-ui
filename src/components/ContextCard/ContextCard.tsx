'use client';

import {
    createContext,
    forwardRef,
    startTransition,
    useCallback,
    useContext,
    useEffect,
    useId,
    useMemo,
    useRef,
    useState,
    type FocusEvent,
    type HTMLAttributes,
    type KeyboardEvent,
    type MouseEvent,
    type ReactElement,
    type ReactNode,
    type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';
import { cn } from '../../utils/cn';
import styles from './ContextCard.module.css';

export type ContextCardSide = 'top' | 'right' | 'bottom' | 'left';
export type ContextCardAlign = 'start' | 'center' | 'end';

interface Placement {
    /** Top left corner of the card in the window. */
    origin: { x: number; y: number };
    contentSize: { width: number; height: number };
    /** Where the card ended up, which is another side when there was no room. */
    side: ContextCardSide;
    /** From the middle of the card's edge to the middle of the trigger. */
    arrowOffset: { x: number; y: number };
}

interface ShownCard extends Placement {
    id: string;
}

interface ContextCardContextValue {
    /** Triggers put their content in here. */
    portalRef: RefObject<HTMLDivElement | null> | null;
    /** The trigger that asked for the card last. */
    activeId: RefObject<string | null> | null;
    setActiveId: (id: string | null) => void;
    displayedId: string | null;
    showCard: (card: ShownCard | null) => void;
    isCardVisible: boolean;
    onPortalReady: (listener: () => void) => () => void;
}

const ContextCardContext = createContext<ContextCardContextValue>({
    portalRef: null,
    activeId: null,
    setActiveId: () => {},
    displayedId: null,
    showCard: () => {},
    isCardVisible: false,
    onPortalReady: () => () => {},
});

const EDGE = 8;
const HALF_TIP = 7;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

function place(
    trigger: HTMLElement,
    content: HTMLElement,
    wanted: { side: ContextCardSide; align: ContextCardAlign; sideOffset: number; alignOffset: number },
    turnedTo?: ContextCardSide,
): Placement {
    const { align, sideOffset, alignOffset } = wanted;
    const side = turnedTo ?? wanted.side;
    const isAboveOrBelow = side === 'top' || side === 'bottom';
    const from = trigger.getBoundingClientRect();
    const card = content.getBoundingClientRect();
    content.style.width = 'max-content';
    content.style.position = 'absolute';
    const contentSize = { width: Math.max(card.width, content.offsetWidth), height: card.height };

    let x = from.left + from.width / 2 - contentSize.width / 2 + alignOffset;
    let y = from.top + from.height / 2 - contentSize.height / 2 + alignOffset;
    if (align === 'start') {
        x = from.left + alignOffset;
        y = from.top + alignOffset;
    } else if (align === 'end') {
        x = from.right - card.width + alignOffset;
        y = from.bottom - card.height + alignOffset;
    }
    const origin = {
        top: { x, y: from.top - card.height - sideOffset },
        right: { x: from.right + sideOffset, y },
        bottom: { x, y: from.bottom + sideOffset },
        left: { x: from.left - card.width - sideOffset, y },
    }[side];

    const { clientWidth, clientHeight } = document.documentElement;
    if (!turnedTo) {
        const turn = (to: ContextCardSide) => place(trigger, content, wanted, to);
        const below = clientHeight - from.bottom;
        const beside = clientWidth - from.right;
        const pastLeft = origin.x < 0;
        const pastRight = origin.x + card.width > clientWidth;
        const pastTop = origin.y < 0;
        const pastBottom = origin.y + card.height > clientHeight;
        if (side === 'top' && pastTop && below > from.top) return turn('bottom');
        if (side === 'bottom' && pastBottom && from.top > below) return turn('top');
        if (side === 'right' && pastRight && from.left > beside) return turn('left');
        if (side === 'left' && pastLeft && beside > from.left) return turn('right');
        if (isAboveOrBelow && pastLeft && beside > card.width) return turn('right');
        if (isAboveOrBelow && pastRight && from.left > card.width) return turn('left');
        if (!isAboveOrBelow && pastTop && below > card.height) return turn('bottom');
        if (!isAboveOrBelow && pastBottom && from.top > card.height) return turn('top');
    }

    if (isAboveOrBelow) origin.x = clamp(origin.x, EDGE, clientWidth - contentSize.width - EDGE);
    origin.y = clamp(origin.y, EDGE, clientHeight - contentSize.height - EDGE);

    const arrowOffset = {
        x: from.left + from.width / 2 - (origin.x + contentSize.width / 2),
        y: from.top + from.height / 2 - (origin.y + contentSize.height / 2),
    };
    if (isAboveOrBelow) {
        const reach = contentSize.width / 2 - HALF_TIP;
        arrowOffset.x = clamp(arrowOffset.x, -reach, reach);
    } else {
        const reach = contentSize.height / 2 - HALF_TIP;
        arrowOffset.y = clamp(arrowOffset.y, -reach, reach);
    }
    return { origin, contentSize, side, arrowOffset };
}

function usePrevious<Value>(value: Value): Value | null {
    const previous = useRef<Value | null>(null);
    useEffect(() => {
        previous.current = value;
    });
    return previous.current;
}

const NOWHERE = { x: 0, y: 0, width: 0, height: 0, side: 'top' as ContextCardSide, arrowOffset: { x: 0, y: 0 } };

/** The one card of the page. It slides from trigger to trigger when the next one is near. */
function Card({
    card,
    activeId,
    portalRef,
    portalTarget,
    visible,
    onReady,
}: {
    card: ShownCard | null;
    activeId: RefObject<string | null>;
    portalRef: RefObject<HTMLDivElement | null>;
    portalTarget: ContextCardProviderProps['portalTarget'];
    visible: boolean;
    onReady: () => void;
}) {
    const [isMounted, setIsMounted] = useState(false);
    useEffect(() => startTransition(() => setIsMounted(true)), []);

    const target = portalTarget && 'current' in portalTarget ? portalTarget.current : portalTarget;
    useEffect(() => {
        if (isMounted) onReady();
    }, [isMounted, onReady, target]);

    const box = useMemo(
        () =>
            card
                ? {
                      x: card.origin.x,
                      y: card.origin.y,
                      // One pixel of room on each side, so that a rounded width does not wrap the text.
                      width: card.contentSize.width + 2,
                      height: card.contentSize.height + 2,
                      side: card.side,
                      arrowOffset: card.arrowOffset,
                  }
                : NOWHERE,
        [card],
    );
    const last = usePrevious(box);
    const lastId = usePrevious(activeId.current);
    const distance = Math.hypot((last?.x ?? 0) - box.x, (last?.y ?? 0) - box.y);

    const [isScrolling, setIsScrolling] = useState(false);
    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const onScroll = () => {
            clearTimeout(timer);
            timer = setTimeout(() => setIsScrolling(false), 66);
            setIsScrolling(true);
        };
        document.addEventListener('scroll', onScroll, true);
        return () => {
            document.removeEventListener('scroll', onScroll, true);
            clearTimeout(timer);
        };
    }, []);

    if (!isMounted) return null;
    const jumps = distance > 150 || lastId === null || isScrolling;
    const isAboveOrBelow = box.side === 'top' || box.side === 'bottom';
    return createPortal(
        <div className={styles.layer}>
            <div className={styles.visibility} data-context-card-visibility style={{ opacity: visible ? 1 : 0 }}>
                <div
                    className={cn(styles.card, !jumps && styles.moves)}
                    data-context-card-root
                    data-skip-transition={jumps}
                    style={{ transform: `translate(${box.x}px,${box.y}px)`, width: box.width, height: box.height }}
                >
                    <div
                        className={cn(styles.tip, styles[box.side], !jumps && styles.moves)}
                        data-side={box.side}
                        data-skip-transition={jumps}
                        style={
                            isAboveOrBelow
                                ? { left: `calc(50% + ${box.arrowOffset.x}px)` }
                                : { top: `calc(50% + ${box.arrowOffset.y}px)` }
                        }
                    >
                        <svg fill="none" height="7" viewBox="0 0 14 7" width="14" xmlns="http://www.w3.org/2000/svg">
                            <g clipPath="url(#oxobz-context-card-tip)">
                                <path
                                    d="M15 -0.5V0.5H12.9834L12.8184 0.508789C12.4377 0.550822 12.0853 0.738056 11.8359 1.03418L8.53027 4.95996C7.73114 5.90893 6.26886 5.90892 5.46973 4.95996L2.16406 1.03418C1.87905 0.695733 1.45907 0.5 1.0166 0.5H-1V-0.5H15Z"
                                    fill="var(--ds-background-100)"
                                    style={{
                                        fill: 'var(--ds-background-100)',
                                        fillOpacity: 1,
                                        stroke: 'var(--context-card-tip-stroke)',
                                        strokeOpacity: 1,
                                    }}
                                />
                            </g>
                            <defs>
                                <clipPath id="oxobz-context-card-tip">
                                    <rect fill="white" height="7" style={{ fill: 'white', fillOpacity: 1 }} width="14" />
                                </clipPath>
                            </defs>
                        </svg>
                    </div>
                    <div ref={portalRef} />
                </div>
            </div>
        </div>,
        target ?? document.body,
    );
}

export interface ContextCardProviderProps {
    children?: ReactNode;
    /** Element, or a ref to one, that holds the card. @default document.body */
    portalTarget?: HTMLElement | RefObject<HTMLElement | null> | null;
}

/** Holds the one card that all `ContextCardTrigger`s of the page share. Put it around the app once. */
export function ContextCardProvider({ children, portalTarget }: ContextCardProviderProps) {
    const portalRef = useRef<HTMLDivElement>(null);
    const activeId = useRef<string | null>(null);
    const listeners = useRef(new Set<() => void>());
    const [card, setCard] = useState<ShownCard | null>(null);
    const [isCardVisible, setIsCardVisible] = useState(false);

    const setActiveId = useCallback((id: string | null) => {
        activeId.current = id;
        setIsCardVisible(id !== null);
    }, []);
    const showCard = useCallback((next: ShownCard | null) => {
        if (next === null || next.id === activeId.current) setCard(next);
    }, []);
    const onPortalReady = useCallback((listener: () => void) => {
        listeners.current.add(listener);
        return () => {
            listeners.current.delete(listener);
        };
    }, []);
    const onReady = useCallback(() => listeners.current.forEach((listener) => listener()), []);

    const displayedId = card?.id ?? null;
    const value = useMemo(
        () => ({ portalRef, activeId, setActiveId, displayedId, showCard, isCardVisible, onPortalReady }),
        [setActiveId, displayedId, showCard, isCardVisible, onPortalReady],
    );
    return (
        <ContextCardContext.Provider value={value}>
            {children}
            <Card
                activeId={activeId}
                card={card}
                onReady={onReady}
                portalRef={portalRef}
                portalTarget={portalTarget}
                visible={isCardVisible}
            />
        </ContextCardContext.Provider>
    );
}

const NO_SIZE = { width: 0, height: 0 };

/** The size of whatever element gets the ref, border included. */
function useSize() {
    const [size, setSize] = useState(NO_SIZE);
    const observer = useRef<ResizeObserver | null>(null);
    const ref = useCallback((element: HTMLElement | null) => {
        observer.current?.disconnect();
        observer.current = null;
        if (!element) return setSize(NO_SIZE);
        if (typeof ResizeObserver === 'undefined') return;
        observer.current = new ResizeObserver((entries) => {
            const [box] = entries[entries.length - 1].borderBoxSize;
            setSize((now) =>
                now.width === box.inlineSize && now.height === box.blockSize
                    ? now
                    : { width: box.inlineSize, height: box.blockSize },
            );
        });
        observer.current.observe(element, { box: 'border-box' });
    }, []);
    return [ref, size] as const;
}

export interface ContextCardTriggerProps extends Omit<HTMLAttributes<HTMLElement>, 'content'> {
    /** What the card shows. Without it there is no card. */
    content: ReactNode;
    /** Side of the trigger the card opens on. It turns when there is no room. @default 'right' */
    side?: ContextCardSide;
    /** Edge of the trigger the card lines up with. @default 'center' */
    align?: ContextCardAlign;
    /** Pixels between trigger and card. @default 16 */
    sideOffset?: number;
    /** Pixels to move the card along the side. @default 0 */
    alignOffset?: number;
    /** The pointer goes through the card: it closes when the trigger is left. */
    ignoreCardPointerEvents?: boolean;
    /** No space around the content. */
    noPadding?: boolean;
    /** Element, or a function that returns one, to use instead of the `<div>` around the children: `<span />` in a `<p>`. */
    render?: ReactElement | ((props: HTMLAttributes<HTMLElement>) => ReactElement);
    /** Keeps the card closed. */
    hide?: boolean;
    /** Milliseconds until the card opens. The next one opens at once. @default 150 */
    openDelayMs?: number;
    /** Milliseconds the card stays after the pointer has left. @default 250 */
    inactiveTimeoutMs?: number;
}

/** Opens a card with more about its children while the pointer or the focus is on them. Needs a `ContextCardProvider`. */
export const ContextCardTrigger = forwardRef<HTMLElement, ContextCardTriggerProps>(
    (
        {
            content,
            children,
            side = 'right',
            align = 'center',
            sideOffset = 16,
            alignOffset = 0,
            ignoreCardPointerEvents = false,
            noPadding,
            render,
            className,
            hide,
            inactiveTimeoutMs = 250,
            openDelayMs = 150,
            ...props
        },
        ref,
    ) => {
        const { portalRef, activeId, setActiveId, displayedId, showCard, isCardVisible, onPortalReady } =
            useContext(ContextCardContext);
        const id = useId();
        const triggerRef = useRef<HTMLElement>(null);
        const contentRef = useRef<HTMLDivElement>(null);
        const [measureRef, size] = useSize();
        const [isOver, setIsOver] = useState(false);
        // The content stays for a second, so that coming back does not build it again.
        const [isLingering, setIsLingering] = useState(false);
        const [, rerender] = useState(0);

        const hasCard = !hide && content != null && typeof content !== 'boolean';
        const isDisplayed = displayedId === id;

        const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
        const lingerTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
        const openTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
        const clearTimers = () => {
            clearTimeout(closeTimer.current);
            clearTimeout(lingerTimer.current);
            clearTimeout(openTimer.current);
        };
        const dismiss = () => {
            clearTimers();
            if (activeId?.current !== id) return;
            setActiveId(null);
            showCard(null);
        };
        const closeNow = () => {
            setIsOver(false);
            setIsLingering(false);
            dismiss();
        };
        const updatePlace = () => {
            if (!triggerRef.current || !contentRef.current) return;
            showCard({
                id,
                ...place(triggerRef.current, contentRef.current, { side, align, sideOffset, alignOffset }),
            });
        };
        const latest = useRef({ dismiss, closeNow, updatePlace });
        latest.current = { dismiss, closeNow, updatePlace };

        useEffect(() => () => latest.current.dismiss(), []);
        useEffect(() => {
            if (isOver || isLingering) return onPortalReady(() => rerender((times) => times + 1));
        }, [isOver, isLingering, onPortalReady]);

        const enter = () => {
            clearTimers();
            setIsOver(true);
        };
        const leave = () => {
            clearTimeout(closeTimer.current);
            clearTimeout(lingerTimer.current);
            setIsOver(false);
            setIsLingering(true);
            closeTimer.current = setTimeout(() => {
                if (activeId?.current === id) setActiveId(null);
            }, inactiveTimeoutMs);
            lingerTimer.current = setTimeout(() => setIsLingering(false), 1000);
        };

        useEffect(() => {
            if (!hasCard || !isOver || size.width === 0 || size.height === 0) return;
            openTimer.current = setTimeout(
                () => {
                    setActiveId(id);
                    latest.current.updatePlace();
                },
                isCardVisible ? 0 : openDelayMs,
            );
            return () => clearTimeout(openTimer.current);
            // Whether another card is open and the delay count when the pointer arrives.
        }, [hasCard, isOver, size]);

        useEffect(() => {
            const follow = () => latest.current.updatePlace();
            document.addEventListener('scroll', follow, true);
            window.addEventListener('resize', follow);
            return () => {
                document.removeEventListener('scroll', follow, true);
                window.removeEventListener('resize', follow);
            };
        }, []);

        useEffect(() => {
            if (!hasCard) latest.current.closeNow();
        }, [hasCard]);

        const trigger = useRender({
            defaultTagName: 'div',
            render,
            ref: [ref, triggerRef],
            props: mergeProps<'div'>(
                {
                    className: cn(styles.trigger, className),
                    onMouseEnter: enter,
                    onMouseLeave: leave,
                    // A link takes the visitor elsewhere: the card goes.
                    onClick: (event: MouseEvent) => {
                        if (event.target instanceof HTMLElement && event.target.closest('a[href]')) leave();
                    },
                    // Geist's page promises the card to the keyboard as well, but production has it for the pointer only.
                    onFocus: (event: FocusEvent) => {
                        if (event.target.matches(':focus-visible')) enter();
                    },
                    onBlur: () => {
                        const isPointed = [triggerRef, contentRef].some(({ current }) => current?.matches(':hover'));
                        if (!isPointed) leave();
                    },
                    onKeyDown: (event: KeyboardEvent) => {
                        if (event.key === 'Escape') closeNow();
                    },
                    children,
                },
                props,
            ),
        });

        return (
            <>
                {trigger}
                {portalRef?.current && (isOver || isLingering)
                    ? createPortal(
                          <div
                              className={cn(styles.content, noPadding && styles.unpadded)}
                              onMouseEnter={enter}
                              onMouseLeave={leave}
                              ref={contentRef}
                              style={{
                                  pointerEvents:
                                      isCardVisible && isDisplayed && !ignoreCardPointerEvents ? 'all' : 'none',
                              }}
                          >
                              <div
                                  className={styles.measured}
                                  ref={measureRef}
                                  style={{ visibility: isDisplayed ? 'visible' : 'hidden' }}
                              >
                                  {content}
                              </div>
                          </div>,
                          portalRef.current,
                          id,
                      )
                    : null}
            </>
        );
    },
);

ContextCardTrigger.displayName = 'ContextCardTrigger';
