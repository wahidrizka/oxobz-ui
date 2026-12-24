import { readFileSync } from 'node:fs';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { createRef } from 'react';
import { Button } from '../Button';
import { Checkbox } from '../Checkbox';
import { ChoiceboxGroup } from '../ChoiceboxGroup';
import { Combobox, ComboboxInput } from '../Combobox';
import { Input } from '../Input';
import { Radio, RadioGroup } from '../Radio';
import { SearchInput } from '../SearchInput';
import { Select } from '../Select';
import { Slider } from '../Slider';
import { Snippet } from '../Snippet';
import { Textarea } from '../Textarea';
import { Toggle } from '../Toggle';
import {
    Fieldset,
    FieldsetContent,
    FieldsetTitle,
    FieldsetSubtitle,
    FieldsetFooter,
    FieldsetFooterStatus,
    FieldsetFooterActions,
    FieldsetFooterAction,
    ErrorText,
    WarningText,
    DisabledWall,
} from './Fieldset';

/** Selects the Fieldset root. */
function getRoot(container: HTMLElement) {
    return container.querySelector('[data-oxobz-fieldset]');
}

describe('Fieldset', () => {
    // ── Default composition ──

    it('renders the root, content, title, subtitle, footer status and actions', () => {
        const { container } = render(
            <Fieldset>
                <FieldsetContent>
                    <FieldsetTitle>Account Settings</FieldsetTitle>
                    <FieldsetSubtitle>Manage your account preferences</FieldsetSubtitle>
                </FieldsetContent>
                <FieldsetFooter>
                    <FieldsetFooterStatus>
                        <span>Need help?</span>
                    </FieldsetFooterStatus>
                    <FieldsetFooterActions>
                        <button type="button">Save Changes</button>
                    </FieldsetFooterActions>
                </FieldsetFooter>
            </Fieldset>,
        );

        const root = getRoot(container);
        expect(root).toBeInTheDocument();
        expect(root?.tagName).toBe('DIV');
        expect(root).toHaveAttribute('data-version', 'v1');
        expect(root?.className).toContain('fieldset');

        expect(container.querySelector('[data-oxobz-fieldset-content]')).toBeInTheDocument();
        expect(screen.getByText('Account Settings').tagName).toBe('H4');
        expect(screen.getByText('Manage your account preferences').tagName).toBe('P');
        expect(container.querySelector('[data-oxobz-fieldset-footer]')).toHaveAttribute(
            'data-version',
            'v1',
        );
        expect(container.querySelector('[data-oxobz-fieldset-footer-status]')).toBeInTheDocument();
        expect(container.querySelector('[data-oxobz-fieldset-footer-actions]')).toBeInTheDocument();
    });

    it('renders FieldsetFooter as a <footer> element', () => {
        const { container } = render(
            <Fieldset>
                <FieldsetContent>
                    <FieldsetTitle>Title</FieldsetTitle>
                </FieldsetContent>
                <FieldsetFooter>status</FieldsetFooter>
            </Fieldset>,
        );
        expect(container.querySelector('[data-oxobz-fieldset-footer]')?.tagName).toBe('FOOTER');
    });

    // ── Optional parts ──

    it('renders without a FieldsetFooter (Without Footer)', () => {
        const { container } = render(
            <Fieldset>
                <FieldsetContent>
                    <FieldsetTitle>Account Information</FieldsetTitle>
                    <FieldsetSubtitle>Lorem ipsum.</FieldsetSubtitle>
                </FieldsetContent>
            </Fieldset>,
        );
        expect(container.querySelector('[data-oxobz-fieldset-footer]')).not.toBeInTheDocument();
    });

    it('renders without a FieldsetTitle (Without Title)', () => {
        const { container } = render(
            <Fieldset>
                <FieldsetContent>
                    <FieldsetSubtitle>Subtitle only, no title.</FieldsetSubtitle>
                </FieldsetContent>
            </Fieldset>,
        );
        expect(container.querySelector('h4')).not.toBeInTheDocument();
        expect(screen.getByText('Subtitle only, no title.')).toBeInTheDocument();
    });

    // ── FieldsetFooterActions and FieldsetFooterAction ──

    it('gives each action an element of its own, and none to an action that is left out', () => {
        const { container } = render(
            <FieldsetFooterActions>
                <FieldsetFooterAction>Cancel</FieldsetFooterAction>
                {null}
                {false}
                <FieldsetFooterAction>Apply Changes</FieldsetFooterAction>
            </FieldsetFooterActions>,
        );
        const wrappers = container.querySelectorAll('[data-oxobz-fieldset-footer-action]');
        expect(wrappers).toHaveLength(2);
        expect(wrappers[0].querySelector('button')?.textContent).toBe('Cancel');
        expect(wrappers[1].querySelector('button')?.textContent).toBe('Apply Changes');
    });

    it('FieldsetFooterAction is a small button that does not send a form by itself', () => {
        const onClick = vi.fn();
        render(<FieldsetFooterAction onClick={onClick} variant="secondary">Save</FieldsetFooterAction>);
        const button = screen.getByRole('button', { name: 'Save' });
        expect(button).toHaveAttribute('type', 'button');
        expect(button).toHaveAttribute('data-oxobz-fieldset-footer-action-button');
        expect(button.className).toBe('button small secondary');
        fireEvent.click(button);
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('FieldsetFooterAction can send a form, and be loading', () => {
        const { rerender } = render(<FieldsetFooterAction typeName="submit">Save</FieldsetFooterAction>);
        expect(screen.getByRole('button')).toHaveAttribute('type', 'submit');
        rerender(<FieldsetFooterAction loading>Save</FieldsetFooterAction>);
        expect(screen.getByRole('button')).toBeDisabled();
    });

    it('FieldsetFooterStatus ignores clicks when disabled', () => {
        const { container, rerender } = render(<FieldsetFooterStatus>Status</FieldsetFooterStatus>);
        expect((container.firstElementChild as HTMLElement).className).toBe('footerStatus');
        rerender(<FieldsetFooterStatus disabled>Status</FieldsetFooterStatus>);
        expect((container.firstElementChild as HTMLElement).className).toBe('footerStatus inert');
    });

    // ── type="error" | "warning" ──

    it('applies data-fieldset-type and the tinted border class for type="error"', () => {
        const { container } = render(
            <Fieldset type="error">
                <FieldsetContent>
                    <FieldsetTitle>Payment Failed</FieldsetTitle>
                </FieldsetContent>
            </Fieldset>,
        );
        const root = getRoot(container);
        expect(root).toHaveAttribute('data-fieldset-type', 'error');
        expect(root?.className).toContain('typeError');
    });

    it('applies data-fieldset-type and the tinted border class for type="warning"', () => {
        const { container } = render(
            <Fieldset type="warning">
                <FieldsetContent>
                    <FieldsetTitle>Trial Ending Soon</FieldsetTitle>
                </FieldsetContent>
            </Fieldset>,
        );
        const root = getRoot(container);
        expect(root).toHaveAttribute('data-fieldset-type', 'warning');
        expect(root?.className).toContain('typeWarning');
    });

    it.each([
        ['hasShadow', 'hasShadow'],
        ['borderlessTabs', 'borderlessTabs'],
        ['highlight', 'highlight'],
    ])('%s changes the frame and stays out of the DOM', (prop, className) => {
        const { container } = render(<Fieldset {...{ [prop]: true }} />);
        expect(getRoot(container)?.className).toBe(`fieldset ${className}`);
        expect(getRoot(container)?.getAttributeNames().sort()).toEqual([
            'class',
            'data-oxobz-fieldset',
            'data-version',
        ]);
    });

    it('omits data-fieldset-type by default', () => {
        const { container } = render(
            <Fieldset>
                <FieldsetContent>
                    <FieldsetTitle>Default</FieldsetTitle>
                </FieldsetContent>
            </Fieldset>,
        );
        expect(getRoot(container)).not.toHaveAttribute('data-fieldset-type');
    });

    // ── FieldsetContent disabled ──

    it('auto-renders a DisabledWall as the first child when FieldsetContent is disabled', () => {
        const { container } = render(
            <FieldsetContent disabled>
                <FieldsetTitle>Transfer Project</FieldsetTitle>
            </FieldsetContent>,
        );
        const content = container.querySelector('[data-oxobz-fieldset-content]');
        expect(content?.className).toContain('disabled');
        expect(content?.firstElementChild).toHaveAttribute('data-testid', 'fieldset/disabled');
    });

    it('leaves the wall out with disabledWall={false}', () => {
        render(<FieldsetContent disabled disabledWall={false}>Content</FieldsetContent>);
        expect(screen.queryByTestId('fieldset/disabled')).toBeNull();
    });

    it('does not render a DisabledWall when FieldsetContent is not disabled', () => {
        const { container } = render(
            <FieldsetContent>
                <FieldsetTitle>Account Settings</FieldsetTitle>
            </FieldsetContent>,
        );
        expect(screen.queryByTestId('fieldset/disabled')).toBeNull();
        expect(container.querySelector('[data-oxobz-fieldset-content]')?.className).not.toContain(
            'disabled',
        );
    });

    // ── FieldsetFooter highlight ──

    it('looks the same with `highlight`, which stays out of the DOM', () => {
        const { container, rerender } = render(<FieldsetFooter>message</FieldsetFooter>);
        const plain = container.innerHTML;
        rerender(<FieldsetFooter highlight>message</FieldsetFooter>);
        expect(container.innerHTML).toBe(plain);
    });

    // ── FieldsetTitle ──

    it('keeps the id it is given, so that a label can point to it', () => {
        render(<FieldsetTitle id=":r1:">Title</FieldsetTitle>);
        expect(screen.getByRole('heading', { level: 4 })).toHaveAttribute('id', ':r1:');
    });

    it('does not name the content after it, since a plain <div> takes no name', () => {
        const { container } = render(
            <FieldsetContent>
                <FieldsetTitle>Title</FieldsetTitle>
            </FieldsetContent>,
        );
        expect(container.firstElementChild).not.toHaveAttribute('aria-labelledby');
        expect(screen.getByText('Title')).not.toHaveAttribute('id');
    });

    // ── Styles ──

    describe('with its stylesheet', () => {
        const sheet = document.createElement('style');
        const style = (element: Element | null) => {
            sheet.textContent = readFileSync('src/components/Fieldset/Fieldset.module.css', 'utf8');
            document.head.append(sheet);
            return getComputedStyle(element as Element);
        };
        afterEach(() => sheet.remove());

        it('colors the footer after the type, also when a form lies in between', () => {
            const { container } = render(
                <Fieldset type="error">
                    <form>
                        <FieldsetFooter>message</FieldsetFooter>
                    </form>
                </Fieldset>,
            );
            expect(style(container.querySelector('footer')).color).toBe('var(--ds-red-900)');
        });

        it('lets a disabled content gray out everything but its title', () => {
            const { container } = render(
                <Fieldset>
                    <FieldsetContent disabled>
                        <FieldsetTitle>Title</FieldsetTitle>
                    </FieldsetContent>
                </Fieldset>,
            );
            expect(style(container.querySelector('.content')).color).toBe('var(--ds-gray-700)');
            const title = style(screen.getByText('Title'));
            expect(title.color).toBe('var(--oxobz-fieldset-title-color, var(--ds-gray-1000))');
            expect(title.zIndex).toBe('2');
        });

        it('has no padding below the content with `noBottomPadding` or when a subtitle ends it', () => {
            const { container } = render(
                <>
                    <FieldsetContent>text</FieldsetContent>
                    <FieldsetContent noBottomPadding>text</FieldsetContent>
                    <FieldsetContent>
                        <FieldsetSubtitle>text</FieldsetSubtitle>
                    </FieldsetContent>
                </>,
            );
            const below = Array.from(container.children, (content) => style(content).paddingBottom);
            expect(below).toEqual(['20px', '0px', '0px']);
        });
    });

    // ── ErrorText / WarningText ──

    it('renders ErrorText with the fieldset-error data attribute', () => {
        const { container } = render(<ErrorText>API key validation failed.</ErrorText>);
        const el = container.querySelector('[data-oxobz-fieldset-error]');
        expect(el).toBeInTheDocument();
        expect(el?.tagName).toBe('SPAN');
        expect(el).toHaveAttribute('data-version', 'v1');
        expect(el?.className).toContain('errorText');
        expect(screen.getByText('API key validation failed.')).toBeInTheDocument();
    });

    it('renders WarningText with the fieldset-warning data attribute', () => {
        const { container } = render(<WarningText>Restart required.</WarningText>);
        const el = container.querySelector('[data-oxobz-fieldset-warning]');
        expect(el).toBeInTheDocument();
        expect(el?.tagName).toBe('SPAN');
        expect(el).toHaveAttribute('data-version', 'v1');
        expect(el?.className).toContain('warningText');
    });

    // ── One disabled flag for everything inside ──

    const controls = (
        <>
            <Button typeName="button">Save</Button>
            <Checkbox>Remember me</Checkbox>
            <ChoiceboxGroup label="Plan" onChange={() => {}} type="radio" value="pro">
                <ChoiceboxGroup.Item title="Pro" value="pro" />
            </ChoiceboxGroup>
            <Combobox aria-label="Team">
                <ComboboxInput />
            </Combobox>
            <Input aria-label="Name" />
            <Radio aria-label="Alone" />
            <RadioGroup label="Region" onChange={() => {}} value="iad">
                <RadioGroup.Item value="iad">Washington</RadioGroup.Item>
            </RadioGroup>
            <SearchInput defaultValue="text to clear" />
            <Select aria-label="Region" />
            <Slider aria-label="Memory" showStartInput />
            <Textarea aria-label="Notes" />
            <Toggle aria-label="Firewall" checked={false} onChange={() => {}} />
        </>
    );
    // The button without a tab stop is the one that clears SearchInput: like production's it
    // stays, but does nothing.
    const fields = (container: HTMLElement) =>
        Array.from(
            container.querySelectorAll<HTMLInputElement>(
                'button:not([tabindex="-1"]), input, select, textarea',
            ),
        );

    it.each([
        ['Fieldset', <Fieldset disabled><FieldsetContent>{controls}</FieldsetContent></Fieldset>],
        ['FieldsetContent', <FieldsetContent disabled>{controls}</FieldsetContent>],
        ['FieldsetFooter', <FieldsetFooter disabled>{controls}</FieldsetFooter>],
    ])('%s disabled disables every control inside', (_name, element) => {
        const { container } = render(element);
        expect(fields(container).length).toBeGreaterThan(12);
        expect(fields(container).filter((field) => !field.disabled)).toEqual([]);
    });

    it('leaves the controls alone when nothing is disabled', () => {
        const { container } = render(<Fieldset><FieldsetContent>{controls}</FieldsetContent></Fieldset>);
        expect(fields(container).filter((field) => field.disabled)).toEqual([]);
    });

    it('keeps the footer usable when only the content is disabled', () => {
        render(
            <Fieldset>
                <FieldsetContent disabled />
                <FieldsetFooter>
                    <Button>Upgrade</Button>
                </FieldsetFooter>
            </Fieldset>,
        );
        expect(screen.getByRole('button', { name: 'Upgrade' })).toBeEnabled();
    });

    it('lets only Select and Slider opt out with disabled={false}, as production does', () => {
        render(
            <FieldsetContent disabled>
                <Button disabled={false}>Save</Button>
                <Select aria-label="Region" disabled={false} />
                <Slider aria-label="Memory" disabled={false} />
            </FieldsetContent>,
        );
        expect(screen.getByRole('button')).toBeDisabled();
        expect(screen.getByRole('combobox')).toBeEnabled();
        expect(screen.getByRole('slider')).toBeEnabled();
    });

    it('keeps the copy button of a Snippet usable', () => {
        render(<FieldsetContent disabled><Snippet text="npm i" /></FieldsetContent>);
        expect(screen.getByRole('button')).toBeEnabled();
    });

    // ── DisabledWall (manual placement) ──

    it('renders nothing for a DisabledWall when nothing is disabled', () => {
        const { container } = render(<DisabledWall />);
        expect(container).toBeEmptyDOMElement();
    });

    it('renders a standalone DisabledWall with no children', () => {
        const { container } = render(
            <Fieldset disabled>
                <DisabledWall />
            </Fieldset>,
        );
        const el = screen.getByTestId('fieldset/disabled');
        expect(container).toContainElement(el);
        expect(el.tagName).toBe('DIV');
        expect(el).toHaveAttribute('data-version', 'v1');
        expect(el.childElementCount).toBe(0);
    });

    it('leaves a data-testid of the page alone', () => {
        render(
            <Fieldset disabled>
                <FieldsetSubtitle data-testid="subtitle" />
                <DisabledWall data-testid="wall" />
                <FieldsetFooter data-testid="footer" />
            </Fieldset>,
        );
        for (const id of ['subtitle', 'wall', 'footer']) expect(screen.getByTestId(id)).toBeInTheDocument();
    });

    // ── Custom className (merged last) ──

    it.each([
        ['Fieldset', () => render(<Fieldset className="custom" />), '[data-oxobz-fieldset]'],
        [
            'FieldsetContent',
            () => render(<FieldsetContent className="custom" />),
            '[data-oxobz-fieldset-content]',
        ],
        [
            'FieldsetTitle',
            () => render(<FieldsetTitle className="custom">t</FieldsetTitle>),
            'h4',
        ],
        [
            'FieldsetSubtitle',
            () => render(<FieldsetSubtitle className="custom">s</FieldsetSubtitle>),
            '[data-oxobz-fieldset-subtitle]',
        ],
        [
            'FieldsetFooter',
            () => render(<FieldsetFooter className="custom" />),
            '[data-oxobz-fieldset-footer]',
        ],
        [
            'FieldsetFooterStatus',
            () => render(<FieldsetFooterStatus className="custom" />),
            '[data-oxobz-fieldset-footer-status]',
        ],
        [
            'FieldsetFooterActions',
            () => render(<FieldsetFooterActions className="custom" />),
            '[data-oxobz-fieldset-footer-actions]',
        ],
        [
            'FieldsetFooterAction',
            () => render(<FieldsetFooterAction className="custom" />),
            '[data-oxobz-fieldset-footer-action-button]',
        ],
        ['ErrorText', () => render(<ErrorText className="custom">e</ErrorText>), '[data-oxobz-fieldset-error]'],
        [
            'WarningText',
            () => render(<WarningText className="custom">w</WarningText>),
            '[data-oxobz-fieldset-warning]',
        ],
        [
            'DisabledWall',
            () => render(<Fieldset disabled><DisabledWall className="custom" /></Fieldset>),
            '[data-testid="fieldset/disabled"]',
        ],
    ] as const)('%s appends a custom className after the module class', (_name, doRender, selector) => {
        const { container } = doRender();
        const el = container.querySelector(selector);
        expect(el?.className.endsWith('custom')).toBe(true);
    });

    // ── Ref forwarding ──

    it('forwards refs on Fieldset, FieldsetContent and FieldsetFooter', () => {
        const rootRef = createRef<HTMLDivElement>();
        const contentRef = createRef<HTMLDivElement>();
        const footerRef = createRef<HTMLElement>();
        render(
            <Fieldset ref={rootRef}>
                <FieldsetContent ref={contentRef}>
                    <FieldsetTitle>Title</FieldsetTitle>
                </FieldsetContent>
                <FieldsetFooter ref={footerRef}>status</FieldsetFooter>
            </Fieldset>,
        );
        expect(rootRef.current).toBeInstanceOf(HTMLDivElement);
        expect(rootRef.current).toHaveAttribute('data-oxobz-fieldset');
        expect(contentRef.current).toBeInstanceOf(HTMLDivElement);
        expect(footerRef.current?.tagName).toBe('FOOTER');
    });

    it('forwards refs on the small parts', () => {
        const titleRef = createRef<HTMLHeadingElement>();
        const actionRef = createRef<HTMLButtonElement>();
        const errorRef = createRef<HTMLSpanElement>();
        const warningRef = createRef<HTMLSpanElement>();
        const wallRef = createRef<HTMLDivElement>();
        render(
            <div>
                <FieldsetTitle ref={titleRef}>t</FieldsetTitle>
                <FieldsetFooterAction ref={actionRef}>a</FieldsetFooterAction>
                <ErrorText ref={errorRef}>e</ErrorText>
                <WarningText ref={warningRef}>w</WarningText>
                <Fieldset disabled>
                    <DisabledWall ref={wallRef} />
                </Fieldset>
            </div>,
        );
        expect(titleRef.current).toBeInstanceOf(HTMLHeadingElement);
        expect(actionRef.current).toBeInstanceOf(HTMLButtonElement);
        expect(errorRef.current).toBeInstanceOf(HTMLSpanElement);
        expect(warningRef.current).toBeInstanceOf(HTMLSpanElement);
        expect(wallRef.current).toBeInstanceOf(HTMLDivElement);
    });

    // ── Compound API ──

    it('exposes sub-components as Fieldset.* compound members', () => {
        expect(Fieldset.Content).toBe(FieldsetContent);
        expect(Fieldset.Title).toBe(FieldsetTitle);
        expect(Fieldset.Subtitle).toBe(FieldsetSubtitle);
        expect(Fieldset.Footer).toBe(FieldsetFooter);
        expect(Fieldset.FooterStatus).toBe(FieldsetFooterStatus);
        expect(Fieldset.FooterActions).toBe(FieldsetFooterActions);
        expect(Fieldset.FooterAction).toBe(FieldsetFooterAction);
        expect(Fieldset.ErrorText).toBe(ErrorText);
        expect(Fieldset.WarningText).toBe(WarningText);
        expect(Fieldset.DisabledWall).toBe(DisabledWall);
    });

    // ── displayName ──

    it.each([
        [Fieldset, 'Fieldset'],
        [FieldsetContent, 'FieldsetContent'],
        [FieldsetTitle, 'FieldsetTitle'],
        [FieldsetSubtitle, 'FieldsetSubtitle'],
        [FieldsetFooter, 'FieldsetFooter'],
        [FieldsetFooterStatus, 'FieldsetFooterStatus'],
        [FieldsetFooterActions, 'FieldsetFooterActions'],
        [FieldsetFooterAction, 'FieldsetFooterAction'],
        [ErrorText, 'ErrorText'],
        [WarningText, 'WarningText'],
        [DisabledWall, 'DisabledWall'],
    ] as const)('has the correct displayName', (Component, expected) => {
        expect(Component.displayName).toBe(expected);
    });
});
