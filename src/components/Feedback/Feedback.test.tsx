import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { Feedback } from './Feedback';

const card = () => document.querySelector<HTMLElement>('[data-feedback-inline] > div');
/** The open card is 336px wide; closed it is 274px. */
const isOpen = () => card()?.style.width === '336px';
const emoji = (name: string) => screen.getByLabelText(`Select ${name} emoji`);
const message = () => screen.getByPlaceholderText('Your feedback...');
const write = (value: string) => fireEvent.change(message(), { target: { value } });
const send = () => fireEvent.click(screen.getByRole('button', { name: 'Send' }));

afterEach(() => {
    vi.useRealTimers();
});

describe('Feedback', () => {
    // ── Root / displayName ──

    it('has the correct displayName', () => {
        expect(Feedback.displayName).toBe('Feedback');
    });

    /* Production's inline wrapper carries data-feedback-inline and NO
       data-version, verified attribute-by-attribute on the live page. */
    it('marks the inline wrapper with data-feedback-inline and no data-version', () => {
        const { container } = render(<Feedback type="inline" />);
        const root = container.firstElementChild;
        expect(root).toBeInTheDocument();
        expect(root?.tagName).toBe('DIV');
        expect(root).toHaveAttribute('data-feedback-inline', '');
        expect(root).not.toHaveAttribute('data-version');
        expect(root).not.toHaveAttribute('data-oxobz-feedback');
        expect(root?.className).toContain('inlineWrapper');
    });

    it('appends a custom className after the module class', () => {
        const { container } = render(<Feedback type="inline" className="custom-feedback" />);
        const root = container.firstElementChild;
        expect(root?.className).toContain('inlineWrapper');
        expect(root?.className).toContain('custom-feedback');
        expect(root?.className.endsWith('custom-feedback')).toBe(true);
    });

    it('forwards ref to the root div', () => {
        const ref = createRef<HTMLDivElement>();
        render(<Feedback type="inline" ref={ref} />);
        expect(ref.current).toBeInstanceOf(HTMLDivElement);
        expect(ref.current).toHaveAttribute('data-feedback-inline');
    });

    it('forwards extra HTML attributes (id, aria-label)', () => {
        const { container } = render(<Feedback type="inline" aria-label="Docs feedback" id="fb-1" />);
        const root = container.firstElementChild;
        expect(root).toHaveAttribute('id', 'fb-1');
        expect(root).toHaveAttribute('aria-label', 'Docs feedback');
    });

    // ── Inline variant ──

    describe('inline variant', () => {
        it('renders the fixed prompt copy', () => {
            render(<Feedback type="inline" />);
            expect(screen.getByText('Was this helpful?')).toBeInTheDocument();
        });

        it('replaces the prompt with `copy`', () => {
            render(<Feedback type="inline" copy="Give feedback" />);
            expect(screen.getByText('Give feedback')).toBeInTheDocument();
            expect(screen.queryByText('Was this helpful?')).not.toBeInTheDocument();
        });

        it('keeps its prompt when `copy` is empty', () => {
            render(<Feedback type="inline" copy="" />);
            expect(screen.getByText('Was this helpful?')).toBeInTheDocument();
        });

        it('renders 4 radio-role emoji buttons with the production aria-labels', () => {
            render(<Feedback type="inline" />);
            const radios = screen.getAllByRole('radio');
            expect(radios).toHaveLength(4);
            expect(screen.getByLabelText('Select Hate it emoji')).toBeInTheDocument();
            expect(screen.getByLabelText('Select Not great emoji')).toBeInTheDocument();
            expect(screen.getByLabelText("Select It's okay emoji")).toBeInTheDocument();
            expect(screen.getByLabelText('Select Love it! emoji')).toBeInTheDocument();
        });

        it('all emoji buttons start with aria-checked="false"', () => {
            render(<Feedback type="inline" />);
            screen.getAllByRole('radio').forEach((radio) => {
                expect(radio).toHaveAttribute('aria-checked', 'false');
            });
        });

        it('marks only the clicked emoji as checked', () => {
            render(<Feedback type="inline" />);
            const loveButton = screen.getByLabelText('Select Love it! emoji');
            fireEvent.click(loveButton);
            expect(loveButton).toHaveAttribute('aria-checked', 'true');
            expect(screen.getByLabelText('Select Hate it emoji')).toHaveAttribute('aria-checked', 'false');
        });

        it('opens the card when an emoji is picked', () => {
            render(<Feedback type="inline" />);
            expect(isOpen()).toBe(false);
            fireEvent.click(screen.getByLabelText('Select Hate it emoji'));
            expect(isOpen()).toBe(true);
        });

        it('collapses the card when clicking outside', () => {
            render(<Feedback type="inline" />);
            fireEvent.click(screen.getByLabelText('Select Hate it emoji'));
            expect(isOpen()).toBe(true);
            fireEvent.pointerDown(document.body);
            expect(isOpen()).toBe(false);
        });

        it('collapses the card on Escape', () => {
            render(<Feedback type="inline" />);
            fireEvent.click(screen.getByLabelText('Select Hate it emoji'));
            expect(isOpen()).toBe(true);
            fireEvent.keyDown(document, { key: 'Escape' });
            expect(isOpen()).toBe(false);
        });

        it('does not collapse when clicking inside the card', () => {
            render(<Feedback type="inline" />);
            fireEvent.click(screen.getByLabelText('Select Hate it emoji'));
            fireEvent.pointerDown(
                screen.getByPlaceholderText('Your feedback...'),
            );
            expect(isOpen()).toBe(true);
        });

        it('renders the feedback textarea with the fixed placeholder', () => {
            render(<Feedback type="inline" />);
            const textarea = screen.getByPlaceholderText('Your feedback...');
            expect(textarea.tagName).toBe('TEXTAREA');
        });

        it('renders the markdown "supported." hint', () => {
            render(<Feedback type="inline" />);
            expect(screen.getByText('supported.')).toBeInTheDocument();
        });

        it('renders a Send submit button', () => {
            render(<Feedback type="inline" />);
            const send = screen.getByRole('button', { name: 'Send' });
            expect(send).toHaveAttribute('type', 'submit');
        });

        it('updates the textarea value as a controlled field', () => {
            render(<Feedback type="inline" />);
            const textarea = screen.getByPlaceholderText('Your feedback...') as HTMLTextAreaElement;
            fireEvent.change(textarea, { target: { value: 'Great component!' } });
            expect(textarea.value).toBe('Great component!');
        });

        it('closes when the picked emoji is clicked again, and keeps the text', () => {
            render(<Feedback type="inline" />);
            fireEvent.click(emoji('Hate it'));
            write('half a thought');
            fireEvent.click(emoji('Not great'));
            expect(isOpen()).toBe(true);
            fireEvent.click(emoji('Not great'));
            expect(isOpen()).toBe(false);
            expect(emoji('Not great')).toHaveAttribute('aria-checked', 'false');
            expect(message()).toHaveValue('half a thought');
        });

        it('moves focus into the form once it has opened', () => {
            vi.useFakeTimers();
            render(<Feedback type="inline" />);
            fireEvent.click(emoji('Hate it'));
            expect(message()).not.toHaveFocus();
            act(() => vi.advanceTimersByTime(150));
            expect(message()).toHaveFocus();
        });

        it('opens without an emoji when the message field is reached with the keyboard', () => {
            render(<Feedback type="inline" />);
            act(() => message().focus());
            expect(isOpen()).toBe(true);
            expect(emoji('Hate it')).toHaveAttribute('aria-checked', 'false');
        });

        it('stays open when another inline card is clicked', () => {
            const { container } = render(<Feedback type="inline" />);
            fireEvent.click(emoji('Hate it'));
            const other = document.createElement('div');
            other.setAttribute('data-feedback-inline', '');
            container.append(other);
            fireEvent.pointerDown(other);
            expect(isOpen()).toBe(true);
        });

        it('names the first missing field, top to bottom, and does not submit', () => {
            const onSubmit = vi.fn();
            render(<Feedback type="inline" showTopics showEmail onSubmit={onSubmit} />);
            act(() => message().focus());
            expect(card()?.style.height).toBe('341px');
            send();
            expect(screen.getByText('Please select a topic')).toBeInTheDocument();
            expect(card()?.style.height).toBe('369px');
            fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Billing' } });
            send();
            expect(screen.getByText('Please enter your email')).toBeInTheDocument();
            fireEvent.change(screen.getByPlaceholderText('Email Address'), { target: { value: 'a@b.co' } });
            send();
            expect(screen.getByText('Please enter your feedback')).toBeInTheDocument();
            write('Loved it');
            send();
            expect(screen.getByText('Please select an emoji')).toBeInTheDocument();
            expect(onSubmit).not.toHaveBeenCalled();
        });

        it('an upwards card moves instead of growing when there is an error', () => {
            render(<Feedback type="inline" upwards />);
            fireEvent.click(emoji('Hate it'));
            expect(card()?.style.transform).toBe('translateY(-200px)');
            expect(card()?.style.height).toBe('245px');
            send();
            expect(card()?.style.transform).toBe('translateY(-100px)');
            expect(card()?.style.height).toBe('245px');
        });

        it('hands everything to onSubmit, shows the thank-you panel and lets the form leave', async () => {
            const onSubmit = vi.fn();
            const metadata = { userId: 'user_1', location: 'footer' };
            render(<Feedback type="inline" metadata={metadata} onSubmit={onSubmit} showEmail showTopics />);
            fireEvent.click(emoji('Love it!'));
            fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Billing' } });
            fireEvent.change(screen.getByPlaceholderText('Email Address'), { target: { value: 'a@b.co' } });
            write('Loved it');
            send();
            expect(await screen.findByText('Your feedback has been received!')).toBeInTheDocument();
            expect(screen.getByText('Thank you for your help.')).toBeInTheDocument();
            expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
                rating: 'love',
                message: 'Loved it',
                topic: 'Billing',
                email: 'a@b.co',
                metadata,
            });
            await waitFor(() => {
                expect(screen.queryByRole('button', { name: 'Send' })).not.toBeInTheDocument();
            });
        });

        it('submits with Meta+Enter, not with Control+Enter', async () => {
            const onSubmit = vi.fn();
            render(<Feedback type="inline" onSubmit={onSubmit} />);
            fireEvent.click(emoji('Love it!'));
            write('Loved it');
            fireEvent.keyDown(message(), { key: 'Enter', ctrlKey: true });
            expect(onSubmit).not.toHaveBeenCalled();
            fireEvent.keyDown(message(), { key: 'Enter', metaKey: true });
            expect(onSubmit).toHaveBeenCalledOnce();
            await screen.findByText('Your feedback has been received!');
        });

        it('keeps Send loading while the promise is pending, sends once and shows its error', async () => {
            let reject: (reason: Error) => void = () => undefined;
            const onSubmit = vi.fn(() => new Promise<void>((_, fail) => { reject = fail; }));
            render(<Feedback type="inline" onSubmit={onSubmit} />);
            fireEvent.click(emoji('Love it!'));
            write('Loved it');
            send();
            const button = screen.getByRole('button', { name: /Send/ });
            await waitFor(() => expect(button).toBeDisabled());
            fireEvent.keyDown(message(), { key: 'Enter', metaKey: true });
            expect(onSubmit).toHaveBeenCalledOnce();
            await act(async () => reject(new Error('No connection')));
            expect(screen.getByText('No connection')).toBeInTheDocument();
            expect(button).toBeEnabled();
            expect(message()).toHaveValue('Loved it');
        });

        it('closes four seconds after sending and starts over', () => {
            vi.useFakeTimers();
            render(<Feedback type="inline" dryRun />);
            fireEvent.click(emoji('Love it!'));
            send();
            expect(screen.getByText('Your feedback has been received!')).toBeInTheDocument();
            act(() => vi.advanceTimersByTime(3999));
            expect(isOpen()).toBe(true);
            act(() => vi.advanceTimersByTime(1));
            expect(isOpen()).toBe(false);
            expect(screen.getByText('Your feedback has been received!')).toBeInTheDocument();
            act(() => vi.advanceTimersByTime(150));
            expect(screen.queryByText('Your feedback has been received!')).toBeNull();
            expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument();
        });

        it('dryRun checks nothing and never calls onSubmit', () => {
            const onSubmit = vi.fn();
            const { container } = render(<Feedback type="inline" dryRun label="vercel" onSubmit={onSubmit} />);
            expect(container.innerHTML).not.toContain('vercel');
            act(() => message().focus());
            send();
            expect(screen.getByText('Your feedback has been received!')).toBeInTheDocument();
            expect(onSubmit).not.toHaveBeenCalled();
        });

        // ── showTopics (inline) ──

        it('showTopics renders a topic select with the production placeholder and default options', () => {
            render(<Feedback type="inline" showTopics />);
            const select = screen.getByRole('combobox') as HTMLSelectElement;
            expect(select).toBeInTheDocument();
            expect(within(select).getByText('Select a topic...')).toBeInTheDocument();
            expect(within(select).getByText('AI')).toBeInTheDocument();
            expect(within(select).getByText('Storage')).toBeInTheDocument();
            // 1 placeholder + 11 default topics.
            expect(select.querySelectorAll('option')).toHaveLength(12);
        });

        it('showTopics is absent by default', () => {
            render(<Feedback type="inline" />);
            expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
        });

        it('names the topic and the email field for screen readers', () => {
            render(<Feedback type="inline" showEmail showTopics />);
            expect(screen.getByRole('combobox', { name: 'Topic' })).toBeInTheDocument();
            expect(screen.getByRole('textbox', { name: 'Email Address' })).toBeInTheDocument();
        });

        it('reads out what is missing, and the thanks', async () => {
            render(<Feedback type="inline" />);
            fireEvent.click(emoji('Love it!'));
            send();
            expect(screen.getByRole('alert')).toHaveTextContent('Please enter your feedback');
            write('Loved it');
            send();
            expect(await screen.findByRole('status')).toHaveTextContent('Your feedback has been received!');
        });

        it('a custom topics list overrides the built-in default', () => {
            render(
                <Feedback
                    type="inline"
                    showTopics
                    topics={[{ label: 'Bug', value: 'bug' }, { label: 'Idea', value: 'idea' }]}
                />,
            );
            const select = screen.getByRole('combobox') as HTMLSelectElement;
            expect(select.querySelectorAll('option')).toHaveLength(3); // placeholder + 2
            expect(within(select).getByText('Bug')).toBeInTheDocument();
            expect(within(select).queryByText('AI')).not.toBeInTheDocument();
        });

    });

    // ── Default variant (trigger Button + popover) ──

    describe('default variant', () => {
        it('renders a trigger Button with the fixed text "Feedback", regardless of `label`', () => {
            render(<Feedback label="vercel" />);
            const trigger = screen.getByRole('button', { name: 'Feedback' });
            expect(trigger).toBeInTheDocument();
            expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
            expect(trigger).toHaveAttribute('aria-expanded', 'false');
        });

        it('takes its own text and look for the trigger', () => {
            render(<Feedback buttonText="Report a Bug" buttonVariant="tertiary" />);
            expect(screen.getByRole('button', { name: 'Report a Bug' })).toHaveClass('tertiary');
        });

        it('renders prefix and suffix icons inside the trigger', () => {
            render(
                <Feedback
                    prefix={<span data-testid="prefix-icon" />}
                    suffix={<span data-testid="suffix-icon" />}
                />,
            );
            expect(screen.getByTestId('prefix-icon')).toBeInTheDocument();
            expect(screen.getByTestId('suffix-icon')).toBeInTheDocument();
        });

        it('opens a role="dialog" popover on click, containing the textarea, emoji picker and Send', () => {
            render(<Feedback label="vercel" />);
            fireEvent.click(screen.getByRole('button', { name: 'Feedback' }));

            const dialog = screen.getByRole('dialog', { name: 'Feedback' });
            expect(dialog).toHaveAttribute('data-state', 'open');
            expect(within(dialog).getByPlaceholderText('Your feedback...')).toBeInTheDocument();
            expect(within(dialog).getAllByRole('radio')).toHaveLength(4);
            expect(within(dialog).getByRole('button', { name: 'Send' })).toBeInTheDocument();

            const trigger = screen.getByRole('button', { name: 'Feedback' });
            expect(trigger).toHaveAttribute('aria-expanded', 'true');
            // No wrapper and no portal: the popover follows its trigger.
            expect(trigger.nextElementSibling).toContainElement(dialog);
        });

        it('puts className, ref and HTML attributes on the trigger', () => {
            const ref = createRef<HTMLElement>();
            render(<Feedback className="mine" id="fb-2" ref={ref} />);
            const trigger = screen.getByRole('button', { name: 'Feedback' });
            expect(trigger).toHaveClass('mine');
            expect(trigger).toHaveAttribute('id', 'fb-2');
            expect(ref.current).toBe(trigger);
        });

        it('does not show the inline prompt copy in the popover', () => {
            render(<Feedback label="vercel" />);
            fireEvent.click(screen.getByRole('button', { name: 'Feedback' }));
            expect(screen.queryByText('Was this helpful?')).not.toBeInTheDocument();
        });

        it('showTopics renders the topic select inside the popover, above the textarea', () => {
            render(<Feedback label="vercel" showTopics />);
            fireEvent.click(screen.getByRole('button', { name: 'Feedback' }));
            const dialog = screen.getByRole('dialog');
            expect(within(dialog).getByRole('combobox')).toBeInTheDocument();
        });

        it('closes the popover on outside click', async () => {
            render(
                <div>
                    <button type="button">outside</button>
                    <Feedback label="vercel" />
                </div>,
            );
            fireEvent.click(screen.getByRole('button', { name: 'Feedback' }));
            expect(screen.getByRole('dialog')).toBeInTheDocument();
            // Radix starts listening for outside clicks one tick after opening.
            await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
            // It closes on the click that follows, so both are fired, as a browser would.
            fireEvent.pointerDown(screen.getByRole('button', { name: 'outside' }));
            fireEvent.click(screen.getByRole('button', { name: 'outside' }));
            await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        });

        it('closes the popover on Escape and returns focus to the trigger', async () => {
            render(<Feedback label="vercel" />);
            const trigger = screen.getByRole('button', { name: 'Feedback' });
            fireEvent.click(trigger);
            fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
            await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
            expect(trigger).toHaveFocus();
        });

        it('toggles closed when the trigger is clicked again', () => {
            render(<Feedback label="vercel" />);
            const trigger = screen.getByRole('button', { name: 'Feedback' });
            fireEvent.click(trigger);
            expect(screen.getByRole('dialog')).toHaveAttribute('data-state', 'open');
            fireEvent.click(trigger);
            expect(screen.queryByRole('dialog')).toBeNull();
            expect(trigger).toHaveAttribute('data-state', 'closed');
        });

        it('clicking the picked emoji again only unpicks it', () => {
            render(<Feedback />);
            fireEvent.click(screen.getByRole('button', { name: 'Feedback' }));
            fireEvent.click(emoji('Love it!'));
            fireEvent.click(emoji('Love it!'));
            expect(emoji('Love it!')).toHaveAttribute('aria-checked', 'false');
            expect(screen.getByRole('dialog')).toHaveAttribute('data-state', 'open');
        });

        it('submits with Meta+Enter while the focus is on the popover itself', () => {
            render(<Feedback />);
            fireEvent.click(screen.getByRole('button', { name: 'Feedback' }));
            fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Enter', metaKey: true });
            expect(screen.getByText('Please enter your feedback')).toBeInTheDocument();
        });

        it('submits once with Meta+Enter in a field of the popover', async () => {
            const onSubmit = vi.fn();
            render(<Feedback onSubmit={onSubmit} />);
            fireEvent.click(screen.getByRole('button', { name: 'Feedback' }));
            fireEvent.click(emoji('Love it!'));
            write('Loved it');
            fireEvent.keyDown(message(), { key: 'Enter', metaKey: true });
            await screen.findByText('Your feedback has been received!');
            expect(onSubmit).toHaveBeenCalledOnce();
        });

        it('sends itself, not a form of the page around it', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => undefined); // React on a form in a form
            const onPageSubmit = vi.fn();
            const { container } = render(
                <form onSubmit={onPageSubmit}>
                    <Feedback dryRun />
                </form>,
            );
            // What a browser does between two forms.
            container.firstElementChild!.addEventListener('submit', (event) => event.stopPropagation());
            fireEvent.click(screen.getByRole('button', { name: 'Feedback' }));
            const isGoingOn = fireEvent.submit(screen.getByRole('dialog').querySelector('form')!);
            expect(isGoingOn).toBe(false);
            expect(screen.getByRole('status')).toBeInTheDocument();
            expect(onPageSubmit).not.toHaveBeenCalled();
            vi.restoreAllMocks();
        });

        it('waits for the pointer to leave before the thank-you panel closes', () => {
            vi.useFakeTimers();
            render(<Feedback dryRun />);
            fireEvent.click(screen.getByRole('button', { name: 'Feedback' }));
            const dialog = screen.getByRole('dialog');
            fireEvent.mouseEnter(dialog);
            send();
            expect(dialog).toHaveClass('popoverSuccess');
            act(() => vi.advanceTimersByTime(10_000));
            expect(screen.getByRole('dialog')).toHaveAttribute('data-state', 'open');
            fireEvent.mouseLeave(dialog);
            expect(screen.queryByRole('dialog')).toBeNull();
        });
    });
});
