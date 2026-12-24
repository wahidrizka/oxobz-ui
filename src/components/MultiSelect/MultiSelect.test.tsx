import { createRef, useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DialogContext } from '../../utils/dialog-context';
import {
    MultiSelectContent,
    MultiSelectRoot,
    MultiSelectRow,
    MultiSelectTrigger,
    type MultiSelectRootProps,
    type MultiSelectRowProps,
} from './MultiSelect';

const NAMES = ['Design System', 'Components', 'Design Tokens'];

interface ExampleProps extends MultiSelectRootProps {
    start?: string[];
    row?: Partial<MultiSelectRowProps>;
    disabled?: string[];
}

function Example({ start = [], row, disabled = [], ...root }: ExampleProps) {
    const [selected, setSelected] = useState(start);
    const toggle = (name: string) =>
        setSelected((now) => (now.includes(name) ? now.filter((other) => other !== name) : [...now, name]));
    return (
        <MultiSelectRoot {...root}>
            <MultiSelectTrigger>{selected.length} selected</MultiSelectTrigger>
            <MultiSelectContent>
                {NAMES.map((name) => (
                    <MultiSelectRow
                        key={name}
                        checked={selected.includes(name)}
                        disabled={disabled.includes(name)}
                        name={name}
                        onChange={() => toggle(name)}
                        onSelectAll={() => setSelected(NAMES)}
                        onSelectOnly={() => setSelected([name])}
                        selectedCount={selected.length}
                        totalCount={NAMES.length}
                        {...row}
                    />
                ))}
            </MultiSelectContent>
        </MultiSelectRoot>
    );
}

const open = () => fireEvent.click(screen.getByRole('button', { name: /selected$/ }));
const press = (key: string) => fireEvent.keyDown(document.activeElement ?? document.body, { key });
const checked = () => screen.getAllByRole<HTMLInputElement>('checkbox').filter((box) => box.checked).map((box) => box.name);
const rows = () => screen.getAllByRole('button').filter((button) => 'multiSelectRowButton' in button.dataset);

describe('MultiSelect', () => {
    it('opens with a click and with the arrow down, and closes with Escape', async () => {
        render(<Example />);
        const trigger = screen.getByRole('button');
        open();
        expect(screen.getByRole('dialog')).toHaveFocus();
        press('Escape');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        fireEvent.keyDown(trigger, { key: 'ArrowDown' });
        expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('goes through the rows with the arrows, around the ends', () => {
        render(<Example />);
        open();
        press('ArrowDown');
        expect(rows()[0]).toHaveFocus();
        press('ArrowUp');
        expect(rows()[2]).toHaveFocus();
        press('ArrowDown');
        expect(rows()[0]).toHaveFocus();
    });

    it('passes a disabled row by, which can not have the focus', () => {
        render(<Example disabled={[NAMES[0], NAMES[1]]} />);
        open();
        press('ArrowDown');
        expect(rows()[2]).toHaveFocus();
        press('ArrowDown');
        expect(rows()[2]).toHaveFocus();
    });

    it('goes back to the trigger with Tab, unless something in the list takes it', async () => {
        const { rerender } = render(<Example />);
        const trigger = screen.getByRole('button');
        open();
        press('ArrowDown');
        expect(press('Tab')).toBe(false);
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        await waitFor(() => expect(trigger).toHaveFocus());

        rerender(<Example row={{ children: <span tabIndex={0}>Text</span> }} />);
        open();
        press('ArrowDown');
        expect(press('Tab')).toBe(true);
        expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('says whether a row without a hint is checked', () => {
        render(<Example row={{ showActionLabel: false }} />);
        open();
        press('ArrowDown');
        expect(document.activeElement).toHaveAttribute('aria-pressed', 'false');
        press('Enter');
        expect(document.activeElement).toHaveAttribute('aria-pressed', 'true');
    });

    it('names the list after the trigger, and tells the page whenever it opens or closes', async () => {
        const onOpenChange = vi.fn();
        render(<Example onOpenChange={onOpenChange} start={NAMES} />);
        fireEvent.keyDown(screen.getByRole('button'), { key: 'ArrowDown' });
        expect(screen.getByRole('dialog', { name: '3 selected' })).toBeInTheDocument();
        press('Escape');
        expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
    });

    it('can be opened from outside, and leaves the decision to the page then', () => {
        const onOpenChange = vi.fn();
        const { rerender } = render(<Example onOpenChange={onOpenChange} open={false} />);
        open();
        expect(onOpenChange).toHaveBeenCalledWith(true);
        expect(screen.queryByRole('dialog')).toBeNull();
        rerender(<Example onOpenChange={onOpenChange} open />);
        expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('puts the list into the modal Sheet around it, unless the page says where', () => {
        const sheet = document.body.appendChild(document.createElement('div'));
        render(
            <DialogContext.Provider value={{ portalContainer: { current: sheet } }}>
                <Example />
            </DialogContext.Provider>,
        );
        open();
        expect(sheet).toContainElement(screen.getByRole('dialog'));
        sheet.remove();
    });

    it('selects by the text what the hint says: this one, only this one, or all', () => {
        render(<Example />);
        open();
        fireEvent.click(rows()[0]);
        expect(checked()).toEqual(['Design System']);
        expect(rows()[1]).toHaveAccessibleName('Components. Only');
        fireEvent.click(rows()[1]);
        expect(checked()).toEqual(['Components']);
        expect(rows()[1]).toHaveAccessibleName('Components. Check All');
        fireEvent.click(rows()[1]);
        expect(checked()).toEqual(NAMES);
        fireEvent.click(rows()[2]);
        expect(checked()).toEqual(['Design Tokens']);
    });

    it('checks and unchecks with the checkbox, by mouse and by arrow left', () => {
        render(<Example start={['Components']} />);
        open();
        fireEvent.click(screen.getAllByRole('checkbox')[0]);
        expect(checked()).toEqual(['Design System', 'Components']);
        press('ArrowDown');
        press('ArrowLeft');
        expect(rows()[0]).toHaveAccessibleName('Design System. Uncheck');
        press('Enter');
        expect(checked()).toEqual(['Components']);
        press('ArrowRight');
        press(' ');
        expect(checked()).toEqual(['Design System']);
    });

    it('names every checkbox after its row, without what a click on the text does', () => {
        render(<Example start={['Components']} />);
        open();
        expect(screen.getByRole('checkbox', { name: 'Design Tokens' })).toBeInTheDocument();
    });

    it('leaves a disabled row alone, and says nothing without a hint', () => {
        const onChange = vi.fn();
        render(<Example row={{ disabled: true, onChange, showActionLabel: false }} />);
        open();
        expect(rows()[0]).toBeDisabled();
        expect(rows()[0]).toHaveAccessibleName('Design System');
        fireEvent.click(rows()[0]);
        expect(onChange).not.toHaveBeenCalled();
    });

    it('passes refs, classes and handlers on, and renders on the server', () => {
        const onKeyDown = vi.fn();
        const trigger = createRef<HTMLButtonElement>();
        const content = createRef<HTMLDivElement>();
        const row = createRef<HTMLDivElement>();
        const page = (
            <MultiSelectRoot>
                <MultiSelectTrigger ref={trigger} className="t" onKeyDown={onKeyDown}>
                    1 selected
                </MultiSelectTrigger>
                <MultiSelectContent ref={content} className="c">
                    <MultiSelectRow ref={row} checked className="r" leading="*" name="a" onChange={() => {}} selectedCount={1} totalCount={2}>
                        A thing
                    </MultiSelectRow>
                </MultiSelectContent>
            </MultiSelectRoot>
        );
        expect(renderToString(page)).toContain('1 selected');
        render(page);
        fireEvent.keyDown(screen.getByRole('button'), { key: 'ArrowDown' });
        expect(onKeyDown).toHaveBeenCalledOnce();
        expect(trigger.current).toHaveClass('t');
        expect(content.current).toHaveClass('c');
        expect(row.current).toHaveClass('r');
        expect(row.current).toHaveTextContent('*A thing');
    });
});
