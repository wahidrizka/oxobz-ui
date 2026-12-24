import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { createRef, useRef } from 'react';
import {
    Modal,
    ModalBody,
    ModalHeader,
    ModalTitle,
    ModalSubtitle,
    ModalInset,
    ModalActions,
    ModalAction,
} from './Modal';
import { Menu, MenuButton, MenuContainer, MenuItem } from '../Menu';

/** Convenience: a fully-populated modal used across several tests. */
function renderModal(props: Partial<Parameters<typeof Modal>[0]> = {}) {
    return render(
        <Modal active {...props}>
            <ModalBody>
                <ModalHeader>
                    <ModalTitle>Create Token</ModalTitle>
                    <ModalSubtitle>Enter a unique name.</ModalSubtitle>
                </ModalHeader>
                <p className="text-copy-14">Some content.</p>
            </ModalBody>
            <ModalActions>
                <ModalAction variant="secondary">Cancel</ModalAction>
                <ModalAction>Submit</ModalAction>
            </ModalActions>
        </Modal>,
    );
}

describe('Modal', () => {
    // ── Presence ──

    it('renders the dialog (in a portal) when active', () => {
        renderModal();
        const dialog = screen.getByRole('dialog');
        expect(dialog).toBeInTheDocument();
        // Portals render onto document.body, not the RTL container.
        expect(document.body.contains(dialog)).toBe(true);
        expect(dialog).toHaveAttribute('data-oxobz-modal');
        expect(dialog).toHaveAttribute('data-version', 'v1');
    });

    it('renders nothing when not active', () => {
        render(
            <Modal active={false}>
                <ModalBody>
                    <ModalHeader>
                        <ModalTitle>Create Token</ModalTitle>
                    </ModalHeader>
                </ModalBody>
            </Modal>,
        );
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // ── ARIA wiring ──

    it('exposes role=dialog and aria-modal=true', () => {
        renderModal();
        const dialog = screen.getByRole('dialog');
        expect(dialog).toHaveAttribute('aria-modal', 'true');
    });

    it('wires aria-labelledby to the ModalTitle id', () => {
        renderModal();
        const dialog = screen.getByRole('dialog');
        const title = screen.getByRole('heading', { name: 'Create Token' });
        expect(title).toHaveAttribute('id');
        expect(dialog.getAttribute('aria-labelledby')).toBe(title.getAttribute('id'));
    });

    // ── Dismissal ──

    it('calls onClickOutside when the overlay (outside the dialog) is clicked', () => {
        const onClickOutside = vi.fn();
        renderModal({ onClickOutside });
        const overlay = document.querySelector('.overlay');
        expect(overlay).not.toBeNull();
        fireEvent.click(overlay as Element);
        expect(onClickOutside).toHaveBeenCalledTimes(1);
    });

    it('does not call onClickOutside when clicking inside the dialog', () => {
        const onClickOutside = vi.fn();
        renderModal({ onClickOutside });
        fireEvent.click(screen.getByRole('heading', { name: 'Create Token' }));
        expect(onClickOutside).not.toHaveBeenCalled();
    });

    it('leaves a click and Escape in a menu that belongs to it to the menu', () => {
        const onClickOutside = vi.fn();
        render(
            <Modal active onClickOutside={onClickOutside}>
                <MenuContainer>
                    <MenuButton>Actions</MenuButton>
                    <Menu>
                        <MenuItem>One</MenuItem>
                    </Menu>
                </MenuContainer>
            </Modal>,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Actions' }));
        fireEvent.click(screen.getByRole('menuitem', { name: 'One' }));
        fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
        expect(onClickOutside).not.toHaveBeenCalled();
        fireEvent.keyDown(document.body, { key: 'Escape' });
        expect(onClickOutside).toHaveBeenCalledOnce();
    });

    it('calls onClickOutside when Escape is pressed', () => {
        const onClickOutside = vi.fn();
        renderModal({ onClickOutside });
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
        expect(onClickOutside).toHaveBeenCalledTimes(1);
    });

    it('leaves Tab to a dialog that was opened on top of it', () => {
        const dialogs = (
            <>
                <Modal active>
                    <button>Behind</button>
                </Modal>
                <Modal active>
                    <input aria-label="First" />
                    <input aria-label="Second" />
                </Modal>
            </>
        );
        render(dialogs);
        screen.getByLabelText('First').focus();
        // The browser moves the focus by itself, unless somebody stops it.
        expect(fireEvent.keyDown(screen.getByLabelText('First'), { key: 'Tab' })).toBe(true);
        expect(screen.getByLabelText('First')).toHaveFocus();
    });

    it('goes round the controls that Tab really stops at', () => {
        render(
            <Modal active>
                <button>Start</button>
                <input type="radio" name="size" aria-label="Small" defaultChecked />
                <input type="radio" name="size" aria-label="Large" />
                <button tabIndex={-1}>Never</button>
            </Modal>,
        );
        screen.getByLabelText('Small').focus();
        fireEvent.keyDown(screen.getByLabelText('Small'), { key: 'Tab' });
        expect(screen.getByRole('button', { name: 'Start' })).toHaveFocus();
        fireEvent.keyDown(screen.getByRole('button', { name: 'Start' }), { key: 'Tab', shiftKey: true });
        expect(screen.getByLabelText('Small')).toHaveFocus();
    });

    // The same place has the focus after a click on plain text in the dialog.
    it('takes the focus when nothing in it can, and closes with Escape from there', () => {
        const onClickOutside = vi.fn();
        render(
            <Modal active onClickOutside={onClickOutside}>
                <ModalBody>Only text.</ModalBody>
            </Modal>,
        );
        const wrapper = screen.getByRole('dialog').parentElement as HTMLElement;
        expect(wrapper).toHaveFocus();
        fireEvent.keyDown(wrapper, { key: 'Escape' });
        expect(onClickOutside).toHaveBeenCalledOnce();
    });

    it('unmounts after the exit animation once active becomes false', async () => {
        const { rerender } = renderModal();
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        rerender(
            <Modal active={false}>
                <ModalBody>
                    <ModalHeader>
                        <ModalTitle>Create Token</ModalTitle>
                    </ModalHeader>
                </ModalBody>
            </Modal>,
        );
        await waitFor(() => {
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        });
    });

    // ── Focus management ──

    it('moves focus to the first focusable element on open (Cancel)', () => {
        renderModal();
        expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    });

    it('honours initialFocusRef', () => {
        function Wrapper() {
            const ref = useRef<HTMLButtonElement>(null);
            return (
                <Modal active initialFocusRef={ref}>
                    <ModalBody>
                        <ModalHeader>
                            <ModalTitle>Initial Focus</ModalTitle>
                        </ModalHeader>
                    </ModalBody>
                    <ModalActions>
                        <ModalAction variant="secondary">Cancel</ModalAction>
                        <ModalAction ref={ref}>Submit</ModalAction>
                    </ModalActions>
                </Modal>
            );
        }
        render(<Wrapper />);
        expect(screen.getByRole('button', { name: 'Submit' })).toHaveFocus();
    });

    it('locks body scroll while open', () => {
        renderModal();
        expect(document.body.style.overflow).toBe('hidden');
    });

    // ── Sub-components / DOM structure ──

    it('renders the documented sub-component data attributes', () => {
        renderModal();
        expect(document.querySelector('[data-oxobz-modal-body]')).toBeInTheDocument();
        expect(document.querySelector('[data-oxobz-modal-header]')).toBeInTheDocument();
        expect(document.querySelector('[data-oxobz-modal-title]')).toBeInTheDocument();
        expect(document.querySelector('[data-oxobz-modal-subtitle]')).toBeInTheDocument();
        expect(document.querySelector('[data-oxobz-modal-actions]')).toBeInTheDocument();
        expect(document.querySelectorAll('[data-oxobz-modal-action]')).toHaveLength(2);
    });

    it('renders ModalInset with its data attribute', () => {
        render(
            <Modal active>
                <ModalBody>
                    <ModalInset>Inset content</ModalInset>
                </ModalBody>
            </Modal>,
        );
        const inset = document.querySelector('[data-oxobz-modal-inset]');
        expect(inset).toBeInTheDocument();
        expect(inset).toHaveTextContent('Inset content');
    });

    // ── ModalAction (built on Button) ──

    it('renders each ModalAction as a Button with type=button', () => {
        renderModal();
        const actions = document.querySelectorAll('[data-oxobz-modal-action]');
        actions.forEach((action) => {
            expect(action).toHaveAttribute('data-oxobz-button');
            expect(action).toHaveAttribute('type', 'button');
        });
    });

    it('disables a ModalAction when disabled is set', () => {
        render(
            <Modal active>
                <ModalBody>
                    <ModalHeader>
                        <ModalTitle>Modal</ModalTitle>
                    </ModalHeader>
                </ModalBody>
                <ModalActions>
                    <ModalAction variant="secondary">Cancel</ModalAction>
                    <ModalAction disabled>Submit</ModalAction>
                </ModalActions>
            </Modal>,
        );
        expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled();
    });

    it('applies the fullWidth class to a full-width action', () => {
        render(
            <Modal active>
                <ModalBody>
                    <ModalHeader>
                        <ModalTitle>Modal</ModalTitle>
                    </ModalHeader>
                </ModalBody>
                <ModalActions>
                    <ModalAction fullWidth>Cancel</ModalAction>
                </ModalActions>
            </Modal>,
        );
        expect(screen.getByRole('button', { name: 'Cancel' }).className).toContain('fullWidth');
    });

    // ── className / ref ──

    it('appends a custom className on the dialog', () => {
        renderModal({ className: 'custom-modal' });
        const dialog = screen.getByRole('dialog');
        expect(dialog.className).toContain('modal');
        expect(dialog.className).toContain('custom-modal');
    });

    it('applies the width prop as an inline pixel style', () => {
        renderModal({ width: 480 });
        expect(screen.getByRole('dialog')).toHaveStyle({ width: '480px' });
        // Default width.
        renderModal();
        expect(screen.getAllByRole('dialog')[1]).toHaveStyle({ width: '540px' });
    });

    it('forwards a ref to the dialog element', () => {
        const ref = createRef<HTMLDivElement>();
        render(
            <Modal active ref={ref}>
                <ModalBody>
                    <ModalHeader>
                        <ModalTitle>Modal</ModalTitle>
                    </ModalHeader>
                </ModalBody>
            </Modal>,
        );
        expect(ref.current).toBeInstanceOf(HTMLDivElement);
        expect(ref.current).toHaveAttribute('data-oxobz-modal');
    });

    // ── Compound + displayName ──

    it('exposes sub-components as compound members', () => {
        expect(Modal.Body).toBe(ModalBody);
        expect(Modal.Header).toBe(ModalHeader);
        expect(Modal.Title).toBe(ModalTitle);
        expect(Modal.Subtitle).toBe(ModalSubtitle);
        expect(Modal.Inset).toBe(ModalInset);
        expect(Modal.Actions).toBe(ModalActions);
        expect(Modal.Action).toBe(ModalAction);
    });

    it('has the expected displayNames', () => {
        expect(Modal.displayName).toBe('Modal');
        expect(ModalBody.displayName).toBe('ModalBody');
        expect(ModalHeader.displayName).toBe('ModalHeader');
        expect(ModalTitle.displayName).toBe('ModalTitle');
        expect(ModalSubtitle.displayName).toBe('ModalSubtitle');
        expect(ModalInset.displayName).toBe('ModalInset');
        expect(ModalActions.displayName).toBe('ModalActions');
        expect(ModalAction.displayName).toBe('ModalAction');
    });

    it('lets the page scroll again when two modals close together', async () => {
        const pair = (open: boolean) => (
            <>
                <Modal active={open}>One</Modal>
                <Modal active={open}>Two</Modal>
            </>
        );
        const { rerender } = render(pair(true));
        expect(document.body.style.overflow).toBe('hidden');
        rerender(pair(false));
        await waitFor(() => expect(document.body.style.overflow).toBe(''));
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('leaves the focus with a dialog that opened in the meantime', async () => {
        const steps = (first: boolean) => (
            <>
                <button>Opener</button>
                <Modal active={first}>
                    <button>Next</button>
                </Modal>
                <Modal active={!first}>
                    <input aria-label="Name" />
                </Modal>
            </>
        );
        const { rerender } = render(steps(true));
        rerender(steps(false));
        expect(screen.getByLabelText('Name')).toHaveFocus();
        await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1));
        expect(screen.getByLabelText('Name')).toHaveFocus();
    });

    it('goes back to what opened the first of two modals that took turns', async () => {
        const page = (open: number) => (
            <>
                <button>Opener</button>
                <Modal active={open === 1}>
                    <button>Next</button>
                </Modal>
                <Modal active={open === 2}>
                    <button>Done</button>
                </Modal>
            </>
        );
        const { rerender } = render(page(0));
        screen.getByText('Opener').focus();
        rerender(page(1));
        rerender(page(2));
        await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1));
        rerender(page(0));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(screen.getByText('Opener')).toHaveFocus();
    });

    it('focuses the first field that can be seen, or the one with autoFocus', () => {
        const { unmount } = render(
            <Modal active>
                <input type="hidden" name="id" value="7" />
                <input aria-label="Name" />
            </Modal>,
        );
        expect(screen.getByLabelText('Name')).toHaveFocus();
        unmount();
        render(
            <Modal active>
                <a href="/help">Help</a>
                <input aria-label="Email" autoFocus />
            </Modal>,
        );
        expect(screen.getByLabelText('Email')).toHaveFocus();
    });

    it('goes back to what opened it, also when it is only in the page while it is open', () => {
        const page = (open: boolean) => (
            <>
                <button>Opener</button>
                {open && (
                    <Modal active>
                        <input aria-label="Email" autoFocus />
                    </Modal>
                )}
            </>
        );
        const { rerender } = render(page(false));
        screen.getByText('Opener').focus();
        rerender(page(true));
        expect(screen.getByLabelText('Email')).toHaveFocus();
        rerender(page(false));
        expect(screen.getByText('Opener')).toHaveFocus();
    });

    it('does not scroll when it closes: that may be another page by then', async () => {
        const scrollTo = vi.spyOn(window, 'scrollTo');
        const { rerender } = renderModal();
        rerender(<Modal active={false} />);
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(scrollTo).not.toHaveBeenCalled();
        scrollTo.mockRestore();
    });

    it('closes with Escape from a cmdk field, which calls itself expanded at all times', () => {
        const onClickOutside = vi.fn();
        const field = (state: string) => (
            <Modal active onClickOutside={onClickOutside}>
                <input aria-expanded aria-label="Period" cmdk-input="" data-state={state} role="combobox" />
            </Modal>
        );
        const { rerender } = render(field('open'));
        fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' });
        expect(onClickOutside).not.toHaveBeenCalled();
        rerender(field('closed'));
        fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' });
        expect(onClickOutside).toHaveBeenCalledOnce();
    });

    it('leaves the keys to an alert and a list of somebody else on top of it', () => {
        const onClickOutside = vi.fn();
        render(
            <>
                <Modal active onClickOutside={onClickOutside}>
                    Text
                </Modal>
                <div role="alertdialog">
                    <button>Sure</button>
                </div>
                <div role="listbox">
                    <button>Pick</button>
                </div>
            </>,
        );
        for (const button of [screen.getByText('Sure'), screen.getByText('Pick')]) {
            button.focus();
            expect(fireEvent.keyDown(button, { key: 'Tab' })).toBe(true);
            fireEvent.keyDown(button, { key: 'Escape' });
            expect(button).toHaveFocus();
        }
        expect(onClickOutside).not.toHaveBeenCalled();
    });
});
