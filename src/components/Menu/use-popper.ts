import { useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import { useLayoutEffect } from '../../utils/use-layout-effect';

/*
 * What production's Menu gets out of Popper 2 (react-popper, in the live module 167024): an
 * offset of 10px, the flip to a side with room and the push back into the window. Written out
 * for this one use, down to Popper's rounding, instead of a dependency.
 */

type Side = 'top' | 'bottom' | 'left' | 'right';
type Align = 'start' | 'end';

/** The side of the trigger the menu opens on, and the edge of the trigger it lines up with. */
export type MenuPosition = Side | `${Side}-${Align}`;

interface Point {
    x: number;
    y: number;
}

interface Size {
    width: number;
    height: number;
}

type Box = Point & Size;

interface Spot {
    /** Where the menu ended up, for `data-popper-placement`. */
    placement?: MenuPosition;
    style: CSSProperties;
    /** The trigger has been scrolled out of sight. */
    isTriggerHidden: boolean;
    /** The menu is out of the area the trigger is visible in. */
    isAway: boolean;
}

const GAP = 10;

/** What a menu without room keeps from the edge of the window. Its `max-height` leaves as much. */
const EDGE = 8;

const OPPOSITE: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

const parse = (position: MenuPosition) => position.split('-') as [Side, Align?];
const isVertical = (side: Side) => side === 'top' || side === 'bottom';

function pointFor(trigger: Box, menu: Size, position: MenuPosition): Point {
    const [side, align] = parse(position);
    const point = {
        x: trigger.x + trigger.width / 2 - menu.width / 2,
        y: trigger.y + trigger.height / 2 - menu.height / 2,
    };
    if (side === 'top') point.y = trigger.y - menu.height - GAP;
    if (side === 'bottom') point.y = trigger.y + trigger.height + GAP;
    if (side === 'left') point.x = trigger.x - menu.width - GAP;
    if (side === 'right') point.x = trigger.x + trigger.width + GAP;
    if (align) {
        const [axis, length] = isVertical(side) ? (['x', 'width'] as const) : (['y', 'height'] as const);
        const half = trigger[length] / 2 - menu[length] / 2;
        point[axis] = Math.floor(point[axis]) + (align === 'start' ? -Math.floor(half) : Math.ceil(half));
    }
    return point;
}

/** How far a box sticks out of the visible area on each side. Below zero there is room left. */
const overflowOf = (box: Box, area: Box): Record<Side, number> => ({
    top: area.y - box.y,
    bottom: box.y + box.height - area.y - area.height,
    left: area.x - box.x,
    right: box.x + box.width - area.x - area.width,
});

/** The position that is asked for or, without room for it, the first one that fits best. */
function flip(wanted: MenuPosition, trigger: Box, menu: Size, area: Box): MenuPosition {
    const [side, align] = parse(wanted);
    const other = align === 'start' ? 'end' : 'start';
    const positions: MenuPosition[] = align
        ? [wanted, `${side}-${other}`, `${OPPOSITE[side]}-${align}`, `${OPPOSITE[side]}-${other}`]
        : [wanted, OPPOSITE[side]];

    const checks = positions.map((position) => {
        const [main, edge] = parse(position);
        const over = overflowOf({ ...pointFor(trigger, menu, position), ...menu }, area);
        const length = isVertical(main) ? 'width' : 'height';
        let first: Side = isVertical(main) ? 'left' : 'top';
        if ((edge === 'start') !== (trigger[length] > menu[length])) first = OPPOSITE[first];
        return [over[main], over[first], over[OPPOSITE[first]]].map((amount) => amount <= 0);
    });
    for (const count of [3, 2, 1]) {
        const best = checks.findIndex((check) => check.slice(0, count).every(Boolean));
        if (best >= 0) return positions[best];
    }
    return wanted;
}

/** The part of the window in which nothing cuts off what stands inside `block`. */
function visibleArea(element: Element, block: Element | null): Box {
    const { clientWidth, clientHeight } = document.documentElement;
    const view = window.visualViewport;
    let left = view?.offsetLeft ?? 0;
    let top = view?.offsetTop ?? 0;
    let right = left + (view?.width ?? clientWidth);
    let bottom = top + (view?.height ?? clientHeight);
    for (let box = element.parentElement; box && box !== document.body; box = box.parentElement) {
        const { overflow, overflowX, overflowY } = getComputedStyle(box);
        if (!block || !box.contains(block) || !/auto|scroll|hidden/.test(overflow + overflowX + overflowY)) continue;
        const rect = box.getBoundingClientRect();
        left = Math.max(left, rect.left + box.clientLeft);
        top = Math.max(top, rect.top + box.clientTop);
        right = Math.min(right, rect.left + box.clientLeft + box.clientWidth);
        bottom = Math.min(bottom, rect.top + box.clientTop + box.clientHeight);
    }
    return { x: left, y: top, width: right - left, height: bottom - top };
}

const isOutside = (box: Box, area: Box) => {
    const over = overflowOf(box, area);
    return over.top >= box.height || over.bottom >= box.height || over.left >= box.width || over.right >= box.width;
};

function findSpot(triggerElement: HTMLElement, menuElement: HTMLElement, wanted: MenuPosition): Spot {
    // Usually the page itself, which has no position of its own.
    const parent = menuElement.offsetParent;
    const block = parent && getComputedStyle(parent).position === 'static' ? null : parent;
    const rect = triggerElement.getBoundingClientRect();
    const trigger = { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
    const menu = { width: menuElement.offsetWidth, height: menuElement.offsetHeight };
    const area = visibleArea(menuElement, block);

    const placement = flip(wanted, trigger, menu, area);
    const [side, align] = parse(placement);
    const inWindow = pointFor(trigger, menu, placement);
    const over = overflowOf({ ...inWindow, ...menu }, area);

    const origin = { x: -window.scrollX, y: -window.scrollY };
    if (block) {
        const frame = block.getBoundingClientRect();
        origin.x = frame.left + block.clientLeft - block.scrollLeft;
        origin.y = frame.top + block.clientTop - block.scrollTop;
    }
    const point = pointFor({ ...trigger, x: trigger.x - origin.x, y: trigger.y - origin.y }, menu, placement);

    // Back into the window, but never so far that it lets go of the trigger.
    const [axis, length, before, after] = isVertical(side)
        ? (['x', 'width', 'left', 'right'] as const)
        : (['y', 'height', 'top', 'bottom'] as const);
    const both = (trigger[length] + menu[length]) / 2;
    const back = align ? (align === 'start' ? trigger : menu)[length] : both;
    const forth = align ? (align === 'start' ? menu : trigger)[length] : both;
    const lowest = Math.min(point[axis] + over[before], point[axis] + back);
    const highest = Math.max(point[axis] - over[after], point[axis] - forth);
    point[axis] = Math.max(lowest, Math.min(point[axis], highest));

    // No room on either side: over the trigger instead. In production the rest is out of reach,
    // above the page or below one that a Modal keeps from scrolling.
    if (over[side] > 0) {
        const [main, size] = isVertical(side) ? (['y', 'height'] as const) : (['x', 'width'] as const);
        const last = area[main] + area[size] - menu[size] - EDGE;
        point[main] += Math.max(area[main] + EDGE, Math.min(inWindow[main], last)) - inWindow[main];
    }

    const ratio = window.devicePixelRatio || 1;
    let x = Math.round(point.x * ratio) / ratio;
    let y = Math.round(point.y * ratio) / ratio;
    // Above or to the left it hangs on its other edge, so that it grows away from the trigger.
    const page = block ?? document.documentElement;
    if (side === 'top') y -= page.clientHeight - menu.height;
    if (side === 'left') x -= page.clientWidth - menu.width;

    const reach = visibleArea(triggerElement, triggerElement);
    return {
        placement,
        style: {
            position: 'absolute',
            top: side === 'top' ? 'auto' : 0,
            right: side === 'left' ? 0 : 'auto',
            bottom: side === 'top' ? 0 : 'auto',
            left: side === 'left' ? 'auto' : 0,
            // On a sharp screen on the graphics card, as Popper does.
            transform: ratio < 2 ? `translate(${x}px, ${y}px)` : `translate3d(${x}px, ${y}px, 0)`,
        },
        isTriggerHidden: isOutside(trigger, reach),
        isAway: isOutside({ x: point.x + origin.x, y: point.y + origin.y, ...menu }, reach),
    };
}

const isSame = (a: Spot, b: Spot) =>
    a.placement === b.placement &&
    a.style.transform === b.style.transform &&
    a.isTriggerHidden === b.isTriggerHidden &&
    a.isAway === b.isAway;

/** Keeps `menu` at the trigger while both are given. Afterwards it stays where it was last. */
export function usePopper(trigger: HTMLElement | null, menu: HTMLElement | null, wanted: MenuPosition): Spot {
    const [spot, setSpot] = useState<Spot>({
        style: { position: 'absolute', top: 0, left: 0 },
        isTriggerHidden: false,
        isAway: false,
    });

    useLayoutEffect(() => {
        if (!trigger || !menu) return undefined;
        const update = () => {
            const next = findSpot(trigger, menu, wanted);
            setSpot((last) => (isSame(last, next) ? last : next));
        };
        update();
        // In the same frame as the scrolling, or the menu visibly lags behind.
        const follow = () => flushSync(update);
        const passive = { capture: true, passive: true };
        window.addEventListener('scroll', follow, passive);
        window.addEventListener('resize', follow);
        return () => {
            window.removeEventListener('scroll', follow, passive);
            window.removeEventListener('resize', follow);
        };
    }, [trigger, menu, wanted]);

    return spot;
}
