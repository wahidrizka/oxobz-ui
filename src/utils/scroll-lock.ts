import { useEffect } from 'react';

/*
 * Page scroll lock, taken as is from the production bundle (module 692958, read
 * 24 Dec 2026). It is reference counted, so several surfaces on one page
 * do not undo each other. While locked it writes inline styles on <html>:
 * `overflow: clip`, `border-right: <scrollbar width>px solid transparent` and
 * `scrollbar-width: none` (which drops the reserved scrollbar gutter, so the
 * page gets the full viewport width), and `overflow: clip` on <body>. The
 * inline values that were there before are restored on unlock, and so is the
 * scroll position: a field that gets the focus can still move a locked page.
 *
 * Production runs it for the Calendar's mobile drawer and for the command
 * menu. For the command menu this was measured on the live page on
 * 10 Nov 2026: with the search dialog open, <html> carries exactly
 * `overflow: clip; border-right: 0px solid transparent; scrollbar-width: none;`
 * and <body> carries `overflow: clip`. A Radix context menu, by contrast,
 * leaves <html> untouched and the gutter stays reserved.
 *
 * Not copied: a <body> that is only as high as the window (`html, body { height: 100% }`) would be
 * cut off there, and the page behind would jump to its top. It gets `overflow: hidden` alone.
 *
 * So does every page behind a Modal, as before it shared this count. A Modal does not put the
 * scroll position back either: "Yes, delete" often leads to another page, or to a place further down.
 * The others do, unless what closed them has just moved the page: "Go to section" in a CommandMenu.
 */
let scrollLockCount = 0;
let savedBodyOverflow = '';
let savedHtmlOverflow = '';
let savedHtmlBorderRight = '';
let savedHtmlScrollbarWidth = '';
let savedScroll: { left: number; top: number } | null = null;
let savedAddress = '';
let seenScroll = { left: 0, top: 0 };

const noteScroll = () => {
    seenScroll = { left: window.scrollX, top: window.scrollY };
};

export function useScrollLock(active: boolean, isModal = false): void {
    useEffect(() => {
        if (!active) return;
        if (scrollLockCount === 0) {
            const html = document.documentElement;
            const body = document.body;
            savedBodyOverflow = body.style.overflow;
            savedHtmlOverflow = html.style.overflow;
            savedHtmlBorderRight = html.style.borderRight;
            savedHtmlScrollbarWidth = html.style.getPropertyValue('scrollbar-width');
            noteScroll();
            window.addEventListener('scroll', noteScroll);
            savedScroll = isModal ? null : seenScroll;
            savedAddress = window.location.href;
            const scrollbarWidth = window.innerWidth - html.clientWidth;
            const isLight = isModal || body.scrollHeight > body.clientHeight + 1;
            // `important`, to win over Radix's own lock around the CommandMenu. With its `hidden` on <body>, under
            // an <html> that clips, a sticky header leaves the screen, as it does on Geist's own site.
            body.style.setProperty('overflow', isLight ? 'hidden' : 'clip', 'important');
            if (!isLight) {
                html.style.overflow = 'clip';
                html.style.borderRight = `${scrollbarWidth}px solid transparent`;
                html.style.setProperty('scrollbar-width', 'none');
            }
        }
        scrollLockCount += 1;

        return () => {
            scrollLockCount -= 1;
            if (scrollLockCount === 0) {
                const html = document.documentElement;
                const body = document.body;
                body.style.overflow = savedBodyOverflow;
                html.style.overflow = savedHtmlOverflow;
                html.style.borderRight = savedHtmlBorderRight;
                html.style.setProperty('scrollbar-width', savedHtmlScrollbarWidth);
                window.removeEventListener('scroll', noteScroll);
                // Not on a page that the visitor went to in the meantime.
                if (savedScroll && savedAddress === window.location.href) {
                    const isAt = ({ left, top }: typeof seenScroll) => window.scrollX === left && window.scrollY === top;
                    // A callback that closed the layer and moved the page is ahead of the event for it.
                    if (isAt(seenScroll) && !isAt(savedScroll)) window.scrollTo({ ...savedScroll, behavior: 'instant' });
                }
            }
        };
    }, [active]);
}

