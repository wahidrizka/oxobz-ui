import { menuOrigins } from './dialog-context';

/**
 * What opens a layer: what has the focus or, for an item of a menu, which goes at once, the button of that menu.
 * A ContextMenu has no button: there it is what had the focus before.
 */
export function openerOf(focused: Element | null): Element | null {
    const menu = focused?.closest('[role="menu"]');
    const button = menu?.getAttribute('aria-labelledby');
    return (button && document.getElementById(button)) || (menu && menuOrigins.get(menu)) || focused;
}
