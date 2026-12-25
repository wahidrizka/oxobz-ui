import { createPopper, detectOverflow, type Modifier } from '@popperjs/core';
import { useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import { useLayoutEffect } from '../../utils/use-layout-effect';

/*
 * Production's Menu is placed by Popper 2.5.4 through react-popper (in the live module 167024),
 * whose package asks for React 18 at most. This does the same with Popper, and one thing more.
 */

type Side = 'top' | 'bottom' | 'left' | 'right';

/** The side of the trigger the menu opens on, and the edge of the trigger it lines up with. */
export type MenuPosition = Side | `${Side}-${'start' | 'end'}`;

interface Spot {
    /** Where the menu ended up, for `data-popper-placement`. */
    placement?: string;
    style: CSSProperties;
    /** The trigger has been scrolled out of sight. */
    isTriggerHidden: boolean;
    /** The menu is out of the area the trigger is visible in. */
    isAway: boolean;
}

const GAP = 10;

/** What a menu without room keeps from the edge of the window. Its `max-height` leaves as much. */
const EDGE = 8;

/**
 * No room on either side: over the trigger instead. In production the rest is out of reach,
 * above the page or below one that a Modal keeps from scrolling.
 */
const overTrigger: Partial<Modifier<'overTrigger', object>> = {
    name: 'overTrigger',
    enabled: true,
    phase: 'main',
    requires: ['flip', 'preventOverflow'],
    fn: ({ state }) => {
        const offsets = state.modifiersData.popperOffsets;
        const { top, bottom, left, right } = detectOverflow(state);
        const [axis, before, after, isOver] = /^(top|bottom)/.test(state.placement)
            ? (['y', top, bottom, state.placement.startsWith('top') ? top > 0 : bottom > 0] as const)
            : (['x', left, right, state.placement.startsWith('left') ? left > 0 : right > 0] as const);
        if (!offsets || !isOver) return;
        offsets[axis] += Math.max(before + EDGE, Math.min(0, -after - EDGE));
    },
};

/** Keeps `menu` at the trigger while both are given. Afterwards it stays where it was last. */
export function usePopper(trigger: HTMLElement | null, menu: HTMLElement | null, wanted: MenuPosition): Spot {
    const [spot, setSpot] = useState<Spot>({
        style: { position: 'absolute', top: 0, left: 0 },
        isTriggerHidden: false,
        isAway: false,
    });

    useLayoutEffect(() => {
        if (!trigger || !menu) return undefined;
        let last = '';
        const popper = createPopper(trigger, menu, {
            placement: wanted,
            modifiers: [
                { name: 'offset', options: { offset: [0, GAP] } },
                overTrigger,
                { name: 'applyStyles', enabled: false },
                {
                    name: 'intoState',
                    enabled: true,
                    phase: 'write',
                    requires: ['computeStyles'],
                    fn: ({ state }) => {
                        const { top, right, bottom, left, transform } = state.styles.popper ?? {};
                        const next: Spot = {
                            placement: state.placement,
                            style: { position: 'absolute', top, right, bottom, left, transform },
                            isTriggerHidden: Boolean(state.modifiersData.hide?.isReferenceHidden),
                            isAway: Boolean(state.modifiersData.hide?.hasPopperEscaped),
                        };
                        const text = JSON.stringify(next);
                        if (text === last) return;
                        // In the same frame as the scrolling, or the menu visibly lags behind.
                        if (last) flushSync(() => setSpot(next));
                        else setSpot(next);
                        last = text;
                    },
                },
            ],
        });
        popper.forceUpdate();
        return () => popper.destroy();
    }, [trigger, menu, wanted]);

    return spot;
}
