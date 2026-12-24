import { act, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { Toasts } from '../Toast';
import { Browser } from './Browser';

/** Outer div (only the inline container type) and the frame inside it. */
function parts(container: HTMLElement) {
    const outer = container.firstElementChild as HTMLElement;
    return { outer, frame: outer.firstElementChild as HTMLElement };
}

describe('Browser', () => {
    describe('frame', () => {
        it('sits in a div that carries nothing but the inline container type', () => {
            // Production writes `style="container-type:inline-size"` on a div without a class.
            const { container } = render(<Browser />);
            const { outer, frame } = parts(container);
            expect(outer.style.containerType).toBe('inline-size');
            expect(outer.getAttribute('class')).toBeNull();
            expect(frame.className).toBe('browser');
        });

        it('takes className, style, ref and every other prop', () => {
            const ref = createRef<HTMLDivElement>();
            const { container } = render(
                <Browser ref={ref} className="mine" id="b" style={{ marginTop: 4 }} data-testid="x" />,
            );
            const { outer, frame } = parts(container);
            expect(ref.current).toBe(frame);
            expect(frame.className).toBe('browser mine');
            expect(frame.id).toBe('b');
            expect(frame.style.marginTop).toBe('4px');
            expect(frame.getAttribute('data-testid')).toBe('x');
            expect(outer.attributes).toHaveLength(1);
        });

        it('draws children under the header, not in it', () => {
            const { container } = render(
                <Browser>
                    <p>Hello</p>
                </Browser>,
            );
            const { frame } = parts(container);
            const header = frame.querySelector('[data-oxobz-browser-header-root="true"]');
            expect(frame.firstElementChild).toBe(header);
            expect(header?.contains(screen.getByText('Hello'))).toBe(false);
        });

        it('has the three dots and the three navigation icons', () => {
            const { container } = render(<Browser />);
            expect(container.querySelector('.trafficLights')?.children).toHaveLength(3);
            expect(container.querySelectorAll('.navIcons svg')).toHaveLength(3);
        });
    });

    describe('address bar', () => {
        it.each([
            ['vercel.com', 'vercel.com'],
            ['https://www.vercel.com', 'vercel.com'],
            ['http://vercel.com/', 'vercel.com'],
            ['https://vercel.com/docs/', 'vercel.com/docs'],
        ])('shows %s as %s', (address, shown) => {
            const { container } = render(<Browser address={address} />);
            expect(container.querySelector('.addressText')?.textContent).toBe(shown);
        });

        it('is drawn without an address too', () => {
            const { container } = render(<Browser />);
            expect(container.querySelector('.addressText')?.textContent).toBe('');
            expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
        });
    });

    describe('copy button', () => {
        const writeText = vi.fn<(text: string) => Promise<void>>();
        const click = async () => {
            fireEvent.click(screen.getByRole('button'));
            await act(async () => {});
        };
        const wait = (ms: number) => act(async () => vi.advanceTimersByTime(ms));

        beforeEach(() => {
            vi.useFakeTimers();
            writeText.mockReset().mockResolvedValue(undefined);
            vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
        });

        afterEach(() => {
            vi.unstubAllGlobals();
            vi.useRealTimers();
        });

        it('copies the full address and is called "Copied" for one second', async () => {
            render(<Browser address="https://www.vercel.com/" />);
            await click();
            expect(writeText).toHaveBeenCalledWith('https://www.vercel.com/');
            expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
            await wait(999);
            expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
            await wait(1);
            expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
        });

        it('starts the second over when it is clicked again', async () => {
            render(<Browser address="vercel.com" />);
            await click();
            await wait(700);
            await click();
            await wait(700);
            expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
            await wait(300);
            expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
        });

        it('clears its timer when it unmounts', async () => {
            const { unmount } = render(<Browser address="vercel.com" />);
            await click();
            expect(vi.getTimerCount()).toBe(1);
            unmount();
            expect(vi.getTimerCount()).toBe(0);
        });

        it.each([
            ['the browser refuses', { writeText: () => Promise.reject(new Error('denied')) }],
            ['there is no Clipboard API', undefined],
        ])('shows an error toast when %s', async (_, clipboard) => {
            vi.stubGlobal('navigator', { ...navigator, clipboard });
            render(
                <>
                    <Browser address="vercel.com" />
                    <Toasts />
                </>,
            );
            await click();
            await wait(50);
            expect(document.body).toHaveTextContent('Failed to copy to clipboard');
            expect(screen.getByLabelText('Copy')).toBeInTheDocument();
        });

        // In production the check mark then stays for good: the click stopped its timer.
        it('takes the check mark away when a second click is refused', async () => {
            render(<Browser address="vercel.com" />);
            await click();
            writeText.mockRejectedValueOnce(new Error('denied'));
            await click();
            expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
        });

        it('leaves the clipboard alone without an address', async () => {
            render(<Browser />);
            await click();
            expect(writeText).not.toHaveBeenCalled();
            expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
        });

        it('copies an empty address as it is, like production', async () => {
            render(<Browser address="" />);
            await click();
            expect(writeText).toHaveBeenCalledWith('');
            expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
        });

        it('is a tiny square tertiary Button', () => {
            render(<Browser address="vercel.com" />);
            expect(screen.getByRole('button').className).toBe('button tiny tertiary shape copyButton');
        });
    });

    it('has the displayName "Browser"', () => {
        expect(Browser.displayName).toBe('Browser');
    });
});
