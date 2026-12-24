'use client';

import {
    forwardRef,
    useCallback,
    useEffect,
    useId,
    useRef,
    useState,
    type ComponentType,
    type CSSProperties,
    type FormEvent,
    type HTMLAttributes,
    type KeyboardEvent as ReactKeyboardEvent,
    type ReactNode,
} from 'react';
import * as Popover from '@radix-ui/react-popover';
import {
    CheckCircleFill,
    FaceHappy,
    FaceSad,
    FaceSmile,
    FaceUnhappy,
    type IconProps,
} from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { Phase } from '../../utils/phase';
import { Button, type ButtonVariant } from '../Button';
import { Input } from '../Input';
import { Select } from '../Select';
import { Textarea } from '../Textarea';
import styles from './Feedback.module.css';

/* ------------------------------------------------------------------ */
/*  Timing, read off the production bundle (24 Dec 2026)               */
/* ------------------------------------------------------------------ */

/**
 * Fallback for the form's and the error line's exit transition. The CSS runs
 * for 200ms, so this only matters if no transition event ever arrives.
 */
const PHASE_EXIT_MS = 400;
/** Focus moves into the form once the card or popover has had time to open. */
const FOCUS_DELAY_MS = 150;
/** How long the thank-you panel stays before it closes itself. */
const SUCCESS_MS = 4000;
/** The fields are cleared after the closing transition, not during it. */
const RESET_DELAY_MS = 150;

/** Inline success panel box, which production writes as inline style. */
const SUCCESS_FIXED_BOX = { height: '75%', paddingTop: 48 } as const;

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

/** The four emotions offered by the emoji picker, left to right. */
export type FeedbackRating = 'hate' | 'not-great' | 'okay' | 'love';

/** 'inline' = the embedded card. Omitted/'default' = trigger Button + popover. */
export type FeedbackType = 'default' | 'inline';

export interface FeedbackTopic {
    label: string;
    value: string;
}

export interface FeedbackSubmitData {
    rating: FeedbackRating;
    message: string;
    /** Present only with `showTopics`. */
    topic?: string;
    /** Present only with `showEmail`. */
    email?: string;
    /** Echoes the `metadata` prop back, if provided. */
    metadata?: Record<string, string>;
}

/** Extra HTML attributes, `className` and `ref` go to the inline wrapper, or to the trigger Button. */
export interface FeedbackProps
    extends Omit<HTMLAttributes<HTMLElement>, 'onSubmit' | 'prefix'> {
    /**
     * Project the feedback belongs to. Production sends it with the request and
     * renders it nowhere, so here it only exists for API parity.
     */
    label?: string;

    /** Default renders a trigger Button + popover; 'inline' renders the embedded card. */
    type?: FeedbackType;

    /** Prompt next to the emojis of the inline card. */
    copy?: ReactNode;

    /** Asks for a topic above the message, and makes it required. */
    showTopics?: boolean;

    /** Asks for an email address above the message, and makes it required. */
    showEmail?: boolean;

    /**
     * Inline variant only. Pins the wrapper to 48px and lets the opened card
     * grow upwards out of it instead of pushing the page down.
     */
    upwards?: boolean;

    /** Inline variant only. Stretches the closed card to its container's width. */
    fullWidth?: boolean;

    /** Replaces the built-in topic list, which is Vercel's own. An oxobz addition. */
    topics?: FeedbackTopic[];

    /** Text of the trigger button (Default variant only). */
    buttonText?: ReactNode;

    /** Look of the trigger button (Default variant only). */
    buttonVariant?: ButtonVariant;

    /** Icon before the trigger button label (Default variant only). */
    prefix?: ReactNode;

    /** Icon after the trigger button label (Default variant only). */
    suffix?: ReactNode;

    /** Arbitrary key/value data echoed back to `onSubmit`. */
    metadata?: Record<string, string>;

    /** Send goes straight to the thank-you panel: nothing is checked, `onSubmit` is not called. */
    dryRun?: boolean;

    /**
     * Called with the filled-in form. Return a promise to keep the Send button
     * loading until it settles; if it rejects, its message is shown in the form.
     */
    onSubmit?: (data: FeedbackSubmitData) => void | Promise<void>;
}

/* ------------------------------------------------------------------ */
/*  Emoji config                                                       */
/* ------------------------------------------------------------------ */

/**
 * Icon + aria-label per rating, verified path-for-path against the snapshot's
 * inline SVGs (arc vs. cubic-bezier notation only — same shapes/colors):
 *  - "Hate it"    -> FaceSad (blue-700 tear-drop rects + frown)
 *  - "Not great"  -> FaceUnhappy (plain circle, concerned brow-less frown)
 *  - "It's okay"  -> FaceHappy (plain circle, gentle smile)
 *  - "Love it!"   -> FaceSmile (amber-800 sparkle eyes + open smile)
 */
const RATINGS: ReadonlyArray<{
    value: FeedbackRating;
    label: string;
    Icon: ComponentType<IconProps>;
}> = [
    { value: 'hate', label: 'Hate it', Icon: FaceSad },
    { value: 'not-great', label: 'Not great', Icon: FaceUnhappy },
    { value: 'okay', label: "It's okay", Icon: FaceHappy },
    { value: 'love', label: 'Love it!', Icon: FaceSmile },
];

/**
 * Built-in topic list — verified verbatim from the `showTopics` snapshot's
 * opened dialog (`<select id="product-area">`), including the exact label
 * text and the placeholder "Select a topic...". This is Vercel's own
 * dashboard-area taxonomy; override with the `topics` prop for anything
 * that isn't a Vercel feedback widget.
 */
const DEFAULT_TOPICS: FeedbackTopic[] = [
    { label: 'AI', value: 'AI' },
    { label: 'Accounts and Access Controls', value: 'Accounts and Access Controls' },
    { label: 'Billing', value: 'Billing' },
    { label: 'CDN (Firewall, Caching)', value: 'CDN (Firewall, Caching)' },
    {
        label: 'CI/CD (Builds, Deployments, Environment Variables)',
        value: 'CI/CD (Builds, Deployments, Environment Variables)',
    },
    {
        label: 'Dashboard Interface (Navigation, UI Issues)',
        value: 'Dashboard Interface (Navigation, UI Issues)',
    },
    { label: 'Domains', value: 'Domains' },
    { label: 'Frameworks', value: 'Frameworks' },
    { label: 'Marketplace and Integrations', value: 'Marketplace and Integrations' },
    {
        label: 'Observability (Observability, Logs, Monitoring)',
        value: 'Observability (Observability, Logs, Monitoring)',
    },
    { label: 'Storage', value: 'Storage' },
];

/* ------------------------------------------------------------------ */
/*  Shared sub-renders                                                 */
/* ------------------------------------------------------------------ */

interface EmojiPickerProps {
    rating: FeedbackRating | null;
    onSelect: (rating: FeedbackRating) => void;
}

/** The 4 role="radio" emoji buttons — identical markup in both variants. */
function EmojiPicker({ rating, onSelect }: EmojiPickerProps): ReactNode {
    return (
        <span className={styles.emojisWrapper}>
            {RATINGS.map(({ value, label, Icon }) => (
                <button
                    key={value}
                    aria-checked={rating === value}
                    aria-label={`Select ${label} emoji`}
                    className={styles.emoji}
                    onClick={() => onSelect(value)}
                    role="radio"
                    type="button"
                >
                    <Icon size={16} />
                </button>
            ))}
        </span>
    );
}

/**
 * "▤ supported." markdown hint — identical markup in both variants.
 *
 * The mark is a RAW inline `<svg>`, not the `AcronymMarkdown` icon component.
 * Read straight off the production bundle (chunk `2lqodt92x3oso.js`,
 * 30 Aug 2026): production hand-writes this one glyph with `fill="none"` on
 * the `<svg>`, an explicit `xmlns`, no `data-slot`, no inline `color`, and
 * the path filled with the `--ds-gray-700` token instead of `currentColor`.
 * Going through the icon package emits four attributes production does not
 * have, so this single glyph is the documented exception to the
 * "icons always come from @oxobz/icons" rule.
 *
 * The hint carries NO `id`: production's textarea has no `aria-describedby`
 * pointing at it (verified attribute-by-attribute on the live page).
 */
function MarkdownTip(): ReactNode {
    return (
        <div className={cn('text-label-12', styles.markdownTip)}>
            <svg fill="none" height="14" viewBox="0 0 22 14" width="22" xmlns="http://www.w3.org/2000/svg">
                <path
                    clipRule="evenodd"
                    d="M19.5 1.25H2.5C1.80964 1.25 1.25 1.80964 1.25 2.5V11.5C1.25 12.1904 1.80964 12.75 2.5 12.75H19.5C20.1904 12.75 20.75 12.1904 20.75 11.5V2.5C20.75 1.80964 20.1904 1.25 19.5 1.25ZM2.5 0C1.11929 0 0 1.11929 0 2.5V11.5C0 12.8807 1.11929 14 2.5 14H19.5C20.8807 14 22 12.8807 22 11.5V2.5C22 1.11929 20.8807 0 19.5 0H2.5ZM3 3.5H4H4.25H4.6899L4.98715 3.82428L7 6.02011L9.01285 3.82428L9.3101 3.5H9.75H10H11V4.5V10.5H9V6.79807L7.73715 8.17572L7 8.97989L6.26285 8.17572L5 6.79807V10.5H3V4.5V3.5ZM15 7V3.5H17V7H19.5L17 9.5L16 10.5L15 9.5L12.5 7H15Z"
                    fill="var(--ds-gray-700)"
                    fillRule="evenodd"
                />
            </svg>
            supported.
        </div>
    );
}

interface SuccessViewProps {
    /**
     * Inline variant only: production pins the success panel to 75% of the
     * card and pads the top by 48px so it clears the prompt row. The popover
     * renders the identical markup WITHOUT this inline style.
     */
    fixedHeight?: boolean;
}

/**
 * Post-submit view, read verbatim from the production bundle (chunk
 * `2lqodt92x3oso.js`, 30 Aug 2026). Both the inline card and the popover
 * render the exact same three children and the exact same two sentences:
 *
 *   <div class="flex flex-col justify-center items-center gap-2 h-full">
 *     <IconCheckCircleFill color="green-900" size={32}
 *       class="checkmark opacity-0 translate-y-1 animate-feedbackAppear"/>
 *     <p class="... animate-feedbackAppear animation-delay-200">Your feedback has been received!</p>
 *     <p class="... animate-feedbackAppear animation-delay-400">Thank you for your help.</p>
 *   </div>
 *
 * The previous copy here ("Thanks for the feedback!" / "We'll use it to
 * improve the experience.") was invented when no success state had been
 * captured. It is now replaced by the real strings.
 */
function SuccessView({ fixedHeight = false }: SuccessViewProps): ReactNode {
    return (
        <div
            className={styles.successWrapper}
            role="status"
            style={fixedHeight ? SUCCESS_FIXED_BOX : undefined}
        >
            <CheckCircleFill className={styles.successAppear} color="green-900" size={32} />
            <p className={cn('text-copy-14', styles.successAppear, styles.successDelay200)}>
                Your feedback has been received!
            </p>
            <p className={cn('text-copy-14', styles.successAppear, styles.successDelay400)}>
                Thank you for your help.
            </p>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

/**
 * Gather text feedback with an associated emotion, either in a popover behind a
 * trigger Button or, with `type="inline"`, in a card that opens in place.
 *
 * It sends nothing by itself: `onSubmit` gets what was written.
 *
 * Ported from the production bundle (module 774592, read 24 Dec 2026) and
 * checked against the live inline card step by step. Two deliberate
 * differences: `onSubmit` stands in for Vercel's own request, and a card that
 * closed itself while the browser tab was hidden can be opened again, which it
 * cannot in production.
 */
const Feedback = forwardRef<HTMLElement, FeedbackProps>(
    (
        {
            label: _label,
            type = 'default',
            copy = 'Was this helpful?',
            showTopics = false,
            showEmail = false,
            upwards = false,
            fullWidth = false,
            topics = DEFAULT_TOPICS,
            buttonText = 'Feedback',
            buttonVariant = 'secondary',
            prefix,
            suffix,
            metadata,
            dryRun = false,
            onSubmit,
            className,
            ...rest
        },
        ref,
    ) => {
        const isInline = type === 'inline';

        const [open, setOpen] = useState(false);
        const [rating, setRating] = useState<FeedbackRating | null>(null);
        const [topic, setTopic] = useState('');
        const [email, setEmail] = useState('');
        const [message, setMessage] = useState('');
        // The text outlives `visible` so the line can fade out with its words.
        const [error, setError] = useState({ text: '', visible: false });
        const [loading, setLoading] = useState(false);
        const [submitted, setSubmitted] = useState(false);
        const [hovered, setHovered] = useState(false);
        const [closeOnLeave, setCloseOnLeave] = useState(false);

        const topicRef = useRef<HTMLSelectElement>(null);
        const emailRef = useRef<HTMLInputElement>(null);
        const messageRef = useRef<HTMLTextAreaElement>(null);
        const id = useId();

        const setRootRef = useCallback(
            (node: HTMLElement | null) => {
                // What it returns is a cleanup in React 19, and React wants to see it.
                if (typeof ref === 'function') return ref(node);
                if (ref) ref.current = node;
            },
            [ref],
        );

        // Closing forgets the emoji but keeps what was typed.
        const close = useCallback(() => {
            setOpen(false);
            setRating(null);
        }, []);

        const focusFirstField = () => {
            window.setTimeout(() => {
                (topicRef.current ?? emailRef.current ?? messageRef.current)?.focus();
            }, FOCUS_DELAY_MS);
        };

        const pickEmoji = (next: FeedbackRating) => {
            if (next === rating) {
                // The inline card closes when its picked emoji is clicked again.
                if (isInline) close();
                else setRating(null);
                return;
            }
            setRating(next);
            if (isInline && !open) {
                setOpen(true);
                focusFirstField();
            }
        };

        const fail = (text: string) => setError({ text, visible: true });

        const submit = async (event?: FormEvent) => {
            event?.preventDefault();
            if (dryRun) {
                setSubmitted(true);
                setMessage('');
                return;
            }
            if (showTopics && !topic) return fail('Please select a topic');
            if (showEmail && !email) return fail('Please enter your email');
            if (!message) return fail('Please enter your feedback');
            if (!rating) return fail('Please select an emoji');

            setLoading(true);
            setError((current) => ({ ...current, visible: false }));
            try {
                await onSubmit?.({
                    rating,
                    message,
                    topic: showTopics ? topic : undefined,
                    email: showEmail ? email : undefined,
                    metadata,
                });
                setSubmitted(true);
                setTopic('');
                setEmail('');
                setMessage('');
            } catch (cause) {
                fail(cause instanceof Error ? cause.message : 'An error occurred while submitting feedback');
            } finally {
                setLoading(false);
            }
        };

        // The thank-you panel closes itself, unless the pointer rests on it: then
        // it waits for the pointer to leave. Any change restarts the countdown.
        useEffect(() => {
            if (closeOnLeave && !hovered) {
                setCloseOnLeave(false);
                close();
            }
            if (!submitted) return undefined;
            const timer = window.setTimeout(() => {
                if (hovered) {
                    setCloseOnLeave(true);
                    return;
                }
                close();
                window.setTimeout(() => {
                    setTopic('');
                    setEmail('');
                    setMessage('');
                    setSubmitted(false);
                }, RESET_DELAY_MS);
            }, SUCCESS_MS);
            return () => window.clearTimeout(timer);
        }, [submitted, open, hovered, closeOnLeave, close]);

        // Radix does this for the popover.
        useEffect(() => {
            if (!isInline || !open) return undefined;
            const onPointerDown = (event: PointerEvent) => {
                // Every inline card on the page counts as inside, not only this one.
                if (event.target instanceof Element && event.target.closest('[data-feedback-inline]')) return;
                close();
            };
            const onKeyDown = (event: KeyboardEvent) => {
                if (event.key === 'Escape') close();
            };
            document.addEventListener('pointerdown', onPointerDown);
            document.addEventListener('keydown', onKeyDown);
            return () => {
                document.removeEventListener('pointerdown', onPointerDown);
                document.removeEventListener('keydown', onKeyDown);
            };
        }, [isInline, open, close]);

        const emojiPicker = <EmojiPicker onSelect={pickEmoji} rating={rating} />;

        // The success panel is a sibling of the form, not an alternative: both
        // are there while the form is on its way out.
        const panel = (
            <>
                <Phase
                    className={styles.formPhase}
                    enter="instant"
                    exitDuration={PHASE_EXIT_MS}
                    onKeyDown={(event: ReactKeyboardEvent) => {
                        if (event.key === 'Enter' && event.metaKey) void submit();
                    }}
                    show={!submitted}
                >
                    <form className={styles.form} onSubmit={submit}>
                        <div className={styles.formWrapper}>
                            {showTopics ? (
                                <Select
                                    aria-label="Topic"
                                    id={`${id}-topic`}
                                    onChange={(event) => setTopic(event.target.value)}
                                    ref={topicRef}
                                    value={topic}
                                >
                                    <option disabled value="">
                                        Select a topic...
                                    </option>
                                    {topics.map((item) => (
                                        <option key={item.value} label={item.label} value={item.value}>
                                            {item.label}
                                        </option>
                                    ))}
                                </Select>
                            ) : null}
                            {showEmail ? (
                                <Input
                                    aria-label="Email Address"
                                    onChange={(event) => setEmail(event.target.value)}
                                    placeholder="Email Address"
                                    ref={emailRef}
                                    type="email"
                                    value={email}
                                />
                            ) : null}
                            <Textarea
                                className={styles.messageField}
                                id={`feedback-textarea-${id}`}
                                onChange={(event) => setMessage(event.target.value)}
                                // Reached with Tab while the inline card is still closed.
                                onFocus={() => setOpen(true)}
                                placeholder="Your feedback..."
                                ref={messageRef}
                                value={message}
                            />
                            <Phase
                                className={styles.errorPhase}
                                exitDuration={PHASE_EXIT_MS}
                                show={error.visible}
                            >
                                <div className={styles.errorInner}>
                                    <p
                                        role="alert"
                                        className={cn('text-copy-14', styles.errorText)}
                                        style={{ paddingTop: isInline ? undefined : 4, display: 'block' }}
                                    >
                                        {error.text}
                                    </p>
                                </div>
                            </Phase>
                            <MarkdownTip />
                        </div>
                        <div
                            className={styles.actions}
                            style={isInline ? { justifyContent: 'flex-end' } : undefined}
                        >
                            {isInline ? null : emojiPicker}
                            <Button loading={loading} size="small" typeName="submit">
                                Send
                            </Button>
                        </div>
                    </form>
                </Phase>
                {submitted ? <SuccessView fixedHeight={isInline} /> : null}
            </>
        );

        if (isInline) {
            const extraFields = Number(showTopics) + Number(showEmail);
            const openHeight = [243, 293, 341][extraFields] ?? 341;

            // A CSS transition tweens these inline values (see `.card`).
            let cardStyle: CSSProperties = { height: 48, width: fullWidth ? undefined : 274, borderRadius: 30 };
            if (open && upwards) {
                cardStyle = {
                    height: openHeight + 2,
                    width: 336,
                    borderRadius: 12,
                    transform: `translateY(${error.visible ? -100 : -200}px)`,
                };
            } else if (open) {
                cardStyle = {
                    height: error.visible ? openHeight + 28 : openHeight,
                    width: 336,
                    borderRadius: 12,
                };
            }

            return (
                <div
                    {...rest}
                    ref={setRootRef}
                    className={cn(styles.inlineWrapper, upwards && styles.inlineUpwards, className)}
                    data-feedback-inline=""
                >
                    <div
                        className={cn(styles.card, fullWidth && styles.cardFullWidth)}
                        style={cardStyle}
                    >
                        <div className={styles.prompt}>
                            <p className={cn('text-copy-14', styles.promptText)}>{copy}</p>
                            {emojiPicker}
                        </div>
                        {panel}
                    </div>
                </div>
            );
        }

        return (
            <Popover.Root
                onOpenChange={(next) => {
                    if (!next) {
                        close();
                        return;
                    }
                    setSubmitted(false);
                    setError((current) => ({ ...current, visible: false }));
                    setCloseOnLeave(false);
                    setOpen(true);
                    focusFirstField();
                }}
                open={open}
            >
                <Popover.Trigger asChild>
                    <Button
                        {...rest}
                        className={className}
                        prefix={prefix}
                        ref={setRootRef}
                        size="small"
                        suffix={suffix}
                        typeName="button"
                        variant={buttonVariant}
                    >
                        {buttonText}
                    </Button>
                </Popover.Trigger>
                {/* No portal: production renders the popover next to its trigger. */}
                <Popover.Content
                    aria-label="Feedback"
                    className={cn(styles.popover, submitted && styles.popoverSuccess)}
                    onMouseEnter={() => setHovered(true)}
                    onMouseLeave={() => setHovered(false)}
                    onMouseMove={() => setHovered(true)}
                    sideOffset={8}
                >
                    {panel}
                </Popover.Content>
            </Popover.Root>
        );
    },
);

Feedback.displayName = 'Feedback';

export { Feedback };
