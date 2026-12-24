'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { DestructiveConfirmationInput } from '../DestructiveConfirmationInput';
import { Error as ErrorMessage } from '../Error';
import { Modal, ModalAction, ModalActions, ModalBody, ModalHeader, ModalSubtitle, ModalTitle } from '../Modal';
import { Note, NoteContent } from '../Note';
import type { ButtonVariant } from '../Button';
import styles from './DestructiveActionModal.module.css';

export interface DestructiveActionModalProps {
    /** Whether the dialog is open. */
    open: boolean;
    /** The visitor wants to leave: the cancel button, Escape or a press beside the dialog. */
    onCancel: () => void;
    /** The phrase is typed and the visitor goes on. */
    onConfirm: () => void;
    title: ReactNode;
    /** What will happen, and to what. */
    description?: ReactNode;
    /** What can not be undone, in a red band. Leave it out when everything can. */
    irreversibleDescription?: ReactNode;
    /** What has to be typed before the button works. */
    verificationPhrase: string;
    /** What the phrase is, for example "project name". */
    verificationLabel?: string;
    /** Names the deed: "Delete Project". */
    confirmLabel: ReactNode;
    /** @default 'Cancel' */
    cancelLabel?: ReactNode;
    /** Look of the confirm button. @default 'error' */
    confirmVariant?: ButtonVariant;
    /**
     * The deed is under way: both buttons wait. The dialog stays until you close it, and Escape still
     * asks for that. Leave it open then if you want to show an `error`.
     */
    loading?: boolean;
    /** Why it failed, under the field. */
    error?: string | Error | null;
    /** @default 480 */
    width?: number | string;
    'data-testid'?: string;
}

/** Asks for a phrase to be typed before something is destroyed. */
export function DestructiveActionModal({
    open,
    onCancel,
    onConfirm,
    title,
    description,
    irreversibleDescription,
    verificationPhrase,
    verificationLabel,
    confirmLabel,
    cancelLabel = 'Cancel',
    confirmVariant = 'error',
    loading = false,
    error = null,
    width = 480,
    'data-testid': testId,
}: DestructiveActionModalProps) {
    const [typed, setTyped] = useState('');
    const [wasLeft, setWasLeft] = useState(false);
    const formRef = useRef<HTMLFormElement>(null);
    const matches = typed === verificationPhrase;
    const isWrong = wasLeft && typed !== '' && !matches;

    useEffect(() => {
        if (open) return;
        setTyped('');
        setWasLeft(false);
    }, [open]);

    // Also when a try has failed: the field was disabled meanwhile, and production leaves the focus nowhere.
    useEffect(() => {
        if (!open || loading) return;
        const frame = requestAnimationFrame(() => formRef.current?.querySelector('input')?.focus());
        return () => cancelAnimationFrame(frame);
    }, [open, loading]);

    const submit = (event: FormEvent) => {
        event.preventDefault();
        // React hands it on to a form of the page around the dialog, which would be sent as well.
        event.stopPropagation();
        if (matches && !loading) onConfirm();
    };
    const message = error instanceof Error ? error.message : error;

    return (
        <Modal active={open} data-testid={testId} onClickOutside={onCancel} width={width}>
            <form ref={formRef} onSubmit={submit}>
                <ModalBody>
                    <ModalHeader>
                        <ModalTitle>{title}</ModalTitle>
                        <ModalSubtitle>{description}</ModalSubtitle>
                    </ModalHeader>
                    <div className={styles.stack}>
                        {irreversibleDescription ? (
                            <Note fill variant="error">
                                <NoteContent>{irreversibleDescription}</NoteContent>
                            </Note>
                        ) : null}
                        <DestructiveConfirmationInput
                            disabled={loading}
                            error={
                                isWrong
                                    ? verificationLabel
                                        ? `The ${verificationLabel} must match exactly.`
                                        : 'Doesn’t match.'
                                    : null
                            }
                            onBlur={() => setWasLeft(true)}
                            onChange={(event) => setTyped(event.target.value)}
                            value={typed}
                            verificationLabel={verificationLabel}
                            verificationPhrase={verificationPhrase}
                        />
                        {message ? <ErrorMessage>{message}</ErrorMessage> : null}
                    </div>
                </ModalBody>
                <ModalActions>
                    <ModalAction disabled={loading} onClick={onCancel} variant="secondary">
                        {cancelLabel}
                    </ModalAction>
                    <ModalAction
                        buttonType="submit"
                        disabled={!matches || loading}
                        loading={loading}
                        variant={confirmVariant}
                    >
                        {confirmLabel}
                    </ModalAction>
                </ModalActions>
            </form>
        </Modal>
    );
}
