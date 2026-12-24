'use client';

import {
    forwardRef,
    useRef,
    type CSSProperties,
    type ElementType,
    type HTMLAttributes,
    type MouseEvent,
    type ReactNode,
} from 'react';
import { Highlight, Prism, type PrismTheme } from 'prism-react-renderer';
import { ChevronDown, LogoV0 } from '@oxobz/icons';
import { cn } from '../../utils/cn';
import { useLayoutEffect } from '../../utils/use-layout-effect';
import { ButtonLink, type ButtonVariant } from '../Button';
import { CopyButton } from '../CopyButton';
import { SplitButton, SplitButtonMenuItem } from '../SplitButton';
import { Tabs } from '../Tabs';
import { LanguageIcon } from './LanguageIcon';
import { v0Url } from './v0';
import styles from './CodeBlock.module.css';
import switcherStyles from './Switcher.module.css';

/* ------------------------------------------------------------------ */
/*  Register additional Prism languages not bundled by default         */
/*  (official pattern from prism-react-renderer docs)                  */
/*  Base set: markup, jsx, tsx, swift, kotlin, objectivec, js-extras,  */
/*  reason, rust, graphql, yaml, go, cpp, markdown, python, json       */
/*  + dependencies: clike, javascript, typescript, c, css              */
/* ------------------------------------------------------------------ */

/* prism-setup sets globalThis.Prism — MUST come before prismjs imports */
import './prism-setup';

/* The languages production adds, loaded from prismjs. Any other one is plain text.
   Explicit .js extension is required: prismjs has no exports map, so
   extensionless subpaths fail to resolve for Node ESM consumers. */
import 'prismjs/components/prism-lua.js';
import 'prismjs/components/prism-bash.js';
import 'prismjs/components/prism-sql.js';
import 'prismjs/components/prism-docker.js';
import 'prismjs/components/prism-toml.js';
import 'prismjs/components/prism-wgsl.js';

/* What production highlights Markdown with: the same grammar without tables. */
Prism.languages['markdown-source'] = Object.fromEntries(
    Object.entries(Prism.languages.markdown).filter(([token]) => token !== 'table'),
);

/** Languages that production highlights with the grammar of another one. */
const GRAMMAR = new Map(
    Object.entries({
        astro: 'jsx',
        markdown: 'markdown-source',
        md: 'markdown-source',
        mdx: 'markdown-source',
        next: 'jsx',
        svelte: 'jsx',
        vue: 'markup',
    }),
);

function grammarFor(language: string, filename?: string): string {
    const name = language.toLowerCase();
    if ((name === 'text' || name === 'plaintext') && filename?.toLowerCase().endsWith('.toml')) return 'toml';
    return GRAMMAR.get(name) ?? language;
}

/** Empty theme: all colors come from our CSS module, not from inline styles. */
const EMPTY_THEME: PrismTheme = { plain: {}, styles: [] };

const NO_LIGATURES: CSSProperties = { fontFeatureSettings: '"liga" off' };

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface SwitcherOption {
    /** Unique value for the option */
    value: string;
    /** Display label for the option */
    label: string;
}

/** Config object of the `switcher` and `tabs` props, in production's shape. */
export interface SwitcherConfig {
    /** Accessible name of the select or of the tab list. */
    ariaLabel?: string;
    options: SwitcherOption[];
    value: string;
    onChange: (value: string) => void;
}

export interface CodeBlockProps
    extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
    /** Code content as children (string) */
    children: string;

    /** Element or component rendered as the root. Default `'div'`. */
    as?: ElementType;

    /** Language for prism class (e.g. 'jsx', 'tsx', 'js') */
    language?: string;

    /** Filename to display in header, behind an icon picked by the language */
    filename?: string;

    /** Replaces the icon in front of the filename */
    filenameIcon?: ReactNode;

    /** What the copy button copies. Default: the code itself. */
    textToCopy?: string;

    /** Line numbers to highlight (1-based) */
    highlightedLinesNumbers?: number[];

    /** Line numbers marked as added (1-based) */
    addedLinesNumbers?: number[];

    /** Line numbers marked as removed (1-based) */
    removedLinesNumbers?: number[];

    /** Leaves the line numbers out, and with them the links to a line. */
    hideLineNumbers?: boolean;

    /**
     * Drops the border around the code so the block can sit flush inside
     * another frame.
     */
    borderless?: boolean;

    /** Indents the code by 20px, for content without line numbers. */
    custom?: boolean;

    /** Renders the highlighted `<pre>` alone: no frame, header or copy button. */
    pure?: boolean;

    /** Largest height of the code before it scrolls. */
    maxHeight?: CSSProperties['maxHeight'];

    /** Extra class for the inner `<pre>`. */
    preClassName?: string;

    /** Select-based language switcher, shown in the header next to the filename. */
    switcher?: SwitcherConfig;

    /**
     * Tabbed language switcher, shown in a row above the block. With more than
     * `maxItems` options it becomes a select in the header instead.
     */
    tabs?: SwitcherConfig;

    /** Most options that `tabs` shows as tabs, never more than 5. Default 4. */
    maxItems?: number;

    /** Extra content for the header, in front of the copy button. */
    headerActions?: ReactNode;

    /**
     * `overlay` floats the copy button over the code, also when there is a
     * header to hold it. Default `'header'`.
     */
    copyButtonPlacement?: 'header' | 'overlay';

    /** Called after every click on the copy button. */
    trackCopy?: () => void;

    /** Lets the code fill the height that is left in a flex column. */
    fill?: boolean;

    /** Adds a button below the code that takes it to v0.app. */
    v0?: 'ask' | 'build';
}

/* ------------------------------------------------------------------ */
/*  Parts                                                              */
/* ------------------------------------------------------------------ */

/** Select-based language switcher. */
function Switcher({ ariaLabel, options, value, onChange }: SwitcherConfig) {
    const current = options.find((option) => option.value === value) ?? options[0];

    return (
        <div className={switcherStyles.container}>
            <div aria-hidden="true" className={switcherStyles.visible}>
                <span>{current?.label}</span>
                <ChevronDown size={16} />
            </div>
            <select
                aria-label={ariaLabel}
                className={switcherStyles.select}
                value={value}
                onChange={(event) => onChange(event.target.value)}
            >
                {options.map((option) => (
                    <option key={option.value} className={switcherStyles.option} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
        </div>
    );
}

/** The buttons that take the code to v0.app. */
function V0Button({ action, code }: { action: 'ask' | 'build'; code: string }) {
    if (action === 'ask') {
        return (
            <ButtonLink href={v0Url('explain', code)} size="small" target="_blank" variant="secondary">
                <span aria-hidden="true" className={styles.v0Label}>
                    Ask
                    <LogoV0 size={20} />
                </span>
                <span className="oxobz-sr-only">Ask v0</span>
            </ButtonLink>
        );
    }

    return (
        <SplitButton
            Component={ButtonLink}
            buttonProps={{
                href: v0Url('build-minimal', code),
                rel: 'noopener noreferrer',
                size: 'small',
                target: '_blank',
                variant: 'secondary',
            }}
            menuAlignment="bottom-end"
            menuButtonLabel="open in v0"
            /* Each item is a link. In production the link is around the item, right inside the <ul>. */
            menuItems={
                <>
                    <SplitButtonMenuItem
                        description="A minimal example using just this code"
                        menuItemProps={{ href: v0Url('build-minimal', code), target: '_blank' }}
                        title="MVP Example"
                    />
                    <SplitButtonMenuItem
                        description="A full example app using this code"
                        menuItemProps={{ href: v0Url('build-full', code), target: '_blank' }}
                        title="Full Example"
                    />
                </>
            }
            menuProps={{ width: 264 }}
        >
            <span aria-hidden="true" className={styles.v0Label}>
                Open in
                <LogoV0 size={20} />
            </span>
            <span className="oxobz-sr-only">Open in v0</span>
        </SplitButton>
    );
}

/* ------------------------------------------------------------------ */
/*  Links to a line                                                    */
/* ------------------------------------------------------------------ */

/** Production's own hash, so that a link to a line reads the same there and here. */
function hash(text: string): string {
    let value = 0;
    for (let i = 0; i < text.length; i++) value = ((value << 5) - value + text.charCodeAt(i)) | 0;
    return Math.abs(value).toString(16).padStart(8, '0').slice(0, 8);
}

/** Puts the clicked line in the address bar, without a jump, and marks only that one. */
function linkToLine(event: MouseEvent<HTMLButtonElement>) {
    const line = event.currentTarget.parentElement;
    if (!line) return;
    window.history.pushState(null, '', `#${line.id}`);
    document
        .querySelectorAll('[data-oxobz-code-block-line]')
        .forEach((other) => other.removeAttribute('data-active'));
    line.setAttribute('data-active', 'true');
}

/* ------------------------------------------------------------------ */
/*  CodeBlock                                                          */
/* ------------------------------------------------------------------ */

/**
 * Syntax-highlighted code with a copy button, line numbers that link to their
 * line, and an optional header.
 *
 * Port of production's CodeBlock and the frame around it (turbopack modules
 * 275067 and 434039, read 24 Dec 2026).
 *
 * ```html
 * <div class="wrapper" data-oxobz-code-block="">
 *   [tabs row]
 *   [<div class="header" data-section="tabs">filename, actions, copy</div>]
 *   [floating copy button, when there is no header]
 *   <div class="content" data-section="content">
 *     <pre><code>
 *       <div class="line"><button class="lineNumber">1</button><div class="token-line">…</div></div>
 *     </code></pre>
 *   </div>
 *   [v0 button]
 * </div>
 * ```
 */
const CodeBlock = forwardRef<HTMLDivElement, CodeBlockProps>(
    (
        {
            children,
            as: Root = 'div',
            language = 'jsx',
            filename,
            filenameIcon,
            textToCopy,
            highlightedLinesNumbers,
            addedLinesNumbers,
            removedLinesNumbers,
            hideLineNumbers,
            borderless,
            custom,
            pure,
            maxHeight,
            preClassName,
            switcher,
            tabs,
            maxItems = 4,
            headerActions,
            copyButtonPlacement = 'header',
            trackCopy,
            fill,
            v0,
            className,
            ...rest
        },
        ref,
    ) => {
        const codeRef = useRef<HTMLElement>(null);
        const blockId = hash(filename ?? children);

        /* Opened through a link to a line: show that line. */
        useLayoutEffect(() => {
            const { hash: anchor } = window.location;
            if (!/^#C[a-zA-Z0-9]*-L\d*$/.test(anchor)) return;
            const line = codeRef.current?.querySelector(anchor);
            line?.scrollIntoView({ block: 'center' });
            line?.setAttribute('data-active', 'true');
        }, []);

        const code = (
            <Highlight code={children} language={grammarFor(language, filename)} theme={EMPTY_THEME}>
                {({ className: prismClassName, tokens, getLineProps, getTokenProps }) => (
                    <pre className={cn(prismClassName, styles.pre, preClassName)} style={{ maxHeight }}>
                        <code
                            ref={codeRef}
                            className={styles.code}
                            data-oxobz-code-block="true"
                            style={NO_LIGATURES}
                        >
                            {tokens.map((line, index) => {
                                const number = index + 1;
                                return (
                                    <div
                                        key={number}
                                        id={`C${blockId}-L${number}`}
                                        className="line"
                                        data-oxobz-code-block-line="true"
                                        data-highlighted={highlightedLinesNumbers?.includes(number)}
                                        data-added={addedLinesNumbers?.includes(number)}
                                        data-removed={removedLinesNumbers?.includes(number)}
                                        style={NO_LIGATURES}
                                    >
                                        {!hideLineNumbers && (
                                            <button
                                                aria-hidden="true"
                                                tabIndex={-1}
                                                type="button"
                                                aria-label="Add line anchor to the URL"
                                                className={styles.lineNumber}
                                                onClick={linkToLine}
                                            >
                                                {number}
                                            </button>
                                        )}
                                        <div {...getLineProps({ line })}>
                                            {/* The only inline style this emits is inline-block on
                                                the empty token of a blank "plain" line. */}
                                            {line.map((token, i) => (
                                                <span key={i} {...getTokenProps({ token })} />
                                            ))}
                                        </div>
                                    </div>
                                );
                            })}
                        </code>
                    </pre>
                )}
            </Highlight>
        );

        if (pure) return code;

        const text = textToCopy || children;
        /* A filename containing "tailwind" wins over the language, its extension stands in for an empty one. */
        const agentLanguage = filename?.includes('tailwind')
            ? 'tailwind'
            : language || filename?.split('.').pop();

        const showTabs = !!tabs && tabs.options.length <= Math.min(maxItems, 5);
        const hasBar = !!(filename || headerActions);
        const hasHeader = hasBar || (!!tabs && !showTabs);
        const floats = !(hasBar || tabs) || copyButtonPlacement === 'overlay';
        const floatsBesideHeader = floats && !!(hasBar || tabs);

        const copyButton = (buttonClassName: string, variant: ButtonVariant) => (
            <CopyButton
                className={buttonClassName}
                label="Copy to clipboard"
                onClick={() => trackCopy?.()}
                textToCopy={text}
                variant={variant}
            />
        );

        return (
            <Root
                {...rest}
                ref={ref}
                className={cn(styles.wrapper, custom && styles.custom, className)}
                data-agent-content="code"
                data-agent-filename={filename}
                data-agent-language={agentLanguage}
                data-oxobz-code-block=""
            >
                {showTabs && (
                    <div
                        className={cn(styles.tabsRow, !hasBar && styles.tabsRowEdge)}
                        style={{ scrollbarWidth: 'none' }}
                    >
                        <Tabs
                            aria-label={tabs.ariaLabel}
                            className={styles.tabs}
                            selected={tabs.value}
                            setSelected={tabs.onChange}
                            tabs={tabs.options.map((option) => ({ title: option.label, value: option.value }))}
                            variant="secondary"
                        />
                        {!hasBar && !floats && copyButton(styles.copyButton, 'tertiary')}
                    </div>
                )}

                {hasHeader && (
                    <div
                        className={cn(
                            styles.header,
                            !!(filename || tabs) && styles.headerFramed,
                            floatsBesideHeader && styles.headerBesideCopy,
                        )}
                        data-section="tabs"
                    >
                        {filename && (
                            <div className={styles.fileName}>
                                <div aria-hidden="true" className={styles.iconWrapper}>
                                    {filenameIcon ?? <LanguageIcon language={agentLanguage ?? ''} />}
                                </div>
                                <span className={styles.filenameP}>{filename}</span>
                            </div>
                        )}
                        <div
                            className={cn(
                                styles.actions,
                                !!headerActions && styles.actionsWide,
                                !hasBar && styles.actionsEnd,
                            )}
                        >
                            {headerActions}
                            {tabs && !showTabs && <Switcher {...tabs} />}
                            {switcher && <Switcher {...switcher} />}
                            {!floats && copyButton(styles.copyButton, 'tertiary')}
                        </div>
                    </div>
                )}

                {floats &&
                    copyButton(
                        cn(styles.floatingCopy, floatsBesideHeader && styles.floatingBesideHeader),
                        floatsBesideHeader ? 'tertiary' : 'secondary',
                    )}

                <div
                    className={cn(
                        styles.content,
                        !(filename || tabs) && styles.contentTop,
                        !v0 && styles.contentBottom,
                        borderless && styles.borderless,
                        fill && styles.fill,
                    )}
                    data-section="content"
                >
                    {code}
                </div>

                {v0 && (
                    <div className={styles.footer}>
                        <V0Button action={v0} code={text} />
                    </div>
                )}
            </Root>
        );
    },
);

CodeBlock.displayName = 'CodeBlock';

export { CodeBlock };
