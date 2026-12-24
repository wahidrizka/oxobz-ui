import { fireEvent, render, screen } from '@testing-library/react';
import { createRef, type AnchorHTMLAttributes } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Entity, EntityContent, EntityList } from './Entity';

describe('Entity', () => {
    // ── Element ──

    it('renders an li around a section, with nothing of its own on it but the class', () => {
        const { container } = render(<Entity>Row</Entity>);
        const row = container.firstElementChild;
        expect(row?.tagName).toBe('LI');
        expect(row?.getAttributeNames()).toEqual(['class']);
        expect(row?.children).toHaveLength(1);
        expect(row?.firstElementChild?.tagName).toBe('SECTION');
    });

    it('is a button as soon as it has an onClick', () => {
        const onClick = vi.fn();
        render(<Entity onClick={onClick}>Row</Entity>);
        const row = screen.getByRole('button', { name: 'Row' });
        expect(row.className).toContain('button');
        fireEvent.click(row);
        expect(onClick).toHaveBeenCalledOnce();
    });

    it('as wins over the onClick', () => {
        const { container } = render(
            <Entity as="li" onClick={() => {}}>
                Row
            </Entity>,
        );
        expect(container.firstElementChild?.tagName).toBe('LI');
        expect(container.firstElementChild?.className).not.toContain('button');
    });

    it('as takes a component as well', () => {
        const Anchor = (props: AnchorHTMLAttributes<HTMLAnchorElement>) => <a {...props} href="/device" />;
        render(<Entity as={Anchor}>Row</Entity>);
        expect(screen.getByRole('link', { name: 'Row' })).toHaveAttribute('href', '/device');
        expect(screen.getByRole('link').className).toContain('entity');
    });

    it('does not send the form it is in, unless it is told to', () => {
        const onSubmit = vi.fn((event) => event.preventDefault());
        const submit = { type: 'submit' };
        render(
            <form onSubmit={onSubmit}>
                <Entity as="button">Row</Entity>
                <Entity as="button" {...submit}>
                    Send
                </Entity>
            </form>,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Row' }));
        expect(onSubmit).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Send' }));
        expect(onSubmit).toHaveBeenCalledOnce();
    });

    // ── Columns ──

    it('puts left in front of the children, in one column', () => {
        const { container } = render(<Entity left={<span>A</span>}>Title</Entity>);
        expect(container.querySelector('.left')).toHaveTextContent('ATitle');
        expect(container.querySelector('.right')).toBeNull();
    });

    it('leaves out a column that holds nothing', () => {
        const isAdmin = false;
        const { container, rerender } = render(<Entity right={isAdmin && <span>Remove</span>}>Row</Entity>);
        expect(container.querySelector('section')?.children).toHaveLength(1);

        rerender(<Entity right="Action" />);
        expect(container.querySelector('.left')).toBeNull();
        expect(container.querySelector('.right')).toHaveTextContent('Action');
    });

    it('puts the footer below both columns', () => {
        const { container } = render(
            <Entity footer={<p>Footer</p>} right="Action">
                Row
            </Entity>,
        );
        const row = container.firstElementChild;
        expect(row?.lastElementChild?.tagName).toBe('P');
        expect(row?.lastElementChild).toHaveTextContent('Footer');
        expect(row?.firstElementChild).not.toHaveTextContent('Footer');
    });

    it('adds leftClassName and rightClassName to their columns', () => {
        const { container } = render(
            <Entity leftClassName="custom-left" right="Action" rightClassName="custom-right">
                Row
            </Entity>,
        );
        expect(container.querySelector('.left')).toHaveClass('custom-left');
        expect(container.querySelector('.right')).toHaveClass('custom-right');
    });

    // ── Everything else ──

    it('appends a custom className and forwards other attributes', () => {
        const { container } = render(
            <Entity className="custom-entity" data-testid="row" id="entity-1" style={{ marginTop: '4px' }}>
                Row
            </Entity>,
        );
        const row = container.firstElementChild;
        expect(row?.className).toBe('entity custom-entity');
        expect(row).toHaveAttribute('id', 'entity-1');
        expect(row).toHaveAttribute('data-testid', 'row');
        expect(row).toHaveStyle({ marginTop: '4px' });
    });

    it('forwards the ref to the li and to the button', () => {
        const li = createRef<HTMLLIElement>();
        const button = createRef<HTMLButtonElement>();
        render(
            <>
                <Entity ref={li}>Row</Entity>
                <Entity as="button" ref={button}>
                    Row
                </Entity>
            </>,
        );
        expect(li.current).toBeInstanceOf(HTMLLIElement);
        expect(button.current).toBeInstanceOf(HTMLButtonElement);
    });

    it('has display names, and EntityContent and EntityList as Entity.Content and Entity.List', () => {
        expect(Entity.displayName).toBe('Entity');
        expect(EntityContent.displayName).toBe('EntityContent');
        expect(EntityList.displayName).toBe('EntityList');
        expect(Entity.Content).toBe(EntityContent);
        expect(Entity.List).toBe(EntityList);
    });
});

describe('EntityContent', () => {
    it('gives a title and a description in text a paragraph each', () => {
        const { container } = render(<EntityContent description="Glenn Hitchcock (@gln)" title="Evil Rabbit" />);
        expect(container.firstElementChild?.getAttributeNames()).toEqual(['class']);
        const [title, description] = container.querySelectorAll('p');
        expect(title).toHaveTextContent('Evil Rabbit');
        expect(title).toHaveClass('text-copy-14', 'title');
        expect(description).toHaveTextContent('Glenn Hitchcock (@gln)');
        expect(description).toHaveClass('text-copy-14', 'description');
    });

    it('takes anything else in as it is', () => {
        const { container } = render(<EntityContent description={<ul />} title={<h3>Evil Rabbit</h3>} />);
        expect(container.querySelector('p')).toBeNull();
        expect(container.querySelector('.inner')?.innerHTML).toBe('<h3>Evil Rabbit</h3><ul></ul>');
    });

    it('leaves out a line that is not there', () => {
        const { container, rerender } = render(<EntityContent description="Only a description" />);
        expect(container.querySelectorAll('p')).toHaveLength(1);
        rerender(<EntityContent title="" description="Only a description" />);
        expect(container.querySelectorAll('p')).toHaveLength(1);
        rerender(<EntityContent />);
        expect(container.firstElementChild).toBeEmptyDOMElement();
    });

    it('puts the avatar after the two lines', () => {
        const { container } = render(<EntityContent avatar={<img alt="" />} title="Evil Rabbit" />);
        expect(container.firstElementChild?.children).toHaveLength(2);
        expect(container.firstElementChild?.lastElementChild?.tagName).toBe('IMG');
    });

    it('fill takes the width that is left', () => {
        const { container, rerender } = render(<EntityContent title="T" />);
        expect(container.firstElementChild).not.toHaveClass('contentFill');
        rerender(<EntityContent fill title="T" />);
        expect(container.firstElementChild).toHaveClass('contentFill');
    });

    it('appends a custom className, and forwards the ref and other attributes', () => {
        const ref = createRef<HTMLDivElement>();
        render(<EntityContent className="custom-content" id="content-1" ref={ref} title="T" />);
        expect(ref.current?.className).toBe('content custom-content');
        expect(ref.current).toHaveAttribute('id', 'content-1');
    });
});

describe('EntityList', () => {
    it('renders a ul around the rows, with nothing of its own on it but the class', () => {
        const { container } = render(
            <EntityList>
                <Entity>Row 1</Entity>
                <Entity>Row 2</Entity>
            </EntityList>,
        );
        const list = container.firstElementChild;
        expect(list?.tagName).toBe('UL');
        expect(list?.getAttributeNames()).toEqual(['class']);
        expect(screen.getAllByRole('listitem')).toHaveLength(2);
    });

    it('puts a header above the list, not in it', () => {
        const ref = createRef<HTMLUListElement>();
        const { container } = render(
            <EntityList className="custom-list" header={<h3>Devices</h3>} ref={ref}>
                <Entity>Row</Entity>
            </EntityList>,
        );
        expect([...container.firstElementChild!.children].map((element) => element.tagName)).toEqual(['H3', 'UL']);
        expect(ref.current).toHaveClass('list', 'belowHeader', 'custom-list');
    });

    it('appends a custom className, and forwards the ref and other attributes', () => {
        const ref = createRef<HTMLUListElement>();
        render(<EntityList aria-label="Devices" className="custom-list" ref={ref} />);
        expect(ref.current?.className).toBe('list custom-list');
        expect(screen.getByRole('list', { name: 'Devices' })).toBe(ref.current);
    });
});
