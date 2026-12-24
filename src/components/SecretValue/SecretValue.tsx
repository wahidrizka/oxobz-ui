'use client';

import { forwardRef, useCallback, useEffect, useRef, useState, type HTMLAttributes } from 'react';
import { Eye, EyeOff } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { Button } from '../Button';
import { CopyButton } from '../CopyButton';
import { Skeleton } from '../Skeleton';
import styles from './SecretValue.module.css';

export interface SecretValueProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
    /** The secret. Not needed while `loading`. */
    value?: string;
    /** What it is, for the names of the buttons: "API Key". */
    label: string;
    /** Shows the value from the start. */
    defaultRevealed?: boolean;
    /** The secret is still being created. */
    loading?: boolean;
    /** Runs after the whole value was copied, with the button or by hand. */
    onCopySuccess?: () => void;
    onCopyError?: (error: unknown) => void;
}

/** Long values keep four characters at both ends, to tell them apart by. */
const mask = (value: string) =>
    value.length <= 12 ? '************' : `${value.slice(0, 4)}********${value.slice(-4)}`;

/* An eased fade of 32px at the ends where more text waits. */
const FROM_LEFT =
    'transparent 0px, rgb(0 0 0 / 82%) 8px, rgb(0 0 0 / 97%) 16px, rgb(0 0 0 / 99%) 24px, black 32px';
const TO_RIGHT =
    'black calc(100% - 32px), rgb(0 0 0 / 99%) calc(100% - 24px), rgb(0 0 0 / 97%) calc(100% - 16px), rgb(0 0 0 / 82%) calc(100% - 8px), transparent 100%';

function fade({ left, right }: { left: boolean; right: boolean }) {
    if (!left && !right) return undefined;
    const maskImage = `linear-gradient(to right, ${left ? FROM_LEFT : 'black 0'}, ${right ? TO_RIGHT : 'black 100%'})`;
    return { maskImage, WebkitMaskImage: maskImage };
}

/** A secret that stays masked until the visitor shows it, and can be copied either way. */
export const SecretValue = forwardRef<HTMLDivElement, SecretValueProps>(
    (
        {
            value = '',
            label,
            defaultRevealed = false,
            loading = false,
            onCopySuccess,
            onCopyError,
            className,
            ...props
        },
        ref,
    ) => {
        const [hasFailed, setHasFailed] = useState(false);
        // Belongs to the value it was chosen for: a new secret starts masked again.
        const [choice, setChoice] = useState({ isRevealed: defaultRevealed, value });
        const isRevealed = loading || choice.value !== value ? defaultRevealed : choice.isRevealed;
        const shown = isRevealed ? value : loading ? '' : mask(value);

        const valueRef = useRef<HTMLElement>(null);
        const [more, setMore] = useState({ left: false, right: false });
        const updateMore = useCallback(() => {
            const element = valueRef.current;
            if (!element) return;
            const hidden = element.scrollWidth - element.clientWidth;
            const left = element.scrollLeft > 1;
            const right = hidden > 1 && element.scrollLeft < hidden - 1;
            setMore((now) => (now.left === left && now.right === right ? now : { left, right }));
        }, []);
        useEffect(() => {
            const element = valueRef.current;
            if (loading || !element) return;
            const frame = requestAnimationFrame(updateMore);
            const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateMore);
            observer?.observe(element);
            return () => {
                cancelAnimationFrame(frame);
                observer?.disconnect();
            };
        }, [loading, updateMore, shown]);

        const succeed = () => {
            setHasFailed(false);
            if (!loading) onCopySuccess?.();
        };

        return (
            <div {...props} ref={ref} aria-busy={loading || undefined} className={cn(styles.secret, className)}>
                <div className={styles.box}>
                    <div className={styles.field}>
                        {loading ? (
                            <Skeleton height={16} width="min(160px, 60%)" />
                        ) : (
                            <code
                                ref={valueRef}
                                aria-hidden={!isRevealed || undefined}
                                className={cn('text-copy-13-mono', styles.value)}
                                dir="ltr"
                                onCopy={() => {
                                    if (isRevealed && document.getSelection()?.toString().includes(value)) succeed();
                                }}
                                onScroll={updateMore}
                                style={fade(more)}
                            >
                                {shown}
                            </code>
                        )}
                        {loading || isRevealed ? null : (
                            <span className="oxobz-sr-only">
                                {label} hidden{value.length > 12 ? `, ending in ${value.slice(-4)}` : ''}
                            </span>
                        )}
                    </div>
                    <div className={styles.actions}>
                        <Button
                            aria-label={`${isRevealed ? 'Hide' : 'Show'} ${label}`}
                            className={styles.action}
                            disabled={loading}
                            onClick={() => setChoice({ isRevealed: !isRevealed, value })}
                            shape="square"
                            size="small"
                            svgOnly
                            typeName="button"
                            variant="tertiary"
                        >
                            {isRevealed ? <EyeOff /> : <Eye />}
                        </Button>
                        <CopyButton
                            className={styles.action}
                            copiedLabel={loading ? `${label} creation status copied` : `${label} copied`}
                            label={`Copy ${label}`}
                            onCopyError={(error) => {
                                setHasFailed(true);
                                onCopyError?.(error);
                            }}
                            onCopySuccess={succeed}
                            shape="square"
                            size="small"
                            textToCopy={
                                loading
                                    ? `The ${label} is still being created. Do not use this message as the ${label}. Return to this page and copy the ${label} when it appears.`
                                    : value
                            }
                            variant="tertiary"
                        />
                    </div>
                </div>
                {loading ? (
                    <span aria-live="polite" className="oxobz-sr-only" role="status">
                        Creating {label}…
                    </span>
                ) : null}
                {hasFailed ? (
                    <p aria-live="polite" className={cn('text-copy-13', styles.failure)} role="status">
                        Failed to copy {label}. Try again or show it.
                    </p>
                ) : null}
            </div>
        );
    },
);

SecretValue.displayName = 'SecretValue';
