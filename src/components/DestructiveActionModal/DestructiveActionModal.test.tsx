import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DestructiveActionModal, type DestructiveActionModalProps } from './DestructiveActionModal';

const show = (props: Partial<DestructiveActionModalProps> = {}) => {
    const all: DestructiveActionModalProps = {
        open: true,
        onCancel: vi.fn(),
        onConfirm: vi.fn(),
        title: 'Delete Project',
        description: 'Everything goes.',
        confirmLabel: 'Delete',
        verificationLabel: 'project name',
        verificationPhrase: 'my-site',
        ...props,
    };
    return { ...render(<DestructiveActionModal {...all} />), ...all };
};
const field = () => screen.getByRole('textbox');
const type = (value: string) => fireEvent.change(field(), { target: { value } });

describe('DestructiveActionModal', () => {
    it('confirms only once the phrase is typed exactly, with the button or with Enter', () => {
        const { onConfirm } = show();
        const confirm = screen.getByRole('button', { name: 'Delete' });
        expect(confirm).toBeDisabled();
        type('My-site');
        expect(confirm).toBeDisabled();
        fireEvent.submit(field());
        expect(onConfirm).not.toHaveBeenCalled();
        type('my-site');
        expect(confirm).toBeEnabled();
        expect(confirm).toHaveAttribute('type', 'submit');
        fireEvent.submit(field());
        expect(onConfirm).toHaveBeenCalledOnce();
    });

    it('keeps its form to itself, in a form of the page too', () => {
        const onSubmit = vi.fn();
        const onConfirm = vi.fn();
        render(
            <form onSubmit={onSubmit}>
                <DestructiveActionModal
                    open
                    confirmLabel="Delete"
                    onCancel={vi.fn()}
                    onConfirm={onConfirm}
                    title="Delete Project"
                    verificationPhrase="my-site"
                />
            </form>,
        );
        type('my-site');
        fireEvent.submit(field());
        expect(onConfirm).toHaveBeenCalledOnce();
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it('starts in the field, and complains about another phrase after leaving it', async () => {
        show();
        await waitFor(() => expect(field()).toHaveFocus());
        type('my');
        expect(screen.queryByText(/must match/)).toBeNull();
        fireEvent.blur(field());
        expect(screen.getByText('The project name must match exactly.')).toBeInTheDocument();
        type('');
        expect(screen.queryByText(/must match/)).toBeNull();
    });

    it('shows what can not be undone, and why it failed', () => {
        const { unmount } = show();
        expect(screen.queryByText('No way back.')).toBeNull();
        unmount();
        show({ irreversibleDescription: 'No way back.', error: new Error('Server is down.') });
        expect(screen.getByText('No way back.')).toBeInTheDocument();
        expect(screen.getByText('Server is down.')).toBeInTheDocument();
    });

    it('waits while the deed is under way, and still goes with Escape', async () => {
        const { onCancel, onConfirm, rerender, ...props } = show();
        await waitFor(() => expect(field()).toHaveFocus());
        rerender(<DestructiveActionModal {...props} loading onCancel={onCancel} onConfirm={onConfirm} />);
        expect(field()).toBeDisabled();
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        fireEvent.submit(field());
        expect(onCancel).not.toHaveBeenCalled();
        expect(onConfirm).not.toHaveBeenCalled();
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
        expect(onCancel).toHaveBeenCalledOnce();
    });

    it('gives the field the focus back when it failed, to try again', async () => {
        const { rerender, ...props } = show();
        await waitFor(() => expect(field()).toHaveFocus());
        // A browser takes the focus from a field that gets disabled, jsdom does not.
        field().blur();
        rerender(<DestructiveActionModal {...props} loading />);
        rerender(<DestructiveActionModal {...props} error="Server is down." />);
        await waitFor(() => expect(field()).toHaveFocus());
    });

    it('cancels, and forgets what was typed', () => {
        const { onCancel, rerender, ...props } = show();
        type('my-site');
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(onCancel).toHaveBeenCalledOnce();
        const again = (open: boolean) => <DestructiveActionModal {...props} onCancel={onCancel} open={open} />;
        rerender(again(false));
        rerender(again(true));
        expect(field()).toHaveValue('');
    });
});
