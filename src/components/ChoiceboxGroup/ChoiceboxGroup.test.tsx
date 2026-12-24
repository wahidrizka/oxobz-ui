import { createRef } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { DisabledContext } from '../../utils/disabled-context';
import { ChoiceboxGroup, ChoiceboxGroupItem } from './ChoiceboxGroup';

/** Two plain items used across tests */
const twoItems = (
    <>
        <ChoiceboxGroup.Item title="Trial" description="Free for two weeks" value="trial" />
        <ChoiceboxGroup.Item title="Pro" description="Get started now" value="pro" />
    </>
);

/** The tile (its <fieldset>) that shows this title */
const tileOf = (title: string) =>
    screen.getByText(title).closest<HTMLElement>('[data-slot="choicebox-group-item"]');

describe('ChoiceboxGroup — radio mode (default)', () => {
    // ── Rendering ──

    it('renders with role="radiogroup" by default', () => {
        render(<ChoiceboxGroup label="plan">{twoItems}</ChoiceboxGroup>);
        expect(screen.getByRole('radiogroup')).toBeInTheDocument();
    });

    it('renders one radio input per item', () => {
        render(<ChoiceboxGroup label="plan">{twoItems}</ChoiceboxGroup>);
        expect(screen.getAllByRole('radio')).toHaveLength(2);
    });

    it('all radio inputs share the same generated name', () => {
        const { container } = render(
            <ChoiceboxGroup label="plan">{twoItems}</ChoiceboxGroup>,
        );
        const inputs = container.querySelectorAll('input');
        expect(inputs[0].getAttribute('name')).toContain('choicebox-name-');
        expect(inputs[0].getAttribute('name')).toBe(inputs[1].getAttribute('name'));
    });

    it('name replaces the generated name', () => {
        render(
            <ChoiceboxGroup label="plan" name="billing">
                {twoItems}
            </ChoiceboxGroup>,
        );
        for (const radio of screen.getAllByRole('radio')) {
            expect(radio).toHaveAttribute('name', 'billing');
        }
    });

    it('applies custom className to the root', () => {
        render(
            <ChoiceboxGroup label="plan" className="my-custom">
                {twoItems}
            </ChoiceboxGroup>,
        );
        expect(screen.getByRole('radiogroup').className).toContain('my-custom');
    });

    it('applies listClassName to the inner ul', () => {
        const { container } = render(
            <ChoiceboxGroup label="plan" listClassName="flex-row">
                {twoItems}
            </ChoiceboxGroup>,
        );
        expect(container.querySelector('ul')?.className).toContain('flex-row');
    });

    it('forwards extra HTML attributes to the root div', () => {
        render(
            <ChoiceboxGroup label="plan" data-testid="grp" id="plans">
                {twoItems}
            </ChoiceboxGroup>,
        );
        const group = screen.getByTestId('grp');
        expect(group).toHaveAttribute('id', 'plans');
        expect(group).toHaveAttribute('role', 'radiogroup');
    });

    // ── Selection ──

    it('checks the radio whose value matches the group value', () => {
        const { container } = render(
            <ChoiceboxGroup label="plan" value="pro" onChange={() => { }}>
                {twoItems}
            </ChoiceboxGroup>,
        );
        expect(container.querySelector('input[value="pro"]')).toBeChecked();
        expect(container.querySelector('input[value="trial"]')).not.toBeChecked();
    });

    it('marks only the selected tile', () => {
        render(
            <ChoiceboxGroup label="plan" value="pro" onChange={() => { }}>
                {twoItems}
            </ChoiceboxGroup>,
        );
        expect(tileOf('Pro')?.className).toContain('selected');
        expect(tileOf('Trial')?.className).not.toContain('selected');
    });

    it('clicking anywhere on a tile calls onChange with the string value', () => {
        const onChange = vi.fn();
        render(
            <ChoiceboxGroup label="plan" value="trial" onChange={onChange}>
                {twoItems}
            </ChoiceboxGroup>,
        );
        fireEvent.click(screen.getByText('Get started now'));
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledWith('pro');
    });
});

describe('ChoiceboxGroup — checkbox mode', () => {
    it('renders with role="group"', () => {
        render(
            <ChoiceboxGroup label="plan" type="checkbox">
                {twoItems}
            </ChoiceboxGroup>,
        );
        expect(screen.getByRole('group')).toBeInTheDocument();
    });

    it('renders one checkbox input per item', () => {
        render(
            <ChoiceboxGroup label="plan" type="checkbox">
                {twoItems}
            </ChoiceboxGroup>,
        );
        expect(screen.getAllByRole('checkbox')).toHaveLength(2);
    });

    it('checks every checkbox whose value is in the array value', () => {
        const { container } = render(
            <ChoiceboxGroup
                label="plan"
                type="checkbox"
                value={['trial', 'pro']}
                onChange={() => { }}
            >
                {twoItems}
            </ChoiceboxGroup>,
        );
        expect(container.querySelector('input[value="trial"]')).toBeChecked();
        expect(container.querySelector('input[value="pro"]')).toBeChecked();
    });

    it('clicking an unchecked tile calls onChange with the value appended', () => {
        const onChange = vi.fn();
        render(
            <ChoiceboxGroup label="plan" type="checkbox" value={['trial']} onChange={onChange}>
                {twoItems}
            </ChoiceboxGroup>,
        );
        fireEvent.click(screen.getByText('Pro'));
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledWith(['trial', 'pro']);
    });

    it('clicking a checked tile calls onChange with the value removed', () => {
        const onChange = vi.fn();
        render(
            <ChoiceboxGroup label="plan" type="checkbox" value={['trial', 'pro']} onChange={onChange}>
                {twoItems}
            </ChoiceboxGroup>,
        );
        fireEvent.click(screen.getByText('Trial'));
        expect(onChange).toHaveBeenCalledWith(['pro']);
    });

    it('treats an undefined value as an empty array when toggling', () => {
        const onChange = vi.fn();
        render(
            <ChoiceboxGroup label="plan" type="checkbox" onChange={onChange}>
                {twoItems}
            </ChoiceboxGroup>,
        );
        fireEvent.click(screen.getByText('Trial'));
        expect(onChange).toHaveBeenCalledWith(['trial']);
    });
});

describe('ChoiceboxGroup — label & showLabel', () => {
    it('without showLabel, the label becomes aria-label and is not visible text', () => {
        render(<ChoiceboxGroup label="Select a plan">{twoItems}</ChoiceboxGroup>);
        expect(screen.getByRole('radiogroup')).toHaveAttribute(
            'aria-label',
            'Select a plan',
        );
        expect(screen.queryByText('Select a plan')).toBeNull();
    });

    it('with showLabel, the visible text names the group', () => {
        render(
            <ChoiceboxGroup label="Select a plan" showLabel>
                {twoItems}
            </ChoiceboxGroup>,
        );
        const group = screen.getByRole('radiogroup', { name: 'Select a plan' });
        expect(group).not.toHaveAttribute('aria-label');
        expect(screen.getByText('Select a plan').id).toBe(
            group.getAttribute('aria-labelledby'),
        );
    });

    it('takes its name from the page as well', () => {
        render(
            <>
                <h2 id="title">Pick a plan</h2>
                <ChoiceboxGroup aria-labelledby="title" />
                <ChoiceboxGroup aria-label="Billing" type="checkbox" />
            </>,
        );
        expect(screen.getByRole('radiogroup', { name: 'Pick a plan' })).toBeInTheDocument();
        expect(screen.getByRole('group', { name: 'Billing' })).toBeInTheDocument();
    });

    it('forwards ref to the group', () => {
        const ref = createRef<HTMLDivElement>();
        render(<ChoiceboxGroup label="Plan" ref={ref} />);
        expect(ref.current).toBe(screen.getByRole('radiogroup', { name: 'Plan' }));
    });
});

describe('ChoiceboxGroup — required', () => {
    it('sets no aria-required by default', () => {
        render(<ChoiceboxGroup label="plan">{twoItems}</ChoiceboxGroup>);
        expect(screen.getByRole('radiogroup')).not.toHaveAttribute('aria-required');
    });

    it('required sets aria-required="true"', () => {
        render(
            <ChoiceboxGroup label="plan" required>
                {twoItems}
            </ChoiceboxGroup>,
        );
        expect(screen.getByRole('radiogroup')).toHaveAttribute('aria-required', 'true');
    });

    it('leaves aria-required off a multi-select, whose role does not support it', () => {
        render(
            <ChoiceboxGroup label="plan" required type="checkbox">
                {twoItems}
            </ChoiceboxGroup>,
        );
        expect(screen.getByRole('group')).not.toHaveAttribute('aria-required');
    });
});

describe('ChoiceboxGroup — disabled', () => {
    it('group disabled disables every item', () => {
        const onChange = vi.fn();
        render(
            <ChoiceboxGroup label="plan" disabled onChange={onChange}>
                {twoItems}
            </ChoiceboxGroup>,
        );
        for (const input of screen.getAllByRole('radio')) {
            expect(input).toBeDisabled();
        }
        expect(tileOf('Trial')?.className).toContain('disabled');
        expect(tileOf('Pro')?.className).toContain('disabled');

        fireEvent.click(screen.getByText('Pro'));
        expect(onChange).not.toHaveBeenCalled();
    });

    it('per-item disabled disables only that item', () => {
        const onChange = vi.fn();
        const { container } = render(
            <ChoiceboxGroup label="plan" onChange={onChange}>
                <ChoiceboxGroup.Item title="Trial" value="trial" disabled />
                <ChoiceboxGroup.Item title="Pro" value="pro" />
            </ChoiceboxGroup>,
        );
        expect(container.querySelector('input[value="trial"]')).toBeDisabled();
        expect(container.querySelector('input[value="pro"]')).not.toBeDisabled();

        fireEvent.click(screen.getByText('Trial'));
        expect(onChange).not.toHaveBeenCalled();

        fireEvent.click(screen.getByText('Pro'));
        expect(onChange).toHaveBeenCalledWith('pro');
    });

    it('item disabled={false} does not escape a disabled group', () => {
        const { container } = render(
            <ChoiceboxGroup label="plan" disabled>
                <ChoiceboxGroup.Item title="Pro" value="pro" disabled={false} />
            </ChoiceboxGroup>,
        );
        expect(container.querySelector('input[value="pro"]')).toBeDisabled();
    });

    it('a disabled tile is not marked as selected, even when it is', () => {
        const { container } = render(
            <ChoiceboxGroup label="plan" disabled value="pro">
                {twoItems}
            </ChoiceboxGroup>,
        );
        expect(container.querySelector('input[value="pro"]')).toBeChecked();
        expect(tileOf('Pro')?.className).not.toContain('selected');
    });

    it('a native <fieldset disabled> around the group disables the tiles', () => {
        const onChange = vi.fn();
        render(
            <fieldset disabled>
                <ChoiceboxGroup label="plan" onChange={onChange}>
                    {twoItems}
                </ChoiceboxGroup>
            </fieldset>,
        );
        for (const input of screen.getAllByRole('radio')) {
            expect(input).toBeDisabled();
        }
        // The tile is a <fieldset> itself, which is what lets CSS see this
        expect(tileOf('Pro')).toBeDisabled();
        fireEvent.click(screen.getByText('Pro'));
        expect(onChange).not.toHaveBeenCalled();
    });

    it('a disabled Fieldset around the group disables the tiles', () => {
        render(
            <DisabledContext.Provider value>
                <ChoiceboxGroup disabled={false} label="plan" value="pro">
                    {twoItems}
                </ChoiceboxGroup>
            </DisabledContext.Provider>,
        );
        for (const input of screen.getAllByRole('radio')) {
            expect(input).toBeDisabled();
        }
        expect(tileOf('Pro')).toHaveClass('disabled');
        expect(tileOf('Pro')).not.toHaveClass('selected');
    });

    it('greys its own texts only, not those of a group in its content', () => {
        render(
            <ChoiceboxGroup label="plan" value="pro">
                <ChoiceboxGroup.Item disabled interactiveContent title="Pro" value="pro">
                    <ChoiceboxGroup label="region">
                        <ChoiceboxGroup.Item title="Jakarta" value="jkt" />
                    </ChoiceboxGroup>
                </ChoiceboxGroup.Item>
            </ChoiceboxGroup>,
        );
        expect(screen.getByText('Pro').parentElement).toHaveClass('muted');
        expect(screen.getByText('Jakarta').parentElement).not.toHaveClass('muted');
    });

    it('disabledReason explains a disabled tile in a tooltip', async () => {
        render(
            <ChoiceboxGroup label="plan">
                <ChoiceboxGroup.Item
                    disabled
                    disabledReason="Available on Pro"
                    title="Trial"
                    value="trial"
                />
            </ChoiceboxGroup>,
        );
        const trigger = tileOf('Trial')?.firstElementChild as HTMLElement;
        expect(trigger.tagName).toBe('DIV');
        expect(screen.queryByText('Available on Pro')).toBeNull();

        fireEvent.pointerEnter(trigger);
        expect(await screen.findByText('Available on Pro')).toBeInTheDocument();
    });

    it('disabledReason adds nothing while the tile is enabled', () => {
        render(
            <ChoiceboxGroup label="plan">
                <ChoiceboxGroup.Item
                    disabledReason="Available on Pro"
                    title="Trial"
                    value="trial"
                />
            </ChoiceboxGroup>,
        );
        expect(tileOf('Trial')?.firstElementChild?.tagName).toBe('LABEL');
    });
});

describe('ChoiceboxGroup.Item', () => {
    it.each(['radio', 'checkbox'] as const)('has the %s tile structure of production', (type) => {
        const { container } = render(
            <ChoiceboxGroup label="plan" type={type}>
                <ChoiceboxGroup.Item title="Trial" description="Free" value="trial" />
            </ChoiceboxGroup>,
        );
        const tile = container.querySelector('ul > li > fieldset[role="presentation"]');
        const input = container.querySelector('input') as HTMLInputElement;
        expect(tile).toBe(tileOf('Trial'));
        expect(input.id).toMatch(/^choicebox-item-/);

        // One label for the whole tile, none inside it
        const labels = container.querySelectorAll('label');
        expect(labels).toHaveLength(1);
        expect(labels[0].parentElement).toBe(tile);
        expect(labels[0]).toHaveAttribute('for', input.id);
        expect(labels[0]).toContainElement(input);

        const slots = [...container.querySelectorAll('[data-slot]')].map((e) =>
            e.getAttribute('data-slot'),
        );
        expect(slots.filter((slot) => slot !== 'radio')).toEqual([
            'choicebox-group',
            'choicebox-group-list',
            'choicebox-group-item',
            'choicebox-group-item-option',
            'choicebox-group-item-title-description',
            'choicebox-group-item-title',
            'choicebox-group-item-description',
        ]);
    });

    it('title and description name the input together', () => {
        render(<ChoiceboxGroup label="plan">{twoItems}</ChoiceboxGroup>);
        expect(
            screen.getByRole('radio', { name: 'Trial Free for two weeks' }),
        ).toBeInTheDocument();
    });

    it.each([undefined, null])('with description={%s}, the title alone names the input', (none) => {
        const { container } = render(
            <ChoiceboxGroup label="plan">
                <ChoiceboxGroup.Item title="Bare" description={none} value="bare" />
            </ChoiceboxGroup>,
        );
        expect(screen.getByRole('radio', { name: 'Bare' })).toBeInTheDocument();
        expect(
            container.querySelector('[data-slot="choicebox-group-item-description"]'),
        ).toBeNull();
    });

    it('puts the control after the text, or before it with controlPosition="start"', () => {
        const { container, rerender } = render(
            <ChoiceboxGroup label="plan">
                <ChoiceboxGroup.Item title="Trial" value="trial" />
            </ChoiceboxGroup>,
        );
        const option = () =>
            container.querySelector('[data-slot="choicebox-group-item-option"]');
        expect(option()?.lastElementChild).toHaveAttribute('data-slot', 'radio');

        rerender(
            <ChoiceboxGroup controlPosition="start" label="plan">
                <ChoiceboxGroup.Item title="Trial" value="trial" />
            </ChoiceboxGroup>,
        );
        expect(option()?.firstElementChild).toHaveAttribute('data-slot', 'radio');
    });

    // ── Content ──

    it('shows children inside the label while the item is selected', () => {
        render(
            <ChoiceboxGroup label="plan" value="trial" onChange={() => { }}>
                <ChoiceboxGroup.Item title="Trial" value="trial" contentClassName="my-content">
                    Extra content
                </ChoiceboxGroup.Item>
            </ChoiceboxGroup>,
        );
        const content = screen.getByText('Extra content');
        expect(content).toHaveAttribute('data-slot', 'choicebox-group-item-content');
        expect(content.tagName).toBe('SPAN');
        expect(content.className).toContain('my-content');
        expect(content.parentElement?.tagName).toBe('LABEL');
    });

    it('keeps children out of the DOM while the item is NOT selected', () => {
        render(
            <ChoiceboxGroup label="plan">
                <ChoiceboxGroup.Item title="Trial" value="trial">
                    Extra content
                </ChoiceboxGroup.Item>
            </ChoiceboxGroup>,
        );
        expect(screen.queryByText('Extra content')).not.toBeInTheDocument();
    });

    it('interactiveContent keeps children outside the label, so using them does not toggle the tile', () => {
        const onChange = vi.fn();
        render(
            <ChoiceboxGroup label="plan" type="checkbox" value={['trial']} onChange={onChange}>
                <ChoiceboxGroup.Item interactiveContent title="Trial" value="trial">
                    <button type="button">Configure</button>
                </ChoiceboxGroup.Item>
            </ChoiceboxGroup>,
        );
        const button = screen.getByRole('button', { name: 'Configure' });
        expect(button.closest('label')).toBeNull();
        expect(tileOf('Trial')).toContainElement(button);
        fireEvent.click(button);
        expect(onChange).not.toHaveBeenCalled();
    });

    // ── Props ──

    it('applies custom className to the tile', () => {
        render(
            <ChoiceboxGroup label="plan">
                <ChoiceboxGroup.Item title="Trial" value="trial" className="my-item" />
            </ChoiceboxGroup>,
        );
        expect(tileOf('Trial')?.className).toContain('my-item');
    });

    it('forwards extra attributes and the ref to the input', () => {
        const ref = vi.fn();
        render(
            <ChoiceboxGroup label="plan">
                <ChoiceboxGroup.Item
                    aria-invalid
                    id="trial-input"
                    ref={ref}
                    title="Trial"
                    value="trial"
                />
            </ChoiceboxGroup>,
        );
        const input = screen.getByRole('radio');
        expect(input).toHaveAttribute('aria-invalid', 'true');
        expect(input).toHaveAttribute('id', 'trial-input');
        expect(screen.getByText('Trial').closest('label')).toHaveAttribute('for', 'trial-input');
        expect(ref).toHaveBeenCalledWith(input);
    });

    it('checked wins over the value of the group', () => {
        render(
            <ChoiceboxGroup label="plan" value="pro">
                <ChoiceboxGroup.Item checked title="Trial" value="trial" />
            </ChoiceboxGroup>,
        );
        expect(screen.getByRole('radio')).toBeChecked();
    });

    it('renders outside a group as an unselected radio', () => {
        render(<ChoiceboxGroup.Item title="Orphan" value="orphan" />);
        expect(screen.getByRole('radio', { name: 'Orphan' })).not.toBeChecked();
    });
});

describe('ChoiceboxGroup — exports', () => {
    it('ChoiceboxGroupItem is the same component as ChoiceboxGroup.Item', () => {
        expect(ChoiceboxGroupItem).toBe(ChoiceboxGroup.Item);
    });

    it('has displayName "ChoiceboxGroup"', () => {
        expect(ChoiceboxGroup.displayName).toBe('ChoiceboxGroup');
    });

    it('Item has displayName "ChoiceboxGroup.Item"', () => {
        expect(ChoiceboxGroup.Item.displayName).toBe('ChoiceboxGroup.Item');
    });

    it('tells the group as well when an item has its own onChange', () => {
        const onGroup = vi.fn();
        const onItem = vi.fn();
        render(
            <ChoiceboxGroup label="Plan" onChange={onGroup} type="radio" value="a">
                <ChoiceboxGroup.Item title="Pro" value="a" />
                <ChoiceboxGroup.Item onChange={onItem} title="Team" value="b" />
            </ChoiceboxGroup>,
        );
        fireEvent.click(screen.getByRole('radio', { name: 'Team' }));
        expect(onItem).toHaveBeenCalledOnce();
        expect(onGroup).toHaveBeenCalledWith('b');
    });
});
