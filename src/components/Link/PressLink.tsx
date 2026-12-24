'use client';

import { forwardRef, type HTMLAttributes } from 'react';

/**
 * The Link with `onClick` and no address. In a file of its own, because only it
 * needs the browser: a client Link cannot take a router's link in `as` from a
 * Server Component.
 */
export const PressLink = forwardRef<HTMLElement, HTMLAttributes<HTMLElement>>(({ onKeyDown, ...props }, ref) => (
    <span
        ref={ref}
        {...props}
        onKeyDown={(event) => {
            onKeyDown?.(event);
            // Geist calls onClick without an event, which breaks a handler that reads it.
            if (event.key === 'Enter') event.currentTarget.click();
        }}
        role="link"
        tabIndex={0}
    />
));

PressLink.displayName = 'PressLink';
