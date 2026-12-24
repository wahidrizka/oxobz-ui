'use client';

import { forwardRef, useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, Copy, RefreshClockwise } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { Button } from '../Button';
import { useToasts } from '../Toast';
import { displayAddress } from './display-address';
import styles from './Browser.module.css';

// ---- Types ----

export interface BrowserProps extends HTMLAttributes<HTMLDivElement> {
    /** URL displayed in the address bar */
    address?: string;
    /** Content rendered inside the browser frame */
    children?: ReactNode;
}

// ---- Copy button ----

/** The small copy button of the address bar, a component of its own in production too. */
function CopyAddressButton({ address }: Pick<BrowserProps, 'address'>) {
    const toasts = useToasts();
    const [copied, setCopied] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

    useEffect(() => () => clearTimeout(timer.current), []);

    const copy = async () => {
        // Production copies the word "undefined" when there is no address.
        if (address === undefined) return;
        clearTimeout(timer.current);
        try {
            await navigator.clipboard.writeText(address);
            setCopied(true);
            timer.current = setTimeout(() => setCopied(false), 1000);
        } catch {
            // A click within that second has stopped the timer, so production's
            // check mark never leaves when the second copy is refused.
            setCopied(false);
            toasts.error('Failed to copy to clipboard');
        }
    };

    return (
        <Button
            aria-label={copied ? 'Copied' : 'Copy'}
            className={styles.copyButton}
            onClick={copy}
            shape="square"
            size="tiny"
            svgOnly
            typeName="button"
            variant="tertiary"
        >
            <div className={styles.copyIcons}>
                <div className={cn(styles.copyIcon, copied ? styles.shown : styles.hidden)}>
                    <Check size={12} />
                </div>
                <div className={cn(styles.copyIcon, copied ? styles.hidden : styles.shown)}>
                    <Copy size={12} />
                </div>
            </div>
        </Button>
    );
}

// ---- Component ----

/**
 * Browser — a realistic browser-style frame for showcasing content.
 *
 * `className`, the ref and every other prop belong to the frame; the div
 * around it only makes the frame's corners follow its width (1.5cqw).
 *
 * Source: live vercel.com/geist/browser, turbopack module 57215, read 24 Dec
 * 2026.
 */
export const Browser = forwardRef<HTMLDivElement, BrowserProps>(
    ({ address, children, className, ...props }, ref) => (
        <div style={{ containerType: 'inline-size' }}>
            <div ref={ref} className={cn(styles.browser, className)} {...props}>
                {/* Header bar */}
                <div className={styles.header} data-oxobz-browser-header-root="true">
                    {/* Left: traffic lights + nav */}
                    <div className={styles.headerLeft}>
                        <div className={styles.trafficLights}>
                            <div className={styles.dotRed} />
                            <div className={styles.dotYellow} />
                            <div className={styles.dotGreen} />
                        </div>
                        <div className={styles.navIcons}>
                            <ArrowLeft size={14} color="gray-900" />
                            <ArrowRight size={14} color="gray-900" />
                            <RefreshClockwise size={14} color="gray-900" />
                        </div>
                    </div>

                    {/* Center: address bar */}
                    <div className={styles.headerCenter}>
                        <div className={styles.addressBar}>
                            <div className={styles.addressText}>{displayAddress(address)}</div>
                            <CopyAddressButton address={address} />
                        </div>
                    </div>

                    {/* Right: empty placeholder */}
                    <div className={styles.headerRight} />
                </div>

                {/* Content slot */}
                {children}
            </div>
        </div>
    ),
);

Browser.displayName = 'Browser';
