import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import * as ReactDOM from 'react-dom';
import {
    Avatar,
    AvatarGroup,
    AvatarWithIcon,
    BitbucketAvatar,
    GitHubAvatar,
    GitLabAvatar,
} from './Avatar';

const root = (container: HTMLElement) =>
    container.querySelector<HTMLElement>('[data-oxobz-avatar]')!;
const image = (container: HTMLElement) => container.querySelector('img')!;

/* ------------------------------------------------------------------ */
/*  Avatar                                                             */
/* ------------------------------------------------------------------ */

describe('Avatar', () => {
    it('carries the production attributes', () => {
        const { container } = render(<Avatar username="evilrabbit" />);
        expect(root(container).getAttribute('data-version')).toBe('v1');
        expect(root(container).getAttribute('data-mask')).toBe('true');
        expect(root(container).getAttribute('role')).toBe('img');
        expect(image(container).className).toBe('image');
        expect(image(container).getAttribute('loading')).toBe('eager');
        expect(image(container).getAttribute('decoding')).toBe('sync');
    });

    it('mask={false} sets data-mask="false"', () => {
        const { container } = render(<Avatar mask={false} />);
        expect(root(container).getAttribute('data-mask')).toBe('false');
    });

    it('is 80px by default and takes another size', () => {
        const { container, rerender } = render(<Avatar username="evilrabbit" />);
        expect(root(container).style.getPropertyValue('--size')).toBe('80px');
        expect(image(container).getAttribute('width')).toBe('80');
        rerender(<Avatar username="evilrabbit" size={24} />);
        expect(root(container).style.getPropertyValue('--size')).toBe('24px');
    });

    it('builds the address from the username at twice the size', () => {
        const { container } = render(<Avatar username="a b&c" size={24} />);
        expect(image(container).getAttribute('src')).toBe(
            'https://vercel.com/api/www/avatar?s=48&u=a+b%26c',
        );
    });

    it('shows the default picture when there is no source at all', () => {
        const { container } = render(<Avatar size={32} />);
        expect(image(container).getAttribute('src')).toBe('https://vercel.com/api/www/avatar?s=64');
        expect(root(container).getAttribute('aria-label')).toBe('');
    });

    it('prefers src over url and url over username', () => {
        const { container, rerender } = render(
            <Avatar username="a" url="https://x.dev/url.png" src="https://x.dev/src.png" />,
        );
        expect(image(container).getAttribute('src')).toBe('https://x.dev/src.png');
        rerender(<Avatar username="a" url="https://x.dev/url.png" />);
        expect(image(container).getAttribute('src')).toBe('https://x.dev/url.png');
    });

    describe('data-resolved', () => {
        it('is false until the picture is loaded, then calls onLoadingComplete once', async () => {
            const onLoadingComplete = vi.fn();
            const { container } = render(
                <Avatar username="evilrabbit" onLoadingComplete={onLoadingComplete} />,
            );
            expect(root(container).getAttribute('data-resolved')).toBe('false');

            fireEvent.load(image(container));
            await waitFor(() =>
                expect(root(container).getAttribute('data-resolved')).toBe('true'),
            );
            fireEvent.load(image(container));
            await act(async () => {});
            expect(onLoadingComplete).toHaveBeenCalledTimes(1);
        });

        it('calls the newest onLoadingComplete when it changed while the picture was decoded', async () => {
            const before = vi.fn();
            const after = vi.fn();
            const { container, rerender } = render(<Avatar src="/a.png" onLoadingComplete={before} />);
            fireEvent.load(image(container));
            rerender(<Avatar src="/a.png" onLoadingComplete={after} />);
            await act(async () => {});
            expect(before).not.toHaveBeenCalled();
            expect(after).toHaveBeenCalledTimes(1);
        });

        it('is true once the picture has failed, and the alt text becomes visible', () => {
            const onError = vi.fn();
            const { container } = render(<Avatar src="/broken.png" title="Acme" onError={onError} />);
            expect(image(container).style.color).toBe('transparent');

            fireEvent.error(image(container));
            expect(root(container).getAttribute('data-resolved')).toBe('true');
            expect(image(container).style.color).toBe('');
            expect(onError).toHaveBeenCalledTimes(1);
        });

        it('counts a picture that was complete before React listened', async () => {
            const complete = vi
                .spyOn(HTMLImageElement.prototype, 'complete', 'get')
                .mockReturnValue(true);
            const { container } = render(<Avatar username="evilrabbit" />);
            await waitFor(() =>
                expect(root(container).getAttribute('data-resolved')).toBe('true'),
            );
            complete.mockRestore();
        });

        it('asks for the picture again on mount, which repeats an error React missed', () => {
            const src = vi.spyOn(HTMLImageElement.prototype, 'src', 'set');
            render(<Avatar src="/broken.png" />);
            // React itself writes the address as given, the avatar as the browser resolved it.
            expect(src).toHaveBeenLastCalledWith(`${location.origin}/broken.png`);
            src.mockRestore();
        });

        it('stays true when the source changes, on a new element', async () => {
            const { container, rerender } = render(<Avatar src="/a.png" />);
            fireEvent.load(image(container));
            await waitFor(() =>
                expect(root(container).getAttribute('data-resolved')).toBe('true'),
            );
            const before = root(container);
            rerender(<Avatar src="/b.png" />);
            expect(root(container)).not.toBe(before);
            expect(root(container).getAttribute('data-resolved')).toBe('true');
        });
    });

    describe('placeholder', () => {
        it('has no picture and never resolves', () => {
            const { container } = render(<Avatar placeholder username="evilrabbit" />);
            expect(image(container)).toBeNull();
            expect(root(container).getAttribute('data-resolved')).toBe('false');
        });

        it('wins over the letters and the title for screen readers', () => {
            render(<Avatar letter="SL" placeholder title="Acme" />);
            expect(screen.getByRole('img', { name: 'Placeholder Avatar' })).not.toBeNull();
        });
    });

    it('draws the letters with letterStyles', () => {
        render(<Avatar letter="EK" placeholder letterStyles={{ fontSize: 20 }} />);
        expect(screen.getByText('EK').style.fontSize).toBe('20px');
    });

    // The letters stay in the markup, under the picture, as in production.
    it('labels a letter avatar with its initials', () => {
        const { container } = render(<Avatar letter="SL" title="Acme" />);
        expect(root(container).getAttribute('aria-label')).toBe('Avatar with initials: SL');
        expect(root(container).textContent).toBe('SL');
    });

    it('names the avatar after title, or else after the username', () => {
        const { container, rerender } = render(<Avatar username="evilrabbit" />);
        expect(root(container).getAttribute('aria-label')).toBe('Avatar for evilrabbit');
        rerender(<Avatar username="evilrabbit" title="Acme Inc." />);
        expect(root(container).getAttribute('aria-label')).toBe('Acme Inc.');
        expect(image(container).getAttribute('alt')).toBe('Acme Inc.');
        expect(image(container).getAttribute('title')).toBe('Acme Inc.');
        expect(root(container).hasAttribute('title')).toBe(false);
    });

    it('passes imageClassName and lazy to the picture', () => {
        const { container } = render(<Avatar imageClassName="mine" lazy />);
        expect(image(container).className).toBe('image mine');
        expect(image(container).getAttribute('loading')).toBe('lazy');
    });

    // React 18 has no preload().
    it.skipIf(!('preload' in ReactDOM))('priority preloads the picture', () => {
        render(<Avatar src="/first.png" priority />);
        expect(
            document.head.querySelector('link[rel="preload"][as="image"][href="/first.png"]'),
        ).not.toBeNull();
    });

    it('ariaHidden hides it from screen readers', () => {
        const { container } = render(<Avatar ariaHidden />);
        expect(root(container).getAttribute('aria-hidden')).toBe('true');
    });

    it('passes className, style, ref and other props to the root', () => {
        const ref = createRef<HTMLSpanElement>();
        const { container } = render(
            <Avatar ref={ref} className="mine" style={{ opacity: 0.5 }} data-testid="avatar" />,
        );
        expect(ref.current).toBe(root(container));
        expect(ref.current?.className).toBe('avatar mine');
        expect(ref.current?.style.opacity).toBe('0.5');
        expect(ref.current?.style.getPropertyValue('--size')).toBe('80px');
        expect(ref.current?.getAttribute('data-testid')).toBe('avatar');
    });
});

/* ------------------------------------------------------------------ */
/*  AvatarGroup                                                        */
/* ------------------------------------------------------------------ */

const people = (...names: string[]) => names.map((username) => ({ username }));
const group = (container: HTMLElement) => container.firstElementChild as HTMLElement;
const slots = (container: HTMLElement) => Array.from(group(container).children) as HTMLElement[];
const bubble = (container: HTMLElement) =>
    container.querySelector<HTMLElement>('[data-avatar-count="true"]');

describe('AvatarGroup', () => {
    it('has three places of 24px by default', () => {
        const { container } = render(<AvatarGroup members={people('a', 'b', 'c', 'd', 'e')} />);
        expect(slots(container)).toHaveLength(3);
        expect(root(container).style.getPropertyValue('--size')).toBe('24px');
        expect(slots(container)[2].getAttribute('aria-label')).toBe('3 more avatars in this group');
        expect(slots(container)[2].title).toBe('3 more avatars in this group');
        expect(bubble(container)?.textContent).toBe('+3');
    });

    it('has no note while every member fits', () => {
        const { container } = render(<AvatarGroup members={people('a', 'b')} />);
        expect(slots(container)).toHaveLength(2);
        expect(container.querySelector('[aria-label*="more avatars"]')).toBeNull();
    });

    it('has a note without a bubble when one member is left', () => {
        const { container } = render(<AvatarGroup members={people('a', 'b', 'c')} />);
        expect(slots(container)[2].getAttribute('aria-label')).toBe('1 more avatars in this group');
        expect(container.querySelectorAll('[data-oxobz-avatar]')).toHaveLength(3);
        expect(bubble(container)).toBeNull();
    });

    it.each([
        ['username', (name: string) => ({ username: name })],
        ['url', (name: string) => ({ url: `/${name}.png` })],
        ['githubUser', (name: string) => ({ username: name, githubUser: true })],
        ['gitlabUser', (name: string) => ({ url: `/${name}.png`, gitlabUser: true })],
        ['bitbucketUser', (name: string) => ({ url: `/${name}.png`, bitbucketUser: true })],
    ])('shimmers again when the last place gets another member (%s)', async (_kind, member) => {
        const { container, rerender } = render(
            <AvatarGroup members={[...people('a', 'b'), member('c')]} />,
        );
        const last = () => slots(container)[2].querySelector('[data-oxobz-avatar]');
        fireEvent.load(image(slots(container)[2]));
        await waitFor(() => expect(last()?.getAttribute('data-resolved')).toBe('true'));
        rerender(<AvatarGroup members={[...people('a', 'b'), member('d')]} />);
        expect(last()?.getAttribute('data-resolved')).toBe('false');
    });

    it('limit={0} gives every member a place', () => {
        const { container } = render(
            <AvatarGroup members={people('a', 'b', 'c', 'd', 'e')} limit={0} />,
        );
        expect(container.querySelectorAll('[data-oxobz-avatar]')).toHaveLength(5);
        expect(bubble(container)).toBeNull();
    });

    it('extra adds to the count, and more than 9 is written as "9+"', () => {
        const { container, rerender } = render(
            <AvatarGroup members={people('a', 'b', 'c')} extra={8} />,
        );
        expect(bubble(container)?.textContent).toBe('+9');
        rerender(<AvatarGroup members={people('a', 'b', 'c')} extra={9} />);
        expect(bubble(container)?.textContent).toBe('9+');
        expect(slots(container)[2].getAttribute('aria-label')).toBe('10 more avatars in this group');
    });

    // Production leaves this place without a size, so its count cannot be read.
    it('gives the bubble the size of an avatar when only extra people are left', () => {
        const { container } = render(
            <AvatarGroup members={people('a', 'b')} extra={1} size={32} />,
        );
        expect(bubble(container)?.textContent).toBe('+1');
        expect(slots(container)[2].style.width).toBe('32px');
        expect(slots(container)[2].style.height).toBe('32px');
    });

    it('stacks the first member on top', () => {
        const { container } = render(<AvatarGroup members={people('a', 'b', 'c')} />);
        expect(slots(container).map((slot) => slot.style.zIndex)).toEqual(['2', '1', '0']);
    });

    // Without z-index the natural order puts the last one on top.
    it('reverse leaves the stacking to the order of the elements', () => {
        const { container } = render(<AvatarGroup members={people('a', 'b', 'c')} reverse />);
        expect(slots(container).map((slot) => slot.style.zIndex)).toEqual(['', '', '']);
    });

    // Measured live: 16->5, 24->7, 32->10, 48->14px.
    it.each([[16, '5px'], [24, '7px'], [32, '10px'], [48, '14px']])(
        'overlap="auto" at %ipx is %s',
        (size, overlap) => {
            const { container } = render(<AvatarGroup members={people('a')} size={size} />);
            expect(group(container).style.getPropertyValue('--avatar-overlap')).toBe(overlap);
        },
    );

    it('takes a fixed overlap', () => {
        const { container } = render(<AvatarGroup members={people('a', 'b')} overlap={0} />);
        expect(group(container).style.getPropertyValue('--avatar-overlap')).toBe('0px');
    });

    it('draws url members, and prefers the username', () => {
        const { container } = render(
            <AvatarGroup
                members={[{ url: 'https://x.dev/a.png' }, { url: 'https://x.dev/b.png', username: 'b' }]}
            />,
        );
        const pictures = Array.from(container.querySelectorAll('img'));
        expect(pictures.map((img) => img.getAttribute('src'))).toEqual([
            'https://x.dev/a.png',
            'https://vercel.com/api/www/avatar?s=48&u=b',
        ]);
    });

    it('draws a component member as it is', () => {
        const { container } = render(
            <AvatarGroup members={[{ component: <i>team</i> }, { username: 'b' }]} />,
        );
        expect(slots(container)[0].innerHTML).toBe('<i>team</i>');
    });

    it('draws git members, with their logo only when showIcon is set', () => {
        const members = [
            { username: 'rauchg', githubUser: true, name: 'Guillermo' },
            { url: '/lab.png', gitlabUser: true },
            { url: '/bucket.png', bitbucketUser: true },
        ];
        const { container, rerender } = render(<AvatarGroup members={members} />);
        expect((slots(container)[0].firstElementChild as HTMLElement).title).toBe('Guillermo');
        expect(image(container).getAttribute('src')).toBe(
            'https://avatars.githubusercontent.com/rauchg?s=48',
        );
        expect(container.querySelector('[data-git-type]')).toBeNull();

        rerender(<AvatarGroup members={members} showIcon iconBackground={false} />);
        const logos = Array.from(container.querySelectorAll('[data-git-type]'));
        expect(logos.map((logo) => logo.getAttribute('data-git-type'))).toEqual([
            'github',
            'gitlab',
            'bitbucket',
        ]);
        expect(container.querySelector('[data-icon-background]')).toBeNull();
    });

    it('passes lazy to every picture', () => {
        const { container } = render(<AvatarGroup members={people('a', 'b', 'c')} lazy />);
        expect(container.querySelectorAll('img[loading="lazy"]')).toHaveLength(3);
    });

    it('ariaHidden hides it from screen readers', () => {
        const { container } = render(<AvatarGroup members={people('a')} ariaHidden />);
        expect(group(container).getAttribute('aria-hidden')).toBe('true');
    });

    it('applies className and style without losing the overlap', () => {
        const { container } = render(
            <AvatarGroup members={people('a')} className="mine" style={{ marginTop: 4 }} />,
        );
        expect(group(container).className).toBe('group mine');
        expect(group(container).style.marginTop).toBe('4px');
        expect(group(container).style.getPropertyValue('--avatar-overlap')).toBe('7px');
    });
});

/* ------------------------------------------------------------------ */
/*  AvatarWithIcon                                                     */
/* ------------------------------------------------------------------ */

const icon = <svg data-testid="icon" />;
const iconBox = (container: HTMLElement) =>
    container.querySelector<HTMLElement>('div[aria-hidden="true"]')!;

describe('AvatarWithIcon', () => {
    it('puts the icon at the bottom left, without a background', () => {
        const { container } = render(<AvatarWithIcon icon={icon} size={32} />);
        expect(iconBox(container).style.left).toBe('-3px');
        expect(iconBox(container).style.bottom).toBe('-5px');
        expect(iconBox(container).hasAttribute('data-icon-background')).toBe(false);
        expect(iconBox(container).hasAttribute('data-git-type')).toBe(false);
    });

    it('takes another place, a hover title, a background and a git type', () => {
        const { container } = render(
            <AvatarWithIcon
                icon={icon}
                right={-3}
                bottom={0}
                iconTitle="Done"
                iconBackground
                gitType="gitlab"
            />,
        );
        expect(iconBox(container).style.left).toBe('');
        expect(iconBox(container).style.right).toBe('-3px');
        expect(iconBox(container).style.bottom).toBe('0px');
        expect(iconBox(container).title).toBe('Done');
        expect(iconBox(container).getAttribute('data-icon-background')).toBe('true');
        expect(iconBox(container).getAttribute('data-git-type')).toBe('gitlab');
    });

    // 0 is what `count && <Icon />` leaves behind.
    it.each([undefined, null, 0])('has no icon box with icon={%s}', (nothing) => {
        const { container } = render(<AvatarWithIcon icon={nothing} />);
        expect(iconBox(container)).toBeNull();
        expect(container.textContent).toBe('');
    });

    it('keeps style for itself and hands everything else to the avatar', () => {
        const { container } = render(
            <AvatarWithIcon size={40} style={{ marginTop: 4 }} className="mine" username="rauchg" />,
        );
        const wrapper = container.firstElementChild as HTMLElement;
        expect(wrapper.className).toBe('iconWrapper');
        expect(wrapper.style.marginTop).toBe('4px');
        expect(wrapper.style.getPropertyValue('--size')).toBe('40px');
        expect(root(container).className).toBe('avatar mine');
        expect(root(container).style.marginTop).toBe('');
        expect(root(container).getAttribute('aria-label')).toBe('Avatar for rauchg');
    });
});

/* ------------------------------------------------------------------ */
/*  Git avatars                                                        */
/* ------------------------------------------------------------------ */

describe.each([
    ['github', GitHubAvatar],
    ['gitlab', GitLabAvatar],
    ['bitbucket', BitbucketAvatar],
] as const)('%s avatar', (gitType, GitAvatar) => {
    const logo = (container: HTMLElement) => iconBox(container)?.querySelector('svg');

    it('is 30px with a 14px logo on a background by default', () => {
        const { container } = render(<GitAvatar username="rauchg" />);
        expect(root(container).style.getPropertyValue('--size')).toBe('30px');
        expect(iconBox(container).getAttribute('data-git-type')).toBe(gitType);
        expect(iconBox(container).getAttribute('data-icon-background')).toBe('true');
        expect(logo(container)?.getAttribute('width')).toBe('14');
    });

    it('takes iconSize, iconBackground and showIcon', () => {
        const { container, rerender } = render(
            <GitAvatar username="rauchg" iconSize={20} iconBackground={false} />,
        );
        expect(logo(container)?.getAttribute('height')).toBe('20');
        expect(iconBox(container).hasAttribute('data-icon-background')).toBe(false);
        rerender(<GitAvatar username="rauchg" showIcon={false} />);
        expect(iconBox(container)).toBeNull();
    });
});

describe('GitHubAvatar', () => {
    const address = (container: HTMLElement) => image(container).getAttribute('src');

    it('takes the picture of the GitHub account, without a name for it', () => {
        const { container } = render(<GitHubAvatar size={32} username="rauchg" />);
        expect(address(container)).toBe('https://avatars.githubusercontent.com/rauchg?s=64');
        expect(root(container).getAttribute('aria-label')).toBe('');
    });

    it('drops "[bot]" from the name and asks for /404 without a name', () => {
        const { container, rerender } = render(<GitHubAvatar username="dependabot[bot]" />);
        expect(address(container)).toBe('https://avatars.githubusercontent.com/dependabot?s=60');
        rerender(<GitHubAvatar username="" />);
        expect(address(container)).toBe('https://avatars.githubusercontent.com/404?s=60');
    });
});

describe('GitLabAvatar and BitbucketAvatar', () => {
    it('take the picture from url, or else from the username', () => {
        const { container, rerender } = render(<GitLabAvatar url="https://x.dev/lab.png" />);
        expect(image(container).getAttribute('src')).toBe('https://x.dev/lab.png');
        rerender(<BitbucketAvatar username="evilrabbit" />);
        expect(image(container).getAttribute('src')).toBe(
            'https://vercel.com/api/www/avatar?s=60&u=evilrabbit',
        );
        expect(root(container).getAttribute('aria-label')).toBe('Avatar for evilrabbit');
    });
});
