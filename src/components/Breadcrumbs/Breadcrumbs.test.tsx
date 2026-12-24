import { readFileSync } from 'node:fs';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createRef, type ReactNode } from 'react';
import { Breadcrumb, BreadcrumbItem } from './Breadcrumbs';

const trigger = (pill: HTMLElement) =>
    pill.closest<HTMLElement>('[data-testid="legacy/tooltip-trigger"]')!;

describe('Breadcrumb', () => {
    describe('text trail', () => {
        it('is the default: a labelled nav with an ordered list', () => {
            const { container } = render(
                <Breadcrumb>
                    <BreadcrumbItem>Home</BreadcrumbItem>
                    <BreadcrumbItem>Dashboard</BreadcrumbItem>
                </Breadcrumb>,
            );
            const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });
            expect(container.firstElementChild).toBe(nav);
            // Production's nav has no component marker and no class.
            expect(nav.getAttributeNames()).toEqual(['aria-label']);
            expect(nav.firstElementChild?.className).toBe('ol');
            expect(screen.getAllByRole('listitem')).toHaveLength(2);
        });

        it('separates the crumbs with a chevron, after a space', () => {
            render(
                <Breadcrumb>
                    <BreadcrumbItem>Home</BreadcrumbItem>
                </Breadcrumb>,
            );
            const crumb = screen.getByRole('listitem');
            expect(crumb.textContent).toBe('Home ');
            expect(crumb.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(1);
        });

        it.each([
            [true, 'true'],
            [false, 'false'],
            [undefined, null],
        ])('active={%s} gives aria-current %s', (active, expected) => {
            render(
                <Breadcrumb>
                    <BreadcrumbItem active={active}>Home</BreadcrumbItem>
                </Breadcrumb>,
            );
            expect(screen.getByRole('listitem').getAttribute('aria-current')).toBe(expected);
            expect(screen.getByRole('listitem').className).toBe(active ? 'textItem active' : 'textItem');
        });

        it('disabled mutes the crumb and ignores its clicks', () => {
            const onClick = vi.fn();
            render(
                <Breadcrumb>
                    <BreadcrumbItem onClick={onClick}>Home</BreadcrumbItem>
                    <BreadcrumbItem disabled onClick={onClick}>
                        Dashboard
                    </BreadcrumbItem>
                </Breadcrumb>,
            );
            const [home, dashboard] = screen.getAllByRole('listitem');
            fireEvent.click(home);
            expect(onClick).toHaveBeenCalledTimes(1);
            fireEvent.click(dashboard);
            expect(onClick).toHaveBeenCalledTimes(1);
            expect(dashboard.className).toBe('textItem disabled');
        });
    });

    describe('menu trail', () => {
        it('is a plain div with one button per crumb, each in a tooltip trigger', () => {
            const { container } = render(
                <Breadcrumb type="menu">
                    <BreadcrumbItem>Home</BreadcrumbItem>
                    <BreadcrumbItem>Dashboard</BreadcrumbItem>
                </Breadcrumb>,
            );
            expect(screen.queryByRole('navigation')).toBeNull();
            expect((container.firstElementChild as HTMLElement).className).toBe('menuWrapper');
            const pills = screen.getAllByRole('button');
            expect(pills).toHaveLength(2);
            expect(pills[0].innerHTML).toBe('Home');
            expect(trigger(pills[0]).className).toBe('container menuTrigger');
            expect(trigger(pills[0]).tabIndex).toBe(0);
        });

        it('active only changes the look of a pill', () => {
            render(
                <Breadcrumb type="menu">
                    <BreadcrumbItem active>Dashboard</BreadcrumbItem>
                </Breadcrumb>,
            );
            expect(screen.getByRole('button').className).toBe('menuItem active');
            expect(screen.getByRole('button').hasAttribute('aria-current')).toBe(false);
        });

        it('disabled disables the button', () => {
            render(
                <Breadcrumb type="menu">
                    <BreadcrumbItem disabled>Dashboard</BreadcrumbItem>
                </Breadcrumb>,
            );
            expect(screen.getByRole('button')).toBeDisabled();
            expect(screen.getByRole('button').className).toBe('menuItem disabled');
        });

        it('as makes a link of the pill, and a disabled one stays a button', () => {
            render(
                <Breadcrumb type="menu">
                    <BreadcrumbItem as="a" href="/home">
                        Home
                    </BreadcrumbItem>
                    <BreadcrumbItem as="a" href="/dashboard" disabled>
                        Dashboard
                    </BreadcrumbItem>
                </Breadcrumb>,
            );
            expect(screen.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/home');
            expect(screen.getByRole('button', { name: 'Dashboard' })).toBeDisabled();
        });

        it('a link pill has no underline, without Tailwind either', () => {
            const sheet = document.createElement('style');
            sheet.textContent = readFileSync(
                'src/components/Breadcrumbs/Breadcrumbs.module.css',
                'utf8',
            );
            document.head.append(sheet);
            render(
                <Breadcrumb type="menu">
                    <BreadcrumbItem as="a" href="/home">
                        Home
                    </BreadcrumbItem>
                </Breadcrumb>,
            );
            expect(getComputedStyle(screen.getByRole('link')).textDecoration).toBe('none');
            sheet.remove();
        });

        it('as takes a component that does not pass its ref on', () => {
            const RouterLink = ({ children }: { children?: ReactNode }) => <a href="/home">{children}</a>;
            render(
                <Breadcrumb type="menu">
                    <BreadcrumbItem as={RouterLink}>Home</BreadcrumbItem>
                </Breadcrumb>,
            );
            expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument();
        });

        describe('tooltip', () => {
            const renderPill = (offsetWidth: number, scrollWidth: number, disabled?: boolean) => {
                vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(offsetWidth);
                vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(scrollWidth);
                render(
                    <Breadcrumb type="menu">
                        <BreadcrumbItem disabled={disabled}>A very long page name</BreadcrumbItem>
                    </Breadcrumb>,
                );
                return trigger(screen.getByRole('button'));
            };

            const hover = (element: HTMLElement) => {
                fireEvent.pointerEnter(element, { pointerType: 'mouse' });
                act(() => {
                    vi.advanceTimersByTime(0);
                });
            };

            beforeEach(() => {
                vi.useFakeTimers();
            });

            afterEach(() => {
                vi.useRealTimers();
                vi.restoreAllMocks();
            });

            it('shows the full label when the pill cuts it off', () => {
                hover(renderPill(80, 200));
                expect(screen.getByRole('tooltip').textContent).toBe('A very long page name');
            });

            it('stays away while the label fits', () => {
                hover(renderPill(200, 200));
                expect(screen.queryByRole('tooltip')).toBeNull();
            });

            // A disabled pill, because no Tooltip opens on a tap on a working button.
            it('ignores a tap', () => {
                const point = { clientX: 1, clientY: 1 };
                fireEvent.pointerEnter(renderPill(80, 200, true), { pointerType: 'touch', ...point });
                fireEvent(window, Object.assign(new Event('touchend'), { changedTouches: [point] }));
                expect(screen.queryByRole('tooltip')).toBeNull();
            });
        });
    });

    it('draws an item outside a Breadcrumb as a pill', () => {
        render(<BreadcrumbItem>Home</BreadcrumbItem>);
        expect(screen.getByRole('button', { name: 'Home' })).toBeInTheDocument();
    });

    it.each(['text', 'menu'] as const)('%s: takes className, ref and other props', (type) => {
        const rootRef = createRef<HTMLElement>();
        const itemRef = createRef<HTMLElement>();
        const { container } = render(
            <Breadcrumb ref={rootRef} type={type} className="trail" id="trail">
                <BreadcrumbItem ref={itemRef} className="crumb" id="crumb">
                    Home
                </BreadcrumbItem>
            </Breadcrumb>,
        );
        expect(rootRef.current).toBe(container.firstElementChild);
        expect(rootRef.current?.className.endsWith('trail')).toBe(true);
        expect(rootRef.current?.id).toBe('trail');
        expect(itemRef.current).toBe(container.querySelector(type === 'text' ? 'li' : 'button'));
        expect(itemRef.current?.className.endsWith('Item crumb')).toBe(true);
        expect(itemRef.current?.id).toBe('crumb');
    });

    it.each(['text', 'menu'] as const)('%s: a callback ref is called once, not on every render', (type) => {
        const ref = vi.fn();
        const trail = (label: string) => (
            <Breadcrumb type={type}>
                <BreadcrumbItem ref={ref}>{label}</BreadcrumbItem>
            </Breadcrumb>
        );
        const { rerender, unmount } = render(trail('Home'));
        rerender(trail('Start'));
        expect(ref).toHaveBeenCalledTimes(1);
        unmount();
        expect(ref).toHaveBeenLastCalledWith(null);
    });

    it('has the correct displayNames', () => {
        expect(Breadcrumb.displayName).toBe('Breadcrumb');
        expect(BreadcrumbItem.displayName).toBe('BreadcrumbItem');
    });
});
