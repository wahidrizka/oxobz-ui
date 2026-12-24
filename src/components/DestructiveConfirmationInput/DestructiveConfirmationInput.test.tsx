import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DestructiveConfirmationInput } from './DestructiveConfirmationInput';

describe('DestructiveConfirmationInput', () => {
    it('names the field after the sentence with the phrase in it', () => {
        const { rerender } = render(<DestructiveConfirmationInput verificationPhrase="my-site.com" />);
        expect(screen.getByRole('textbox', { name: 'To confirm, type “my-site.com”' })).toBeInTheDocument();
        rerender(<DestructiveConfirmationInput verificationLabel="domain name" verificationPhrase="my-site.com" />);
        const field = screen.getByLabelText('To confirm, type the domain name “my-site.com”');
        fireEvent.click(screen.getByText('my-site.com'));
        expect(field.id).toBe(screen.getByText('my-site.com').closest('label')?.htmlFor);
    });

    it('keeps the browser from changing the phrase or what is typed', () => {
        const { container } = render(<DestructiveConfirmationInput verificationPhrase="my-site" />);
        const field = screen.getByRole('textbox');
        expect(field).toHaveAttribute('autocomplete', 'off');
        expect(field).toHaveAttribute('autocorrect', 'off');
        expect(field).toHaveAttribute('autocapitalize', 'none');
        expect(field).toHaveAttribute('spellcheck', 'false');
        for (const element of [container.firstChild, container.querySelector('label'), screen.getByText('my-site'), field]) {
            expect(element).toHaveAttribute('translate', 'no');
        }
        expect(screen.getByText('my-site')).toHaveAttribute('dir', 'ltr');
    });

    it('is an Input for the rest: value, error, id, disabled, handlers, ref; the class goes on the whole', () => {
        const ref = createRef<HTMLInputElement>();
        const onChange = vi.fn();
        const { container, rerender } = render(
            <DestructiveConfirmationInput ref={ref} className="mine" id="phrase" onChange={onChange} value="my" verificationPhrase="my-site" />,
        );
        expect(ref.current).toBe(screen.getByRole('textbox'));
        expect(ref.current).toHaveValue('my');
        expect(ref.current?.id).toBe('phrase');
        expect(container.firstChild).toHaveClass('mine');
        fireEvent.change(screen.getByRole('textbox'), { target: { value: 'my-' } });
        expect(onChange).toHaveBeenCalledOnce();
        rerender(<DestructiveConfirmationInput disabled error="Doesn’t match." onChange={onChange} value="my" verificationPhrase="my-site" />);
        expect(screen.getByRole('textbox')).toBeDisabled();
        expect(screen.getByText('Doesn’t match.')).toBeInTheDocument();
    });
});
