import { act, fireEvent, render, screen, waitFor, type RenderOptions } from '@testing-library/react';
import { createRef, StrictMode, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DialogContext, takeInDialogs } from '../../utils/dialog-context';
import { Calendar } from '../Calendar';
import { Menu, MenuButton, MenuContainer, MenuItem } from '../Menu';
import {
    Modal,
    ModalAction,
    ModalActions,
    ModalBody,
    ModalHeader,
    ModalInset,
    ModalSubtitle,
    ModalTitle,
    type ModalProps,
} from './Modal';

const content = (
    <>
        <ModalBody>
            <ModalHeader>
                <ModalTitle>Create Token</ModalTitle>
                <ModalSubtitle>Enter a unique name.</ModalSubtitle>
            </ModalHeader>
        </ModalBody>
        <ModalActions>
            <ModalAction variant="secondary">Cancel</ModalAction>
            <ModalAction>Submit</ModalAction>
        </ModalActions>
    </>
);

const dialog = () => screen.getByRole('dialog');
const settle = (ms = 20) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));

/** Renders an open Modal and waits until it has faded in and has the focus. */
async function renderModal(props: Partial<ModalProps> = {}) {
    const onClickOutside = vi.fn();
    const result = render(
        <Modal active onClickOutside={onClickOutside} {...props}>
            {props.children ?? content}
        </Modal>,
    );
    await settle();
    return { ...result, onClickOutside };
}

/** A page with a button that opens the Modal around `children`. */
function Page({ children, ...props }: Partial<ModalProps>) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button onClick={() => setOpen(true)}>Open</button>
            <Modal active={open} onClickOutside={() => setOpen(false)} {...props}>
                {children}
                <ModalActions>
                    <ModalAction onClick={() => setOpen(false)}>Done</ModalAction>
                </ModalActions>
            </Modal>
        </>
    );
}

async function openPage(children?: ReactNode, props: Partial<ModalProps> = {}, options: RenderOptions = {}) {
    render(<Page {...props}>{children}</Page>, options);
    const opener = screen.getByRole('button', { name: 'Open' });
    opener.focus();
    fireEvent.click(opener);
    await settle();
    return opener;
}

/** Two dialogs next to each other in the page. */
const two = (first: Partial<ModalProps>, second: Partial<ModalProps>) => (
    <>
        <button>Opener</button>
        <Modal active={false} {...first} />
        <Modal active={false} {...second} />
    </>
);

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('Modal', () => {
    // ── In the page ──

    it('lies over the page while it is active', async () => {
        const { rerender } = await renderModal();
        expect(dialog()).toHaveAttribute('data-oxobz-modal');
        expect(dialog()).toHaveAttribute('aria-modal', 'true');
        expect(dialog()).toHaveStyle({ opacity: 1, transform: 'scale(1)' });
        const layer = dialog().closest('body > div');
        expect(layer?.children[0].className).toContain('backdrop');
        expect(layer?.children[1].className).toContain('overlay');
        rerender(<Modal active={false} />);
        expect(dialog()).toHaveStyle({ opacity: 0 });
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('renders nothing while it is not active', () => {
        render(<Modal active={false}>{content}</Modal>);
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('calls onAnimationDone once it has gone', async () => {
        const onAnimationDone = vi.fn();
        const { rerender } = await renderModal({ activeRenderDelay: 30, onAnimationDone });
        await settle(30);
        rerender(<Modal active={false} activeRenderDelay={30} onAnimationDone={onAnimationDone} />);
        expect(onAnimationDone).not.toHaveBeenCalled();
        await waitFor(() => expect(onAnimationDone).toHaveBeenCalledOnce());
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('waits for activeRenderDelay before it appears', async () => {
        await renderModal({ activeRenderDelay: 600 });
        expect(dialog()).toHaveStyle({ opacity: 0 });
        await waitFor(() => expect(dialog()).toHaveStyle({ opacity: 1 }), { timeout: 4000 });
    });

    it('keeps the page from scrolling until it has gone', async () => {
        const { rerender } = await renderModal();
        expect(document.documentElement.style.overflow).toBe('clip');
        expect(document.body.style.overflow).toBe('clip');
        rerender(<Modal active={false} />);
        expect(document.body.style.overflow).toBe('clip');
        await waitFor(() => expect(document.body.style.overflow).toBe(''));
    });

    it('is named after its title', async () => {
        const { rerender } = await renderModal();
        expect(dialog()).toHaveAccessibleName('Create Token');
        rerender(
            <Modal active>
                <ModalTitle id="mine">Delete Token</ModalTitle>
            </Modal>,
        );
        expect(dialog()).toHaveAttribute('aria-labelledby', 'mine');
        rerender(<Modal active />);
        expect(dialog()).not.toHaveAttribute('aria-labelledby');
    });

    // ── Leaving ──

    it('hands the press beside the dialog to onClickOutside, on the way down', async () => {
        const { onClickOutside } = await renderModal();
        fireEvent.pointerDown(dialog());
        fireEvent.pointerDown(screen.getByRole('button', { name: 'Cancel' }));
        expect(onClickOutside).not.toHaveBeenCalled();
        fireEvent.pointerDown(document.querySelector('.overlay') as Element);
        expect(onClickOutside).toHaveBeenCalledOnce();
        expect(onClickOutside.mock.calls[0][0].type).toBe('pointerdown');
    });

    it('leaves a press on something that lies over it alone', async () => {
        const { onClickOutside } = await renderModal();
        for (const [name, value] of [
            ['data-oxobz-toast', ''],
            ['role', 'listbox'],
            ['role', 'dialog'],
        ]) {
            const layer = document.body.appendChild(document.createElement('div'));
            layer.setAttribute(name, value);
            fireEvent.pointerDown(layer);
            layer.remove();
        }
        expect(onClickOutside).not.toHaveBeenCalled();
    });

    it('only listens in root, when that is given', async () => {
        const root = document.body.appendChild(document.createElement('div'));
        const { onClickOutside } = await renderModal({ root });
        fireEvent.pointerDown(document.body);
        expect(onClickOutside).not.toHaveBeenCalled();
        fireEvent.pointerDown(root);
        expect(onClickOutside).toHaveBeenCalledOnce();
        root.remove();
    });

    it('leaves on Escape, unless something in it has used the key', async () => {
        const { onClickOutside } = await renderModal({
            children: <input onKeyDown={(event) => event.preventDefault()} />,
        });
        fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
        expect(onClickOutside).not.toHaveBeenCalled();
        fireEvent.keyDown(dialog(), { key: 'Escape' });
        expect(onClickOutside).toHaveBeenCalledOnce();
    });

    it('leaves a click and Escape in a menu that belongs to it to the menu', async () => {
        const { onClickOutside } = await renderModal({
            children: (
                <MenuContainer>
                    <MenuButton>Actions</MenuButton>
                    <Menu>
                        <MenuItem onClick={(event) => event.preventDefault()}>One</MenuItem>
                    </Menu>
                </MenuContainer>
            ),
        });
        fireEvent.click(screen.getByRole('button', { name: 'Actions' }));
        await settle();
        expect(screen.getByRole('menu')).toHaveFocus();
        fireEvent.pointerDown(screen.getByRole('menuitem'));
        fireEvent.click(screen.getByRole('menuitem'));
        fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
        expect(screen.getByRole('button', { name: 'Actions' })).toHaveAttribute('aria-expanded', 'false');
        expect(onClickOutside).not.toHaveBeenCalled();
        fireEvent.keyDown(document.body, { key: 'Escape' });
        expect(onClickOutside).toHaveBeenCalledOnce();
    });

    it('leaves on Escape from the preset box of a Calendar, which calls itself expanded at all times', async () => {
        const start = new Date(2026, 11, 1);
        const presets = { week: { text: 'First Week', start, end: new Date(2026, 11, 7) } };
        const { onClickOutside } = await renderModal({ children: <Calendar presets={presets} /> });
        const box = screen.getByRole('combobox');
        act(() => box.focus());
        fireEvent.click(box);
        fireEvent.keyDown(box, { key: 'Escape' });
        expect(onClickOutside).not.toHaveBeenCalled();
        await settle();
        expect(box).toHaveAttribute('aria-expanded', 'true');
        fireEvent.keyDown(box, { key: 'Escape' });
        expect(onClickOutside).toHaveBeenCalledOnce();
    });

    it('leaves on Escape while a section in it is open, which is no layer', async () => {
        const { onClickOutside } = await renderModal({ children: <button aria-expanded="true">Details</button> });
        fireEvent.keyDown(dialog(), { key: 'Escape' });
        expect(onClickOutside).toHaveBeenCalledOnce();
    });

    it('only closes the upper one of two', async () => {
        const lower = vi.fn();
        const upper = vi.fn();
        const pair = (active: boolean) =>
            two({ active: true, onClickOutside: lower }, { active, onClickOutside: upper });
        const { rerender } = render(pair(true));
        await settle();
        fireEvent.keyDown(document.body, { key: 'Escape' });
        fireEvent.pointerDown(document.querySelectorAll('.overlay')[1]);
        expect(upper).toHaveBeenCalledTimes(2);
        expect(lower).not.toHaveBeenCalled();
        rerender(pair(false));
        fireEvent.keyDown(document.body, { key: 'Escape' });
        expect(lower).toHaveBeenCalledOnce();
    });

    it.each([
        ['in the dialog', () => dialog()],
        ['on the page, once a button in the dialog has gone', () => document.body],
    ])('keeps Escape from a Drawer that it lies over, with the focus %s', async (_, target) => {
        const drawer = vi.fn();
        document.addEventListener('keydown', drawer);
        render(
            <div onKeyDown={drawer}>
                <Modal active />
            </div>,
        );
        await settle();
        fireEvent.keyDown(target(), { key: 'Escape' });
        expect(drawer).not.toHaveBeenCalled();
        document.removeEventListener('keydown', drawer);
    });

    it('keeps an Escape from the Drawer below that has closed a calendar over it', async () => {
        const drawer = vi.fn();
        render(
            <div onKeyDown={drawer}>
                <Modal active>
                    {createPortal(
                        <div role="dialog">
                            <input aria-label="Day" />
                        </div>,
                        document.body,
                    )}
                </Modal>
            </div>,
        );
        await settle();
        const close = (event: Event) => event.preventDefault();
        document.addEventListener('keydown', close, true);
        fireEvent.keyDown(screen.getByLabelText('Day'), { key: 'Escape' });
        expect(drawer).not.toHaveBeenCalled();
        document.removeEventListener('keydown', close, true);
        // This one has closed nothing yet, and may belong to a list that listens further out.
        fireEvent.keyDown(screen.getByLabelText('Day'), { key: 'Escape' });
        expect(drawer).toHaveBeenCalledOnce();
    });

    it('leaves the tint below a Drawer or a Sheet over it to that one', async () => {
        const { onClickOutside } = await renderModal();
        const tint = document.body.appendChild(document.createElement('div'));
        const { unmount } = render(<div aria-label="Sheet" role="dialog" tabIndex={-1} />);
        act(() => screen.getByLabelText('Sheet').focus());
        fireEvent.pointerDown(tint);
        expect(onClickOutside).not.toHaveBeenCalled();
        unmount();
        fireEvent.pointerDown(tint);
        expect(onClickOutside).toHaveBeenCalledOnce();
        tint.remove();
    });

    it('leaves the keys to a word that is being put together, in Japanese for example', async () => {
        const onEnterKeyPress = vi.fn();
        const { onClickOutside } = await renderModal({ onEnterKeyPress, children: <input /> });
        for (const key of ['Escape', 'Enter']) {
            fireEvent.keyDown(screen.getByRole('textbox'), { key, keyCode: 229 });
        }
        expect(onClickOutside).not.toHaveBeenCalled();
        expect(onEnterKeyPress).not.toHaveBeenCalled();
    });

    it('calls onEnterKeyPress for Enter in a field, and not for one in a menu', async () => {
        const onEnterKeyPress = vi.fn();
        await renderModal({
            onEnterKeyPress,
            children: (
                <>
                    <input />
                    {createPortal(<div aria-label="Actions" role="menu" />, document.body)}
                </>
            ),
        });
        fireEvent.keyDown(screen.getByRole('menu'), { key: 'Enter' });
        expect(onEnterKeyPress).not.toHaveBeenCalled();
        fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
        expect(onEnterKeyPress).toHaveBeenCalledOnce();
    });

    // ── The focus ──

    it('starts at the first field or button that is not an action', async () => {
        await openPage(<input defaultValue="Jane" />);
        const field = screen.getByRole<HTMLInputElement>('textbox');
        expect(field).toHaveFocus();
        expect([field.selectionStart, field.selectionEnd]).toEqual([0, 4]);
        // Tells a Combobox not to open its list.
        expect(field.dataset.dialog).toBe('true');
    });

    it('starts at the dialog itself when there are only actions, and goes on to the first one', async () => {
        await openPage();
        const trap = dialog().parentElement as HTMLElement;
        expect(trap).toHaveFocus();
        expect(fireEvent.keyDown(trap, { key: 'Tab' })).toBe(false);
        expect(screen.getByRole('button', { name: 'Done' })).toHaveFocus();
    });

    it.each([
        ['before it appears', { activeRenderDelay: 500 }],
        ['without the trap', { disableFocusTrap: true }],
    ])('starts at initialFocusRef, %s', async (_, props) => {
        function Wrapper() {
            const ref = useRef<HTMLButtonElement>(null);
            return (
                <Modal active initialFocusRef={ref} {...props}>
                    <input />
                    <ModalAction ref={ref}>Submit</ModalAction>
                </Modal>
            );
        }
        render(<Wrapper />);
        await settle();
        expect(screen.getByRole('button', { name: 'Submit' })).toHaveFocus();
    });

    it('sends the Tab key round', async () => {
        await openPage(
            <>
                <button disabled>Off</button>
                <button tabIndex={-1}>Skipped</button>
                <input aria-label="Name" />
            </>,
        );
        const field = screen.getByLabelText('Name');
        const done = screen.getByRole('button', { name: 'Done' });
        const tab = (from: HTMLElement, shiftKey = false) => {
            act(() => from.focus());
            return fireEvent.keyDown(from, { key: 'Tab', shiftKey });
        };
        // In between the browser moves the focus by itself.
        expect(tab(field)).toBe(true);
        expect(tab(done)).toBe(false);
        expect(field).toHaveFocus();
        expect(tab(field, true)).toBe(false);
        expect(done).toHaveFocus();
    });

    it('stops once at radio buttons that belong together', async () => {
        await renderModal({
            children: (
                <>
                    <input aria-label="A" defaultChecked name="plan" type="radio" />
                    <input aria-label="B" name="plan" type="radio" />
                </>
            ),
        });
        expect(fireEvent.keyDown(screen.getByLabelText('A'), { key: 'Tab' })).toBe(false);
    });

    it('takes the focus back when it goes beside the dialog, with the cursor where it was', async () => {
        const opener = await openPage(<input defaultValue="Jane" />);
        const field = screen.getByRole<HTMLInputElement>('textbox');
        field.setSelectionRange(4, 4);
        act(() => opener.focus());
        expect(field).toHaveFocus();
        expect(field.selectionStart).toBe(4);
    });

    it('leaves the Tab key and the focus to a dialog on top of it', async () => {
        const children = (
            <>
                <input aria-label="Name" />
                <button>OK</button>
            </>
        );
        render(two({ active: true, children: <button>Below</button> }, { active: true, children }));
        await settle();
        expect(screen.getByLabelText('Name')).toHaveFocus();
        expect(fireEvent.keyDown(screen.getByLabelText('Name'), { key: 'Tab' })).toBe(true);
        act(() => screen.getByRole('button', { name: 'Below' }).focus());
        expect(screen.getByLabelText('Name')).toHaveFocus();
    });

    it('leaves the focus to the guards of a Drawer over it, which send the Tab key round there', async () => {
        await renderModal({ children: <input /> });
        render(
            <div data-base-ui-portal="">
                <span data-testid="guard" tabIndex={0} />
            </div>,
        );
        act(() => screen.getByTestId('guard').focus());
        expect(screen.getByTestId('guard')).toHaveFocus();
    });

    it('keeps the Tab key in after something over it has gone with the focus', async () => {
        await renderModal({ children: <input /> });
        const { unmount } = render(<ul aria-label="List" role="listbox" tabIndex={-1} />);
        act(() => screen.getByLabelText('List').focus());
        unmount();
        expect(document.body).toHaveFocus();
        fireEvent.keyDown(document.body, { key: 'Tab' });
        expect(screen.getByRole('textbox')).toHaveFocus();
    });

    it('leaves the focus to a list that lies over it, but not to a Sheet around it', async () => {
        const { container } = render(
            <div aria-label="Sheet" role="dialog" tabIndex={-1}>
                <div data-testid="inner" />
                <ul aria-label="List" role="listbox" tabIndex={-1} />
            </div>,
        );
        const containerRef = { current: screen.getByTestId('inner') };
        await renderModal({ containerRef, children: <input /> });
        act(() => screen.getByLabelText('List').focus());
        expect(screen.getByLabelText('List')).toHaveFocus();
        act(() => (container.firstElementChild as HTMLElement).focus());
        expect(screen.getByRole('textbox')).toHaveFocus();
    });

    it('gives the focus back once it has gone, and at once after Escape', async () => {
        const opener = await openPage(<input />);
        fireEvent.click(screen.getByRole('button', { name: 'Done' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        await waitFor(() => expect(opener).toHaveFocus());

        fireEvent.click(opener);
        await settle();
        expect(screen.getByRole('textbox')).toHaveFocus();
        await settle(100);
        fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
        await settle(5);
        expect(dialog()).toBeInTheDocument();
        expect(opener).toHaveFocus();
    });

    it.each([undefined, StrictMode])('lets a field take the focus with autoFocus, and still finds the way back', async (wrapper) => {
        const opener = await openPage(
            <>
                <input type="hidden" />
                <a href="/help">Help</a>
                <input autoFocus aria-label="Email" />
            </>,
            {},
            { wrapper },
        );
        expect(screen.getByLabelText('Email')).toHaveFocus();
        fireEvent.click(screen.getByRole('button', { name: 'Done' }));
        await waitFor(() => expect(opener).toHaveFocus());
    });

    it('makes room for another dialog: what is typed there stays, and the focus goes back to where it all began', async () => {
        const pair = (at: number) =>
            two(
                { active: at === 1, children: <button>Sign Up</button> },
                { active: at === 2, children: <input aria-label="Name" /> },
            );
        const { rerender } = render(pair(0));
        const opener = screen.getByRole('button', { name: 'Opener' });
        act(() => opener.focus());
        rerender(pair(1));
        await settle(400);
        rerender(pair(2));
        await settle();
        const field = screen.getByLabelText<HTMLInputElement>('Name');
        expect(field).toHaveFocus();
        fireEvent.change(field, { target: { value: 'Ada' } });
        const onBlur = vi.fn();
        field.addEventListener('blur', onBlur);
        // The first one leaves the page, and then looks for its way back.
        await settle(400);
        await settle();
        expect(screen.getAllByRole('dialog')).toHaveLength(1);
        expect(onBlur).not.toHaveBeenCalled();
        expect(field.selectionStart).toBe(3);
        rerender(pair(0));
        await waitFor(() => expect(opener).toHaveFocus());
    });

    it('gives the page back when two close together', async () => {
        const pair = (first: boolean, second: boolean) =>
            two({ active: first, children: <button>Delete</button> }, { active: second, children: <button>Sure</button> });
        const { rerender } = render(pair(false, false));
        const opener = screen.getByRole('button', { name: 'Opener' });
        act(() => opener.focus());
        rerender(pair(true, false));
        await settle(400);
        rerender(pair(true, true));
        await settle(400);
        expect(screen.getByRole('button', { name: 'Sure' })).toHaveFocus();
        rerender(pair(false, false));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        await waitFor(() => expect(opener).toHaveFocus());
        expect(document.body.style.overflow).toBe('');
    });

    it('goes back to the button of the menu that it was opened from', async () => {
        function Wrapper() {
            const [open, setOpen] = useState(false);
            return (
                <>
                    <MenuContainer>
                        <MenuButton>Actions</MenuButton>
                        <Menu>
                            <MenuItem onClick={() => setOpen(true)}>Delete</MenuItem>
                        </Menu>
                    </MenuContainer>
                    <Modal active={open} onClickOutside={() => setOpen(false)}>
                        <input />
                    </Modal>
                </>
            );
        }
        render(<Wrapper />);
        fireEvent.click(screen.getByRole('button', { name: 'Actions' }));
        await settle();
        fireEvent.click(screen.getByRole('menuitem'), { detail: 1 });
        await settle(450);
        expect(screen.getByRole('textbox')).toHaveFocus();
        fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
        await waitFor(() => expect(screen.getByRole('button', { name: 'Actions' })).toHaveFocus());
    });

    it('leaves the focus alone with disableFocusTrap', async () => {
        const opener = await openPage(<input />, { disableFocusTrap: true });
        expect(opener).toHaveFocus();
        expect(dialog().parentElement?.className).toContain('overlay');
    });

    // ── The parts ──

    it('marks its parts', async () => {
        await renderModal({ children: [content, <ModalInset key="inset">Inset</ModalInset>] });
        for (const part of ['body', 'header', 'title', 'subtitle', 'inset', 'actions', 'action']) {
            expect(document.querySelector(`[data-oxobz-modal-${part}]`)).toBeInTheDocument();
        }
    });

    it('takes the padding of the body in pixels or as CSS, or none', () => {
        const { container, rerender } = render(<ModalBody>Text</ModalBody>);
        const body = container.firstElementChild as HTMLElement;
        const padding = () => body.style.getPropertyValue('--modal-padding');
        expect(padding()).toBe('20px');
        rerender(<ModalBody padding={50}>Text</ModalBody>);
        expect(padding()).toBe('50px');
        rerender(<ModalBody padding="2rem">Text</ModalBody>);
        expect(padding()).toBe('2rem');
        expect(body.className).toContain('padded');
        rerender(<ModalBody padding={0}>Text</ModalBody>);
        expect(padding()).toBe('0px');
        expect(body.className).not.toContain('padded');
    });

    it('shows with a shadow that the body goes on above or below', () => {
        const seen = new Map<Element, (isIntersecting: boolean) => void>();
        vi.stubGlobal(
            'IntersectionObserver',
            class {
                constructor(private readonly notify: (entries: { isIntersecting: boolean }[]) => void) {}
                observe(element: Element) {
                    seen.set(element, (isIntersecting) => this.notify([{ isIntersecting }]));
                }
                disconnect() {}
            },
        );
        const { container } = render(<ModalBody>Text</ModalBody>);
        const body = container.firstElementChild as HTMLElement;
        const [, top, bottom] = Array.from(body.children);
        act(() => {
            seen.get(top)?.(true);
            seen.get(bottom)?.(false);
        });
        expect(body.className).toContain('hasMoreBelow');
        expect(body.className).not.toContain('hasMoreAbove');
        act(() => {
            seen.get(top)?.(false);
            seen.get(bottom)?.(true);
        });
        expect(body.className).not.toContain('hasMoreBelow');
        expect(body.className).toContain('hasMoreAbove');
    });

    it('centers the title, ends the body with the inset, and takes another element for the actions', () => {
        render(
            <>
                <ModalTitle center>Title</ModalTitle>
                <ModalInset last>Inset</ModalInset>
                <ModalActions as="div">Actions</ModalActions>
            </>,
        );
        expect(screen.getByText('Title').className).toContain('center');
        expect(screen.getByText('Inset').className).toContain('last');
        expect(screen.getByText('Actions').tagName).toBe('DIV');
    });

    it('renders an action as a small Button that does not send a form', () => {
        const onSubmit = vi.fn((event) => event.preventDefault());
        render(
            <form onSubmit={onSubmit}>
                <ModalAction>Cancel</ModalAction>
                <ModalAction fullWidth>Close</ModalAction>
                <ModalAction buttonType="submit">Send</ModalAction>
                <ModalAction loading>Wait</ModalAction>
            </form>,
        );
        const [cancel, close, send, wait] = screen.getAllByRole('button');
        expect(cancel).toHaveAttribute('data-oxobz-button');
        expect(cancel.className).toContain('small');
        expect(cancel.className).not.toContain('secondary');
        expect(close.className).toContain('fullWidth');
        expect(close.className).toContain('secondary');
        fireEvent.click(cancel);
        expect(onSubmit).not.toHaveBeenCalled();
        fireEvent.click(send);
        expect(onSubmit).toHaveBeenCalledOnce();
        expect(wait).toBeDisabled();
    });

    // ── Props ──

    it('takes a width, a style and classes', async () => {
        await renderModal({
            allowOverflow: true,
            className: 'mine',
            overlayBackdropClassname: 'behind',
            overlayClassname: 'around',
            sticky: true,
            style: { marginTop: 8 },
            width: 480,
        });
        expect(dialog()).toHaveStyle({ width: '480px', marginTop: '8px' });
        expect(dialog().className).toBe('modal sticky allowOverflow mine');
        expect(document.querySelector('.overlay')?.className).toContain('around');
        expect(document.querySelector('.backdrop')?.className).toContain('behind');
    });

    it('is 540 pixels wide by default', async () => {
        await renderModal();
        expect(dialog()).toHaveStyle({ width: '540px' });
    });

    it('renders into another element with containerRef', async () => {
        const box = document.body.appendChild(document.createElement('div'));
        await renderModal({ containerRef: { current: box } });
        expect(box).toContainElement(dialog());
        box.remove();
    });

    it('renders into the modal Sheet around it, and closes before that does', async () => {
        const portalContainer = { current: document.body.appendChild(document.createElement('div')) };
        const onClickOutside = vi.fn();
        // The Sheet keeps itself open by preventing the default of the key.
        const keepOpen = (event: Event) => event.preventDefault();
        document.addEventListener('keydown', keepOpen, true);
        render(
            <DialogContext.Provider value={{ portalContainer }}>
                <Modal active onClickOutside={onClickOutside} />
            </DialogContext.Provider>,
        );
        await settle();
        expect(portalContainer.current).toContainElement(dialog());
        fireEvent.keyDown(dialog(), { key: 'Escape' });
        expect(onClickOutside).toHaveBeenCalledOnce();
        document.removeEventListener('keydown', keepOpen, true);
        portalContainer.current.remove();
    });

    it('moves into a modal Sheet that the page renders beside it, but not once it is open', async () => {
        const sheet = document.body.appendChild(document.createElement('div'));
        const open = () => {
            let close = () => {};
            act(() => {
                close = takeInDialogs(sheet);
            });
            return () => act(close);
        };
        const { unmount } = render(<Modal active>{content}</Modal>);
        const closeLater = open();
        await settle();
        expect(sheet).not.toContainElement(dialog());
        unmount();
        render(<Modal active>{content}</Modal>);
        await settle();
        expect(sheet).toContainElement(dialog());
        closeLater();
        sheet.remove();
    });

    it('forwards a ref to the dialog element', async () => {
        const ref = createRef<HTMLDivElement>();
        render(<Modal ref={ref} active />);
        await settle();
        expect(ref.current).toBe(dialog());
    });

    // ── On a phone ──

    describe('on a phone', () => {
        beforeEach(() => {
            vi.stubGlobal('matchMedia', (media: string) => ({
                matches: media.includes('max-width: 600px'),
                media,
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
            }));
        });

        it('is a sheet that is named and described by its header', async () => {
            await renderModal({ className: 'mine', drawerClassname: 'low', sticky: true, width: 480 });
            expect(dialog().className).toBe('sheet sticky mine low');
            expect(dialog()).toHaveAttribute('data-swipe-direction', 'down');
            expect(dialog()).toHaveAccessibleName('Create Token');
            expect(dialog()).toHaveAccessibleDescription('Enter a unique name.');
            expect(dialog().style.width).toBe('');
        });

        it('leaves on Escape, and calls onAnimationDone once', async () => {
            const onAnimationDone = vi.fn();
            await openPage(<input />, { onAnimationDone });
            expect(screen.getByRole('textbox')).toHaveFocus();
            fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
            await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
            await settle(400);
            expect(onAnimationDone).toHaveBeenCalledOnce();
        });

        it('takes a height, or cuts off what does not fit', async () => {
            const { rerender } = await renderModal({ drawerHeight: 300 });
            expect(dialog().style.height).toBe('300px');
            rerender(<Modal active drawerHeight="expand" />);
            expect(dialog().style.height).toBe('90dvh');
            rerender(<Modal active drawerHeight="max" drawerVerticalScroll={false} />);
            expect(dialog().style.height).toBe('100dvh');
            expect(dialog().className).toContain('noScroll');
        });

        it('gives the focus back, also after a field with autoFocus', async () => {
            const opener = await openPage(<input autoFocus />);
            expect(screen.getByRole('textbox')).toHaveFocus();
            fireEvent.click(screen.getByRole('button', { name: 'Done' }));
            await waitFor(() => expect(opener).toHaveFocus());
        });

        it('leaves Escape to something in it that has used the key, and to the Sheet around it', async () => {
            const { onClickOutside } = await renderModal({
                children: <input onKeyDown={(event) => event.preventDefault()} />,
            });
            fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
            expect(onClickOutside).not.toHaveBeenCalled();
            const keepOpen = (event: Event) => event.preventDefault();
            window.addEventListener('keydown', keepOpen, true);
            fireEvent.keyDown(dialog(), { key: 'Escape' });
            expect(onClickOutside).toHaveBeenCalledOnce();
            window.removeEventListener('keydown', keepOpen, true);
        });

        it.each([
            ['a sheet', true],
            ['a dialog', false],
        ])('opens over %s, gives the page back with it, and closes alone', async (_, drawer) => {
            const lower = vi.fn();
            const upper = vi.fn();
            const page = (isLower: boolean, isUpper: boolean) => (
                <>
                    <button>Opener</button>
                    <Modal active={isLower} drawer={drawer} onClickOutside={lower}>
                        <button>Below</button>
                        <Modal active={isUpper} onClickOutside={upper}>
                            <input />
                        </Modal>
                    </Modal>
                </>
            );
            const { rerender } = render(page(false, false));
            const opener = screen.getByRole('button', { name: 'Opener' });
            act(() => opener.focus());
            const open = async () => {
                rerender(page(true, false));
                await settle();
                rerender(page(true, true));
                await settle();
            };
            await open();
            expect(screen.getByRole('textbox')).toHaveFocus();
            rerender(page(false, false));
            await waitFor(() => expect(opener).toHaveFocus());

            await open();
            // The tint of its own catches a tap beside it.
            const tints = document.querySelectorAll('.sheetBackdrop');
            expect(tints).toHaveLength(drawer ? 2 : 1);
            fireEvent.pointerDown(tints[tints.length - 1]);
            fireEvent.click(tints[tints.length - 1], { detail: 1 });
            expect(upper).toHaveBeenCalledOnce();
            // The focus may have dropped to the page.
            fireEvent.keyDown(document.body, { key: 'Escape' });
            expect(upper).toHaveBeenCalledTimes(2);
            expect(lower).not.toHaveBeenCalled();
        });

        it('stays a dialog with drawer={false}', async () => {
            await renderModal({ drawer: false });
            expect(dialog()).toHaveStyle({ width: '540px' });
            expect(dialog()).toHaveAccessibleName('Create Token');
        });

        it('has the drawer of a menu above it', async () => {
            await renderModal({
                children: (
                    <MenuContainer>
                        <MenuButton>Actions</MenuButton>
                        <Menu>
                            <MenuItem>One</MenuItem>
                        </Menu>
                    </MenuContainer>
                ),
            });
            fireEvent.click(screen.getByRole('button', { name: 'Actions' }));
            await settle();
            expect(screen.getByRole('menu').closest('.viewport')?.className).toContain('nested');
        });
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
});
