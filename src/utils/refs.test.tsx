import { useEffect, useRef, version, type ReactElement, type Ref } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { formatRangeLabel } from '../components/Calendar/calendar-dates';
import {
    Breadcrumb,
    BreadcrumbItem,
    Browser,
    Calendar,
    Combobox,
    Feedback,
    MenuButton,
    MenuContainer,
    MiddleTruncate,
    Modal,
    Scroller,
    Slider,
    Video,
} from '../index';

/** Components that keep a ref of their own next to the one they are given. */
const withRef: Record<string, (ref: Ref<never>) => ReactElement> = {
    Combobox: (ref) => <Combobox aria-label="Fruit" options={[]} ref={ref} />,
    Feedback: (ref) => <Feedback label="docs" ref={ref} />,
    MenuButton: (ref) => (
        <MenuContainer>
            <MenuButton ref={ref}>Actions</MenuButton>
        </MenuContainer>
    ),
    MiddleTruncate: (ref) => <MiddleTruncate ref={ref} value="a-long-file-name.tsx" />,
    Modal: (ref) => (
        <Modal active onClickOutside={() => {}} ref={ref}>
            Text
        </Modal>
    ),
    Scroller: (ref) => <Scroller ref={ref}>Text</Scroller>,
    Slider: (ref) => <Slider aria-label="Volume" ref={ref} />,
    Video: (ref) => <Video height={90} lazy={false} ref={ref} src="a.mp4" width={160} />,
};

const isReact18 = version.startsWith('18.');

describe.skipIf(isReact18)('a ref function that returns its own cleanup (React 19)', () => {
    it.each(Object.keys(withRef))('%s runs the cleanup and never calls the function with null', (name) => {
        const cleanup = vi.fn();
        const ref = vi.fn((_node: Element | null) => cleanup);
        const { unmount } = render(withRef[name](ref));
        expect(ref).toHaveBeenCalled();
        unmount();
        for (const [node] of ref.mock.calls) expect(node).toBeInstanceOf(HTMLElement);
        expect(cleanup).toHaveBeenCalledTimes(ref.mock.calls.length);
    });
});

describe('a page that comes from the server', () => {
    const range = { start: new Date('2026-08-03T20:00:00Z'), end: new Date('2026-08-05T20:00:00Z') };
    const day = range.start.toLocaleDateString(undefined, { dateStyle: 'medium' });

    it.each([
        ['an open Modal', withRef.Modal(null), 'Text'],
        ['a range in the Calendar', <Calendar value={range} />, formatRangeLabel(range)],
        ['a day in the Calendar', <Calendar selectionMode="single" value={range} />, day],
        [
            'a preset until today in the Calendar',
            <Calendar presetKey="week" presets={{ week: { text: 'Week', start: range.start } }} />,
            'Aug',
        ],
    ])('is taken over with %s, wherever the visitor lives', async (_, page, text) => {
        const onRecoverableError = vi.fn();
        const box = document.body.appendChild(document.createElement('div'));
        box.innerHTML = renderToString(page);
        const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
        // The label may not hold anything that depends on the place or the day.
        expect(box).not.toHaveTextContent(/\d/);
        const root = await act(async () => hydrateRoot(box, page, { onRecoverableError }));
        expect(document.body).toHaveTextContent(text);
        expect(onRecoverableError).not.toHaveBeenCalled();
        expect(errors).not.toHaveBeenCalled();
        await act(async () => root.unmount());
        box.remove();
        errors.mockRestore();
    });
});

describe('a Modal that is open from the start', () => {
    it('has its content for the first effect of the component around it', () => {
        const seen = vi.fn();
        function Page() {
            const field = useRef<HTMLInputElement>(null);
            useEffect(() => seen(field.current), []);
            return (
                <Modal active>
                    <input ref={field} />
                </Modal>
            );
        }
        render(<Page />);
        expect(seen).toHaveBeenCalledWith(expect.any(HTMLInputElement));
    });
});

describe('a form', () => {
    it('is not sent by the buttons that only open or copy something', () => {
        render(
            <>
                <Calendar />
                <Feedback label="docs" />
                <Browser address="example.com" />
                <Breadcrumb type="menu">
                    <BreadcrumbItem>Home</BreadcrumbItem>
                </Breadcrumb>
            </>,
        );
        const buttons = screen.getAllByRole('button');
        expect(buttons).toHaveLength(4);
        for (const button of buttons) expect(button).toHaveAttribute('type', 'button');
    });
});
