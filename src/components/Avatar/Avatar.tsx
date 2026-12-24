'use client';

/**
 * Avatar, AvatarGroup, AvatarWithIcon and the git avatars.
 *
 * Source: live vercel.com/geist/avatar, turbopack modules 699774 (Avatar),
 * 445394 and next/image (the picture) and 57215 (the rest), read 24 Dec 2026.
 *
 * Left out, because they only mean something inside Vercel: teamId, projectId,
 * uid, and the image hashes with their dark and blurred versions.
 */

import {
    forwardRef,
    useCallback,
    useEffect,
    useRef,
    useState,
    type ComponentType,
    type CSSProperties,
    type HTMLAttributes,
    type ReactNode,
} from 'react';
import * as ReactDOM from 'react-dom';
import { LogoGithub } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import styles from './Avatar.module.css';

// React 18 has no preload(). It is taken from a copy, because webpack, and with it Next.js 14,
// stops at an import of a name that the installed react-dom does not have.
const { preload }: Partial<typeof ReactDOM> = { ...ReactDOM };

/* ------------------------------------------------------------------ */
/*  Avatar                                                             */
/* ------------------------------------------------------------------ */

export interface AvatarProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
    /** Vercel username. The picture comes from Vercel's public avatar service, as
     *  does the default picture when `username`, `url` and `src` are all absent. */
    username?: string;
    /** Address of the picture. Wins over `username`. */
    url?: string;
    /** Address of the picture. Wins over `url`. */
    src?: string;
    /** Literal name of the person or team, for screen readers and the hover title.
     *  @default `Avatar for {username}` */
    title?: string;
    /** Width and height in pixels. @default 80 */
    size?: number;
    /** Round, with a thin ring. `false` gives a square with soft corners. @default true */
    mask?: boolean;
    /** Loading shell: no picture, and the shimmer keeps running. */
    placeholder?: boolean;
    /** 1–2 uppercase letters, to be used with `placeholder`: a picture covers them. */
    letter?: string;
    /** Inline style of the letters. */
    letterStyles?: CSSProperties;
    /** Class of the picture itself. */
    imageClassName?: string;
    /** Load the picture only when it comes near the viewport. @default false */
    lazy?: boolean;
    /** Preload the picture. */
    priority?: boolean;
    /** Hide the avatar from screen readers. */
    ariaHidden?: boolean;
    /** Called once the picture is loaded and decoded. */
    onLoadingComplete?: () => void;
    /** Called when the picture cannot be loaded. */
    onError?: () => void;
}

interface AvatarImageProps {
    src: string;
    label: string;
    size: number;
    lazy: boolean;
    className?: string;
    onLoad: () => void;
    onError: () => void;
}

/** The part of next/image that Avatar relies on. */
function AvatarImage({ src, label, size, lazy, className, onLoad, onError }: AvatarImageProps) {
    const loaded = useRef(false);
    const [failed, setFailed] = useState(false);

    // Decoding can outlast a rerender, and then the newest callback is the one to call.
    const latestOnLoad = useRef(onLoad);
    useEffect(() => {
        latestOnLoad.current = onLoad;
    }, [onLoad]);

    const handleLoad = (img: HTMLImageElement) => {
        if (loaded.current) return;
        loaded.current = true;
        ('decode' in img ? img.decode() : Promise.resolve())
            .catch(() => {})
            .then(() => {
                if (img.isConnected) latestOnLoad.current();
            });
    };

    // A server-rendered picture can finish before React listens, and then its
    // events are lost: `complete` tells that it loaded, and setting the address
    // again repeats the error if it failed.
    const onMount = useCallback((img: HTMLImageElement | null) => {
        if (!img) return;
        img.src = img.src;
        if (img.complete) handleLoad(img);
    }, []);

    return (
        <img
            ref={onMount}
            data-version="v1"
            alt={label}
            title={label}
            loading={lazy ? 'lazy' : 'eager'}
            width={size}
            height={size}
            decoding="sync"
            data-nimg="1"
            className={cn(styles.image, className)}
            src={src}
            // Hides the alt text while loading; it shows once the picture has failed.
            style={failed ? {} : { color: 'transparent' }}
            onLoad={(event) => handleLoad(event.currentTarget)}
            onError={() => {
                setFailed(true);
                onError();
            }}
        />
    );
}

function serviceImage(size: number, username?: string) {
    const query = new URLSearchParams({ s: String(size * 2) });
    if (username) query.set('u', username);
    return `https://vercel.com/api/www/avatar?${query}`;
}

export const Avatar = forwardRef<HTMLSpanElement, AvatarProps>(
    (
        {
            username,
            url,
            src,
            title,
            size = 80,
            mask = true,
            placeholder,
            letter,
            letterStyles,
            imageClassName,
            lazy = false,
            priority,
            ariaHidden,
            onLoadingComplete,
            onError,
            className,
            style,
            ...props
        },
        ref,
    ) => {
        // Kept outside the keyed span, so a new picture does not shimmer again.
        const [resolved, setResolved] = useState(false);

        const image = placeholder ? undefined : src || url || serviceImage(size, username);

        let label = title || (username ? `Avatar for ${username}` : '');
        if (placeholder) label = 'Placeholder Avatar';
        else if (letter) label = `Avatar with initials: ${letter}`;

        if (priority && image) preload?.(image, { as: 'image' });

        return (
            <span
                key={image}
                ref={ref}
                aria-hidden={ariaHidden}
                aria-label={label}
                className={cn(styles.avatar, className)}
                data-oxobz-avatar=""
                data-mask={mask}
                data-resolved={resolved}
                data-version="v1"
                role="img"
                style={{ '--size': `${size}px`, ...style } as CSSProperties}
                {...props}
            >
                {image && (
                    <AvatarImage
                        src={image}
                        label={label}
                        size={size}
                        lazy={lazy}
                        className={imageClassName}
                        onLoad={() => {
                            setResolved(true);
                            onLoadingComplete?.();
                        }}
                        onError={() => {
                            setResolved(true);
                            onError?.();
                        }}
                    />
                )}
                {letter && (
                    <span className={styles.avatarLetter} style={letterStyles}>
                        {letter}
                    </span>
                )}
            </span>
        );
    },
);

Avatar.displayName = 'Avatar';

/* ------------------------------------------------------------------ */
/*  AvatarGroup                                                        */
/* ------------------------------------------------------------------ */

export interface AvatarGroupMember {
    /** Vercel username, or the GitHub one together with `githubUser`. */
    username?: string;
    /** Address of the picture, used when there is no `username`. */
    url?: string;
    /** Draws a GitHubAvatar, from `username`. */
    githubUser?: boolean;
    /** Draws a GitLabAvatar, from `url`. */
    gitlabUser?: boolean;
    /** Draws a BitbucketAvatar, from `url`. */
    bitbucketUser?: boolean;
    /** Hover title of a git member. */
    name?: string;
    /** Drawn instead of an avatar. */
    component?: ReactNode;
}

export interface AvatarGroupProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
    members: AvatarGroupMember[];
    /** Number of places. The last one goes to the members that no longer fit: the
     *  first of them, under a "+N" bubble once there are two or more. `0` gives
     *  every member a place. @default 3 */
    limit?: number;
    /** People to count in the bubble without having them in `members`. @default 0 */
    extra?: number;
    /** Width and height of each avatar in pixels. @default 24 */
    size?: number;
    /** Overlap in pixels. `'auto'` is 30% of `size`. @default 'auto' */
    overlap?: 'auto' | number;
    /** Put the last member on top of the stack instead of the first. */
    reverse?: boolean;
    /** Show the git logo on git members. @default false */
    showIcon?: boolean;
    /** Draw that logo on a round background. @default true */
    iconBackground?: boolean;
    /** Load each picture only when it comes near the viewport. @default false */
    lazy?: boolean;
    /** Hide the group from screen readers. */
    ariaHidden?: boolean;
}

export function AvatarGroup({
    members,
    limit = 3,
    extra = 0,
    size = 24,
    overlap = 'auto',
    reverse = false,
    showIcon = false,
    iconBackground = true,
    lazy = false,
    ariaHidden,
    className,
    style,
    ...props
}: AvatarGroupProps) {
    const places = (limit || members.length) - 1;
    const shown = members.slice(0, places);
    const rest = members.slice(places);
    const more = rest.length + extra;
    const note = `${more} more avatars in this group`;

    const draw = (member: AvatarGroupMember) => {
        if ('component' in member) return member.component;
        const { username, url, name } = member;
        // The last place stays when its member changes. With a key the avatar in it
        // is a new one, which shimmers until its own picture is there.
        const key = username || url;
        const git = { iconBackground, lazy, showIcon, size };
        if (member.githubUser) {
            return <span key={key} title={name}><GitHubAvatar {...git} username={username} /></span>;
        }
        if (member.gitlabUser) {
            return <span key={key} title={name}><GitLabAvatar {...git} url={url} /></span>;
        }
        if (member.bitbucketUser) {
            return <span key={key} title={name}><BitbucketAvatar {...git} url={url} /></span>;
        }
        return <Avatar key={key} lazy={lazy} size={size} {...(username ? { username } : { url })} />;
    };

    return (
        <div
            aria-hidden={ariaHidden}
            className={cn(styles.group, className)}
            style={
                {
                    '--avatar-overlap': `${overlap === 'auto' ? Math.round(0.3 * size) : overlap}px`,
                    ...style,
                } as CSSProperties
            }
            {...props}
        >
            {shown.map((member, i) => (
                <span
                    key={member.username || member.url || i}
                    className={styles.groupAvatar}
                    style={reverse ? undefined : { zIndex: shown.length - i }}
                >
                    {draw(member)}
                </span>
            ))}
            {more > 0 && (
                <span
                    aria-label={note}
                    className={styles.groupAvatar}
                    style={{
                        zIndex: reverse ? undefined : 0,
                        // With only `extra` people here no avatar gives this place its
                        // size. Production leaves it at 0, so "+N" is an unreadable
                        // sliver and "+1" is not drawn at all.
                        ...(rest.length === 0 && { width: size, height: size }),
                    }}
                    title={note}
                >
                    {rest.length > 0 && draw(rest[0])}
                    {(more > 1 || rest.length === 0) && (
                        <span className={cn(styles.noteText, 'dark-theme')} data-avatar-count="true">
                            {more > 9 ? '9+' : `+${more}`}
                        </span>
                    )}
                </span>
            )}
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  AvatarWithIcon                                                     */
/* ------------------------------------------------------------------ */

/** Everything but `style` and the icon's own props goes to the Avatar. */
export interface AvatarWithIconProps extends AvatarProps {
    icon?: ReactNode;
    /** Draw the icon on a round background. */
    iconBackground?: boolean;
    /** Hover title of the icon. */
    iconTitle?: string;
    /** Place of the icon in pixels. @default -3, unless `right` is given */
    left?: number;
    right?: number;
    /** @default -5 */
    bottom?: number;
    /** Gives the icon the colors of a git provider. */
    gitType?: 'github' | 'gitlab' | 'bitbucket';
}

export function AvatarWithIcon({
    icon,
    iconBackground,
    iconTitle,
    left,
    right,
    bottom = -5,
    gitType,
    size = 80,
    style,
    ...props
}: AvatarWithIconProps) {
    return (
        <div
            className={styles.iconWrapper}
            style={{ ...style, '--size': `${size}px` } as CSSProperties}
        >
            <Avatar size={size} {...props} />
            {icon ? (
                <div
                    aria-hidden="true"
                    className={styles.icon}
                    data-git-type={gitType}
                    data-icon-background={iconBackground ? 'true' : undefined}
                    style={{ left: left ?? (right === undefined ? -3 : undefined), bottom, right }}
                    title={iconTitle}
                >
                    {icon}
                </div>
            ) : null}
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  GitHubAvatar, GitLabAvatar, BitbucketAvatar                        */
/* ------------------------------------------------------------------ */

export interface GitAvatarProps extends Omit<AvatarWithIconProps, 'gitType'> {
    /** Show the provider's logo. @default true */
    showIcon?: boolean;
    /** Width and height of that logo in pixels. @default 14 */
    iconSize?: number;
}

interface LogoProps {
    size?: number;
}

function GitLabLogo({ size }: LogoProps) {
    return (
        <svg aria-label="gitlab" height={size} viewBox="0 0 24 22" width={size} style={{ color: 'white' }}>
            <path d="M1.279 8.29L.044 12.294c-.117.367 0 .78.325 1.014l11.323 8.23-.009-.012-.03-.039L1.279 8.29zM22.992 13.308a.905.905 0 00.325-1.014L22.085 8.29 11.693 21.52l11.299-8.212z" fill="currentColor" />
            <path d="M1.279 8.29l10.374 13.197.03.039.01-.006L22.085 8.29H1.28z" fill="currentColor" opacity="0.4" />
            <path d="M15.982 8.29l-4.299 13.236-.004.011.014-.017L22.085 8.29h-6.103zM7.376 8.29H1.279l10.374 13.197L7.376 8.29z" fill="currentColor" opacity="0.6" />
            <path d="M18.582.308l-2.6 7.982h6.103L19.48.308c-.133-.41-.764-.41-.897 0zM1.279 8.29L3.88.308c.133-.41.764-.41.897 0l2.6 7.982H1.279z" fill="currentColor" opacity="0.4" />
        </svg>
    );
}

// The gradient id is written this way in production's own source.
function BitbucketLogo({ size }: LogoProps) {
    return (
        <svg height={size} viewBox="-2 -2 65 59" width={size}>
            <defs>
                <linearGradient id="bitbucket-:r3:" x1="104.953%" x2="46.569%" y1="21.921%" y2="75.234%">
                    <stop offset="7%" stopColor="currentColor" stopOpacity=".4" />
                    <stop offset="100%" stopColor="currentColor" />
                </linearGradient>
            </defs>
            <path d="M59.696 18.86h-18.77l-3.15 18.39h-13L9.426 55.47a2.71 2.71 0 001.75.66h40.74a2 2 0 002-1.68l5.78-35.59z" fill="url(#bitbucket-:r3:)" fillRule="nonzero" transform="translate(-.026 .82)" />
            <path d="M2 .82a2 2 0 00-2 2.32l8.49 51.54a2.7 2.7 0 00.91 1.61 2.71 2.71 0 001.75.66l15.76-18.88H24.7l-3.47-18.39h38.44l2.7-16.53a2 2 0 00-2-2.32L2 .82z" fill="currentColor" fillRule="nonzero" />
        </svg>
    );
}

interface GitAvatarBaseProps extends GitAvatarProps {
    gitType: 'github' | 'gitlab' | 'bitbucket';
    logo: ComponentType<LogoProps>;
}

function GitAvatar({
    logo: Logo,
    size = 30,
    showIcon = true,
    iconSize = 14,
    iconBackground = true,
    icon = <Logo size={iconSize} />,
    ...props
}: GitAvatarBaseProps) {
    return (
        <AvatarWithIcon
            icon={showIcon ? icon : null}
            iconBackground={iconBackground}
            size={size}
            {...props}
        />
    );
}

/**
 * The picture is the one of the GitHub account; a missing name leads to `/404`,
 * so GitHub answers with its own fallback. Production pins the logo at 14px
 * with a class, which leaves `iconSize` without effect there; here it works.
 */
export function GitHubAvatar({ username, size = 30, ...props }: GitAvatarProps) {
    const account = (username || '404').replace('[bot]', '');
    return (
        <GitAvatar
            gitType="github"
            logo={LogoGithub}
            size={size}
            src={`https://avatars.githubusercontent.com/${account}?s=${size * 2}`}
            {...props}
        />
    );
}

export function GitLabAvatar(props: GitAvatarProps) {
    return <GitAvatar gitType="gitlab" logo={GitLabLogo} {...props} />;
}

export function BitbucketAvatar(props: GitAvatarProps) {
    return <GitAvatar gitType="bitbucket" logo={BitbucketLogo} {...props} />;
}
