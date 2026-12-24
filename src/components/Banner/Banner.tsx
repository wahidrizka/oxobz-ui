import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { ChevronRightSmall } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { ButtonLink } from '../Button';
import styles from './Banner.module.css';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

/** The call-to-action of the Banner. */
export interface BannerButton {
    /** Link destination. An address that starts with "http" opens in a new tab. */
    href: string;
    /**
     * Label of the link on wide screens. On narrow screens the whole banner is
     * one pill, labelled with `mobileCopy` or else `children`.
     */
    content: string;
}

export interface BannerProps extends Omit<HTMLAttributes<HTMLDivElement>, 'prefix'> {
    /** Call-to-action link. */
    button: BannerButton;

    /** Banner message. May contain a leading `<b>` for emphasis. */
    children?: ReactNode;

    /** Drawn before the message, for example an icon. */
    prefix?: ReactNode;

    /** Shorter message for narrow screens. @default children */
    mobileCopy?: ReactNode;

    /** Class of the pill that is the banner on narrow screens. */
    mobileClassName?: string;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * A prominent message that spans the full width of its container to
 * announce important information (geistcn `Banner`).
 *
 * Rendered DOM, as in production's own source (turbopack module 57215, 24 Dec
 * 2026). Banner emits exactly TWO sibling elements and no wrapper of its own:
 * ```html
 * <!-- narrow screens: whole message becomes the CTA label -->
 * <a class="mobileCta">{prefix}{mobileCopy || children}<ChevronRightSmall /></a>
 * <!-- wide screens: message text + separate CTA -->
 * <div class="message">
 *   {prefix}
 *   <p>{children}</p>
 *   <a>{button.content}<ChevronRightSmall /></a>
 * </div>
 * ```
 * The border, background, rounded corners, scroll wrapper and 24px padding
 * this component used to render were the docs page's demo frame, not part of
 * Banner. They were removed once the live DOM was read directly.
 *
 * `className` and any extra props land on the message row, which is where
 * production puts them (its example passes `className="p-4"`).
 */
const Banner = forwardRef<HTMLDivElement, BannerProps>(
    (
        { button, children, prefix, mobileCopy, className, mobileClassName, ...rest },
        ref,
    ) => {
        const link = {
            href: button.href,
            variant: 'secondary',
            size: 'small',
            shape: 'rounded',
            shadow: true,
            suffix: <ChevronRightSmall />,
            target: button.href.startsWith('http') ? '_blank' : undefined,
        } as const;

        return (
            <>
                <ButtonLink
                    {...link}
                    className={cn(styles.mobileCta, mobileClassName)}
                    prefix={prefix}
                >
                    {mobileCopy || children}
                </ButtonLink>
                <div
                    {...rest}
                    ref={ref}
                    className={cn(styles.message, className)}
                    /*
                     * TANPA penanda komponen. Terukur di halaman Banner live
                     * 30 Agu 2026: tidak ada satu pun atribut yang mengandung
                     * kata banner di seluruh halaman produksi, jadi
                     * data-oxobz-banner dan data-version di sini justru
                     * membuat atributnya berlebih.
                     */
                >
                    {prefix || null}
                    <p className={cn('text-copy-16', styles.text)}>{children}</p>
                    <ButtonLink {...link}>{button.content}</ButtonLink>
                </div>
            </>
        );
    },
);

Banner.displayName = 'Banner';

export { Banner };
