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
    type Ref,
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
    /** Shown nowhere and not handed to `onSubmit`: it is there for code written for Geist. */
    label?: string;

    /** Default renders a trigger Button + popover; 'inline' renders the embedded card. */
    type?: FeedbackType;

    /**
     * Prompt next to the emojis of the inline card. There is room for about 18
     * characters: a longer one pushes emojis out of sight and needs `fullWidth`.
     * @default 'Was this helpful?'
     */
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

    /** Replaces the built-in topics, which are Vercel's own. */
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
/*  Emojis and topics                                                  */
/* ------------------------------------------------------------------ */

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

/** Production's own list: the areas of Vercel's dashboard. */
const DEFAULT_TOPICS: FeedbackTopic[] = [
    'AI',
    'Accounts and Access Controls',
    'Billing',
    'CDN (Firewall, Caching)',
    'CI/CD (Builds, Deployments, Environment Variables)',
    'Dashboard Interface (Navigation, UI Issues)',
    'Domains',
    'Frameworks',
    'Marketplace and Integrations',
    'Observability (Observability, Logs, Monitoring)',
    'Storage',
].map((name) => ({ label: name, value: name }));

/* ------------------------------------------------------------------ */
/*  Shared sub-renders                                                 */
/* ------------------------------------------------------------------ */

interface EmojiPickerProps {
    rating: FeedbackRating | null;
    onSelect: (rating: FeedbackRating) => void;
}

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

/** Not the icon of the icon package: production draws this mark by hand, in a gray of its own. */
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

/** The thanks, once the form is sent. */
function SuccessView({ isInline }: { isInline: boolean }): ReactNode {
    return (
        <div
            className={styles.successWrapper}
            role="status"
            // In the card it has to clear the row with the prompt.
            style={isInline ? { height: '75%', paddingTop: 48 } : undefined}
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
 * Follows production's own code (module 774592, read 24 Dec 2026), except that
 * `onSubmit` stands in for Vercel's own request, that screen readers hear what
 * the fields are and what happens, that it sends once and only itself, and that a
 * card that closed while the browser tab was hidden can be opened again.
 */
const Feedback = forwardRef<HTMLElement, FeedbackProps>(
    (
        {
            label: _label,
            type = 'default',
            copy,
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
            event?.stopPropagation();
            // Meta+Enter does not wait for the Send button.
            if (loading) return;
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

        const submitOnMetaEnter = (event: ReactKeyboardEvent) => {
            if (event.key === 'Enter' && event.metaKey) void submit();
        };

        const emojiPicker = <EmojiPicker onSelect={pickEmoji} rating={rating} />;

        // The success panel is a sibling of the form, not an alternative: both
        // are there while the form is on its way out.
        const panel = (
            <>
                <Phase
                    className={styles.formPhase}
                    enter="instant"
                    exitDuration={PHASE_EXIT_MS}
                    onKeyDown={isInline ? submitOnMetaEnter : undefined}
                    show={!submitted}
                >
                    {/* On the way down: in a form of the page, a browser stops this event before it
                        bubbles to React. On Geist the page loads again there. */}
                    <form className={styles.form} onSubmitCapture={submit}>
                        <div className={styles.formWrapper}>
                            {showTopics ? (
                                <Select
                                    // Production writes a name for this field and the next one in
                                    // aria-labelledby. That takes an id, so there they have none.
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
                {submitted ? <SuccessView isInline={isInline} /> : null}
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
                    ref={ref as Ref<HTMLDivElement>}
                    className={cn(styles.inlineWrapper, upwards && styles.inlineUpwards, className)}
                    data-feedback-inline=""
                >
                    <div
                        className={cn(styles.card, fullWidth && styles.cardFullWidth)}
                        style={cardStyle}
                    >
                        <div className={styles.prompt}>
                            <p className={cn('text-copy-14', styles.promptText)}>{copy || 'Was this helpful?'}</p>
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
                        ref={ref as Ref<HTMLButtonElement>}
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
                    onKeyDown={submitOnMetaEnter}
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
