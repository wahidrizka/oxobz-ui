import { createRef } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SecretValue } from './SecretValue';

const KEY = 'vck_8n9kedHaNEJxqDW26Hrf';

describe('SecretValue', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('is masked, and says so to screen readers', () => {
        const { container } = render(<SecretValue label="API Key" value={KEY} />);
        const value = container.querySelector('code');
        expect(value).toHaveTextContent('vck_********6Hrf');
        expect(value).toHaveAttribute('aria-hidden', 'true');
        expect(container).toHaveTextContent('API Key hidden, ending in 6Hrf');
        expect(container.innerHTML).not.toContain(KEY);
    });

    it('does without a ResizeObserver, which the tests of a page may lack', () => {
        vi.stubGlobal('ResizeObserver', undefined);
        const { container } = render(<SecretValue label="API Key" value={KEY} />);
        expect(container.querySelector('code')).toBeInTheDocument();
    });

    it('gives nothing of a short value away', () => {
        const { container } = render(<SecretValue label="API Key" value="short-key-12" />);
        expect(container.querySelector('code')).toHaveTextContent('************');
        expect(container).not.toHaveTextContent('ending in');
    });

    it('shows and hides the value, and masks the next one again', () => {
        const { container, rerender } = render(<SecretValue label="API Key" value={KEY} />);
        fireEvent.click(screen.getByRole('button', { name: 'Show API Key' }));
        expect(container.querySelector('code')).toHaveTextContent(KEY);
        expect(container.querySelector('code')).not.toHaveAttribute('aria-hidden');
        rerender(<SecretValue label="API Key" value={`${KEY}-new`} />);
        expect(container.querySelector('code')).toHaveTextContent('vck_********-new');
        rerender(<SecretValue label="API Key" value={KEY} />);
        fireEvent.click(screen.getByRole('button', { name: 'Hide API Key' }));
        expect(container.querySelector('code')).toHaveTextContent('vck_********6Hrf');
    });

    it('copies the whole value while it is masked, and reports it', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
        const onCopySuccess = vi.fn();
        render(<SecretValue label="API Key" onCopySuccess={onCopySuccess} value={KEY} />);
        fireEvent.click(screen.getByRole('button', { name: 'Copy API Key' }));
        await waitFor(() => expect(onCopySuccess).toHaveBeenCalledOnce());
        expect(writeText).toHaveBeenCalledWith(KEY);
    });

    it('says when copying failed, until it works', async () => {
        const writeText = vi.fn().mockRejectedValueOnce(new Error('no')).mockResolvedValue(undefined);
        vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
        document.execCommand = () => false;
        const onCopyError = vi.fn();
        render(<SecretValue label="API Key" onCopyError={onCopyError} value={KEY} />);
        fireEvent.click(screen.getByRole('button', { name: 'Copy API Key' }));
        expect(await screen.findByText('Failed to copy API Key. Try again or show it.')).toBeInTheDocument();
        expect(onCopyError).toHaveBeenCalledOnce();
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Copy API Key' }));
        });
        expect(screen.queryByText(/Failed to copy/)).toBeNull();
    });

    it('counts copying by hand only when all of it was selected', () => {
        const onCopySuccess = vi.fn();
        const { container } = render(<SecretValue defaultRevealed label="API Key" onCopySuccess={onCopySuccess} value={KEY} />);
        const selected = vi.spyOn(document, 'getSelection');
        const value = container.querySelector('code') as HTMLElement;
        selected.mockReturnValue({ toString: () => 'vck_' } as Selection);
        fireEvent.copy(value);
        expect(onCopySuccess).not.toHaveBeenCalled();
        selected.mockReturnValue({ toString: () => KEY } as Selection);
        fireEvent.copy(value);
        expect(onCopySuccess).toHaveBeenCalledOnce();
    });

    it('fades the ends where more of the value waits', () => {
        const { container } = render(<SecretValue defaultRevealed label="API Key" value={KEY} />);
        const value = container.querySelector('code') as HTMLElement;
        // jsdom drops a gradient it cannot read: look at what is written, not at what it keeps.
        const written = vi.spyOn(value.style, 'maskImage', 'set');
        vi.spyOn(value, 'scrollWidth', 'get').mockReturnValue(500);
        vi.spyOn(value, 'clientWidth', 'get').mockReturnValue(200);
        fireEvent.scroll(value);
        expect(written).toHaveBeenLastCalledWith(
            expect.stringMatching(/^linear-gradient\(to right, black 0, .*transparent 100%\)$/),
        );
        value.scrollLeft = 300;
        fireEvent.scroll(value);
        expect(written).toHaveBeenLastCalledWith(
            expect.stringMatching(/^linear-gradient\(to right, transparent 0px, .*black 100%\)$/),
        );
    });

    it('waits for a secret that is being created', () => {
        const ref = createRef<HTMLDivElement>();
        const { container } = render(<SecretValue ref={ref} className="mine" label="API Key" loading />);
        expect(ref.current).toHaveAttribute('aria-busy', 'true');
        expect(ref.current).toHaveClass('mine');
        expect(container.querySelector('code')).toBeNull();
        expect(screen.getByRole('button', { name: 'Show API Key' })).toBeDisabled();
        expect(screen.getByText('Creating API Key…')).toHaveAttribute('role', 'status');
    });
});
