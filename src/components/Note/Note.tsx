import { Children, forwardRef, isValidElement, type HTMLAttributes, type ReactNode } from 'react';
import { CheckCircle, Information, Stop, Warning } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import styles from './Note.module.css';

/** Color of the note. There is no `info`: leave it out, or use `secondary` for neutral text. */
export type NoteVariant = 'default' | 'secondary' | 'success' | 'error' | 'warning' | 'violet' | 'cyan';

export type NoteSize = 'small' | 'medium';

export interface NoteProps extends HTMLAttributes<HTMLDivElement> {
    /** Color of the note. @default 'default' */
    variant?: NoteVariant;

    /** @default 'medium' */
    size?: NoteSize;

    /** Fills the note with its color. */
    fill?: boolean;

    /** Grays the note out. Its buttons ignore the mouse; disable them as well to stop the keyboard. */
    disabled?: boolean;

    /** Takes the place of the variant's icon. `null` leaves the icon out. */
    icon?: ReactNode;

    /** A NoteContent and, next to it, a NoteAction. */
    children?: ReactNode;
}

export interface NoteContentProps extends HTMLAttributes<HTMLDivElement> {}
export interface NoteActionProps extends HTMLAttributes<HTMLDivElement> {}
export interface NoteLabelProps extends HTMLAttributes<HTMLSpanElement> {}

const ICONS: Partial<Record<NoteVariant, typeof Information>> = {
    success: CheckCircle,
    error: Stop,
    warning: Warning,
};

function variantIcon(variant: NoteVariant) {
    const Icon = ICONS[variant] ?? Information;
    return <Icon size={14} />;
}

/** The text of the note. */
const NoteContent = forwardRef<HTMLDivElement, NoteContentProps>(({ className, ...rest }, ref) => (
    <div ref={ref} className={cn(styles.content, className)} data-slot="note-content" {...rest} />
));
NoteContent.displayName = 'NoteContent';

/** Buttons at the end of the note, below it on a phone. A direct child of Note. */
const NoteAction = forwardRef<HTMLDivElement, NoteActionProps>(({ className, ...rest }, ref) => (
    <div ref={ref} className={cn(styles.actionSlot, className)} data-slot="note-action" {...rest} />
));
NoteAction.displayName = 'NoteAction';

/** One or two bold words at the start of NoteContent, such as `Region Change:`. */
const NoteLabel = forwardRef<HTMLSpanElement, NoteLabelProps>(({ className, ...rest }, ref) => (
    <span ref={ref} className={cn(styles.label, className)} data-slot="note-label" {...rest} />
));
NoteLabel.displayName = 'NoteLabel';

/**
 * Text that requires attention or provides additional information.
 *
 * ```html
 * <div data-slot="note" role="note">
 *   <div data-slot="note-body">
 *     <span data-slot="note-icon"><svg /></span>
 *     <div><div data-slot="note-content">…</div></div>
 *   </div>
 *   <div data-slot="note-action">…</div>
 * </div>
 * ```
 */
const NoteRoot = forwardRef<HTMLDivElement, NoteProps>(
    (
        { children, className, variant = 'default', fill, size = 'medium', icon = variantIcon(variant), disabled, ...rest },
        ref,
    ) => {
        const parts = Children.toArray(children);
        const isAction = (part: ReactNode) => isValidElement(part) && part.type === NoteAction;
        const actions = parts.filter(isAction);

        return (
            <div
                ref={ref}
                className={cn(
                    size === 'small' ? 'text-copy-13' : 'text-copy-14',
                    styles.note,
                    size === 'small' && styles.small,
                    styles[variant],
                    fill && styles.fill,
                    actions.length > 0 && styles.hasAction,
                    disabled && styles.disabled,
                    className,
                )}
                data-disabled={disabled || undefined}
                data-slot="note"
                role="note"
                {...rest}
            >
                <div className={styles.body} data-slot="note-body">
                    {icon ? (
                        <span className={styles.iconContainer} data-slot="note-icon">
                            {icon}
                        </span>
                    ) : null}
                    <div className={styles.contents}>{parts.filter((part) => !isAction(part))}</div>
                </div>
                {actions}
            </div>
        );
    },
);

NoteRoot.displayName = 'Note';

const Note = Object.assign(NoteRoot, {
    Content: NoteContent,
    Action: NoteAction,
    Label: NoteLabel,
});

export { Note, NoteContent, NoteAction, NoteLabel };
