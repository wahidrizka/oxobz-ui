'use client';

import { Children, forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../utils/cn';
import { DisabledContext, useDisabled } from '../../utils/disabled-context';
import { Button, type ButtonProps } from '../Button';
import styles from './Fieldset.module.css';

export type FieldsetType = 'default' | 'error' | 'warning';

export interface FieldsetProps extends HTMLAttributes<HTMLDivElement> {
    /** Colors the line around the fieldset and its footer. */
    type?: FieldsetType;
    /** Turns off the content, the footer and every form control in them. */
    disabled?: boolean;
    /** A large shadow in place of the line around the fieldset. */
    hasShadow?: boolean;
    /** No line and no round corners, for a fieldset that continues a row of tabs. */
    borderlessTabs?: boolean;
    /** A blue ring around the fieldset. */
    highlight?: boolean;
    children?: ReactNode;
}

/** A card for settings that belong together: a FieldsetContent and, below it, a FieldsetFooter. */
const FieldsetRoot = forwardRef<HTMLDivElement, FieldsetProps>(
    ({ type, disabled = false, hasShadow, borderlessTabs, highlight, className, children, ...rest }, ref) => (
        <div
            {...rest}
            ref={ref}
            className={cn(
                styles.fieldset,
                type === 'error' && styles.typeError,
                type === 'warning' && styles.typeWarning,
                hasShadow && styles.hasShadow,
                borderlessTabs && styles.borderlessTabs,
                highlight && styles.highlight,
                className,
            )}
            data-oxobz-fieldset=""
            data-fieldset-type={type}
            data-version="v1"
        >
            <DisabledContext.Provider value={disabled}>{children}</DisabledContext.Provider>
        </div>
    ),
);
FieldsetRoot.displayName = 'Fieldset';

export interface FieldsetContentProps extends HTMLAttributes<HTMLDivElement> {
    /** Grays the content out and turns off its form controls. Taken from {@link Fieldset} when not given. */
    disabled?: boolean;
    /** `false` leaves out the {@link DisabledWall} over content that is disabled. @default true */
    disabledWall?: boolean;
    /** For content that has to reach the footer. */
    noBottomPadding?: boolean;
    children?: ReactNode;
}

/** The title, the subtitle and whatever is to be set. */
const FieldsetContent = forwardRef<HTMLDivElement, FieldsetContentProps>(
    ({ disabled: disabledProp, disabledWall = true, noBottomPadding, className, children, ...rest }, ref) => {
        const disabled = useDisabled(disabledProp);

        return (
            <DisabledContext.Provider value={disabled}>
                <div
                    {...rest}
                    ref={ref}
                    className={cn(
                        styles.content,
                        disabled && styles.disabled,
                        noBottomPadding && styles.noBottomPadding,
                        className,
                    )}
                    data-oxobz-fieldset-content=""
                >
                    {disabledWall ? <DisabledWall /> : null}
                    {children}
                </div>
            </DisabledContext.Provider>
        );
    },
);
FieldsetContent.displayName = 'FieldsetContent';

export interface FieldsetTitleProps extends HTMLAttributes<HTMLHeadingElement> {
    children?: ReactNode;
}

/** An `<h4>`. Unlike the rest of the content it can still be selected when that is disabled. */
const FieldsetTitle = forwardRef<HTMLHeadingElement, FieldsetTitleProps>(({ className, ...rest }, ref) => (
    // Geist turns the id into a slug, after which an aria-labelledby no longer finds it.
    <h4 {...rest} ref={ref} className={cn('text-heading-20', styles.title, className)} />
));
FieldsetTitle.displayName = 'FieldsetTitle';

export interface FieldsetSubtitleProps extends HTMLAttributes<HTMLParagraphElement> {
    children?: ReactNode;
}

const FieldsetSubtitle = forwardRef<HTMLParagraphElement, FieldsetSubtitleProps>(({ className, ...rest }, ref) => (
    <p
        data-testid="geist/fieldset/subtitle"
        {...rest}
        ref={ref}
        className={cn('text-copy-14', styles.subtitle, className)}
        data-oxobz-fieldset-subtitle=""
    />
));
FieldsetSubtitle.displayName = 'FieldsetSubtitle';

export interface FieldsetFooterProps extends HTMLAttributes<HTMLElement> {
    /** Marks a footer that only holds a message. It looks the same, as on Geist. */
    highlight?: boolean;
    /** Like {@link FieldsetContentProps.disabled}, for the footer. */
    disabled?: boolean;
    children?: ReactNode;
}

/** The bar below the content: a FieldsetFooterStatus and FieldsetFooterActions, or a message. */
const FieldsetFooter = forwardRef<HTMLElement, FieldsetFooterProps>(
    ({ highlight: _highlight, disabled: disabledProp, className, children, ...rest }, ref) => {
        const disabled = useDisabled(disabledProp);

        return (
            <DisabledContext.Provider value={disabled}>
                <footer
                    data-testid="geist/fieldset/footer/status"
                    {...rest}
                    ref={ref}
                    className={cn('text-copy-14', styles.footer, disabled && styles.disabled, className)}
                    data-oxobz-fieldset-footer=""
                    data-version="v1"
                >
                    <DisabledWall />
                    {children}
                </footer>
            </DisabledContext.Provider>
        );
    },
);
FieldsetFooter.displayName = 'FieldsetFooter';

export interface FieldsetFooterStatusProps extends HTMLAttributes<HTMLDivElement> {
    /** Ignores clicks. */
    disabled?: boolean;
    children?: ReactNode;
}

/** Text at the start of a {@link FieldsetFooter}. */
const FieldsetFooterStatus = forwardRef<HTMLDivElement, FieldsetFooterStatusProps>(
    ({ disabled, className, ...rest }, ref) => (
        <div
            {...rest}
            ref={ref}
            className={cn(styles.footerStatus, disabled && styles.inert, className)}
            data-oxobz-fieldset-footer-status=""
        />
    ),
);
FieldsetFooterStatus.displayName = 'FieldsetFooterStatus';

export interface FieldsetFooterActionsProps extends HTMLAttributes<HTMLDivElement> {
    children?: ReactNode;
}

/** The {@link FieldsetFooterAction}s at the end of a {@link FieldsetFooter}. */
const FieldsetFooterActions = forwardRef<HTMLDivElement, FieldsetFooterActionsProps>(
    ({ className, children, ...rest }, ref) => (
        <div
            {...rest}
            ref={ref}
            className={cn(styles.footerActions, className)}
            data-oxobz-fieldset-footer-actions=""
        >
            {Children.map(children, (child) =>
                child ? (
                    <div className={styles.footerAction} data-oxobz-fieldset-footer-action="">
                        {child}
                    </div>
                ) : null,
            )}
        </div>
    ),
);
FieldsetFooterActions.displayName = 'FieldsetFooterActions';

export interface FieldsetFooterActionProps extends Omit<ButtonProps, 'size'> {}

/** A small Button, `type="button"` unless `typeName` says otherwise. */
const FieldsetFooterAction = forwardRef<HTMLButtonElement, FieldsetFooterActionProps>(
    ({ typeName = 'button', ...rest }, ref) => (
        <Button
            {...rest}
            ref={ref}
            data-oxobz-fieldset-footer-action-button=""
            size="small"
            typeName={typeName}
        />
    ),
);
FieldsetFooterAction.displayName = 'FieldsetFooterAction';

export interface ErrorTextProps extends HTMLAttributes<HTMLSpanElement> {
    children?: ReactNode;
}

/** Red text in a {@link FieldsetContent}. */
const ErrorText = forwardRef<HTMLSpanElement, ErrorTextProps>(({ className, ...rest }, ref) => (
    <span
        {...rest}
        ref={ref}
        className={cn(styles.errorText, className)}
        data-oxobz-fieldset-error=""
        data-version="v1"
    />
));
ErrorText.displayName = 'ErrorText';

export interface WarningTextProps extends HTMLAttributes<HTMLSpanElement> {
    children?: ReactNode;
}

/** Amber text in a {@link FieldsetContent}. */
const WarningText = forwardRef<HTMLSpanElement, WarningTextProps>(({ className, ...rest }, ref) => (
    <span
        {...rest}
        ref={ref}
        className={cn(styles.warningText, className)}
        data-oxobz-fieldset-warning=""
        data-version="v1"
    />
));
WarningText.displayName = 'WarningText';

export interface DisabledWallProps extends HTMLAttributes<HTMLDivElement> {}

/**
 * Lies invisibly over its nearest positioned parent and keeps the pointer away,
 * wherever something around it is disabled. FieldsetContent and FieldsetFooter
 * have one already.
 */
const DisabledWall = forwardRef<HTMLDivElement, DisabledWallProps>(({ className, ...rest }, ref) =>
    useDisabled() ? (
        <div
            data-testid="fieldset/disabled"
            {...rest}
            ref={ref}
            className={cn(styles.disabledWall, className)}
            data-version="v1"
        />
    ) : null,
);
DisabledWall.displayName = 'DisabledWall';

const Fieldset = Object.assign(FieldsetRoot, {
    Content: FieldsetContent,
    Title: FieldsetTitle,
    Subtitle: FieldsetSubtitle,
    Footer: FieldsetFooter,
    FooterStatus: FieldsetFooterStatus,
    FooterActions: FieldsetFooterActions,
    FooterAction: FieldsetFooterAction,
    ErrorText,
    WarningText,
    DisabledWall,
});

export {
    Fieldset,
    FieldsetContent,
    FieldsetTitle,
    FieldsetSubtitle,
    FieldsetFooter,
    FieldsetFooterStatus,
    FieldsetFooterActions,
    FieldsetFooterAction,
    ErrorText,
    WarningText,
    DisabledWall,
};
