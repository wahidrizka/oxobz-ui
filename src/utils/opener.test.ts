import { afterEach, describe, expect, it } from 'vitest';
import { menuOrigins } from './dialog-context';
import { openerOf } from './opener';

describe('openerOf', () => {
    afterEach(() => {
        document.body.innerHTML = '';
    });

    it('is what has the focus, and for an item of a menu what the menu was opened from', () => {
        document.body.innerHTML = `
            <a href="#">Link</a>
            <button id="more">More</button>
            <div role="menu" aria-labelledby="more"><button id="edit">Edit</button></div>
            <div role="menu"><button id="copy">Copy</button></div>`;
        const get = (selector: string) => document.querySelector(selector) as Element;
        expect(openerOf(get('a'))).toBe(get('a'));
        expect(openerOf(get('#edit'))).toBe(get('#more'));
        // A ContextMenu has no button.
        expect(openerOf(get('#copy'))).toBe(get('#copy'));
        menuOrigins.set(get('#copy').parentElement as Element, get('a'));
        expect(openerOf(get('#copy'))).toBe(get('a'));
        expect(openerOf(null)).toBeNull();
    });
});
