import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { createRef } from 'react';
import { CodeBlock, type SwitcherOption } from './CodeBlock';

const MULTILINE_CODE = 'const a = 1;\nconst b = 2;\nconst c = 3;';

const SWITCHER_OPTIONS: SwitcherOption[] = [
    { value: 'js', label: 'JavaScript' },
    { value: 'ts', label: 'TypeScript' },
];

/* navigator.clipboard does not exist in jsdom — define a mock once */
const writeTextMock = vi.fn(() => Promise.resolve());

beforeAll(() => {
    Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: writeTextMock },
        configurable: true,
    });
});

/* jsdom has no layout, so no scrollIntoView either */
const scrollIntoViewMock = vi.fn();
Element.prototype.scrollIntoView = scrollIntoViewMock;

beforeEach(() => {
    writeTextMock.mockClear();
    scrollIntoViewMock.mockClear();
    // The tests of links to a line change the address: reset between tests.
    window.history.replaceState(null, '', '/');
});

/** Root wrapper has data-oxobz-code-block="" (the inner <code> has "true") */
const getRoot = (container: HTMLElement) =>
    container.querySelector('div[data-oxobz-code-block=""]');

const getContent = (container: HTMLElement) =>
    container.querySelector('[data-section="content"]');

const getCopy = () => screen.getByRole('button', { name: 'Copy to clipboard' });

/** Every rendered code line carries data-oxobz-code-block-line="true" */
const getLines = (container: HTMLElement) =>
    container.querySelectorAll('[data-oxobz-code-block-line="true"]');

describe('CodeBlock', () => {
    // ── Basic rendering ──

    it('renders the code string inside a <pre>', () => {
        const { container } = render(<CodeBlock>{'hello world'}</CodeBlock>);
        const pre = container.querySelector('pre');
        expect(pre).toBeInTheDocument();
        expect(pre?.textContent).toContain('hello world');
    });

    it('root wrapper has data-oxobz-code-block="" and the wrapper class', () => {
        const { container } = render(<CodeBlock>{'x'}</CodeBlock>);
        expect(getRoot(container)?.className).toBe('wrapper');
    });

    it('renders <code> with code class and data-oxobz-code-block="true"', () => {
        const { container } = render(<CodeBlock>{'x'}</CodeBlock>);
        const code = container.querySelector('code');
        expect(code?.className).toContain('code');
        expect(code).toHaveAttribute('data-oxobz-code-block', 'true');
    });

    it('each line div has class "line" and the line data attribute', () => {
        const { container } = render(<CodeBlock>{MULTILINE_CODE}</CodeBlock>);
        const lines = getLines(container);
        expect(lines).toHaveLength(3);
        lines.forEach((line) => {
            expect(line.className).toBe('line');
        });
    });

    it('shows a trailing newline as an empty numbered line, as production does', () => {
        const { container } = render(<CodeBlock>{'line1\nline2\n'}</CodeBlock>);
        expect(getLines(container)).toHaveLength(3);
    });

    // ── language prop ──

    it('defaults to jsx language on the <pre> class', () => {
        const { container } = render(<CodeBlock>{'const a = 1;'}</CodeBlock>);
        const pre = container.querySelector('pre');
        expect(pre?.className).toContain('prism-code');
        expect(pre?.className).toContain('language-jsx');
        expect(pre?.className).toContain('pre');
    });

    it('applies the given language to the <pre> class', () => {
        const { container } = render(
            <CodeBlock language="tsx">{'const a = 1;'}</CodeBlock>,
        );
        expect(container.querySelector('pre')?.className).toContain('language-tsx');
    });

    it('labels the root for agents with the content kind and the language', () => {
        const { container } = render(<CodeBlock language="html">{'<p>hi</p>'}</CodeBlock>);
        const root = getRoot(container);
        expect(root).toHaveAttribute('data-agent-content', 'code');
        expect(root).toHaveAttribute('data-agent-language', 'html');
        expect(root).not.toHaveAttribute('data-agent-filename');
    });

    it('adds the filename label, and "tailwind" in the filename wins as the language', () => {
        const { container, rerender } = render(
            <CodeBlock filename="Table.jsx">{'const a = 1;'}</CodeBlock>,
        );
        expect(getRoot(container)).toHaveAttribute('data-agent-filename', 'Table.jsx');
        expect(getRoot(container)).toHaveAttribute('data-agent-language', 'jsx');
        rerender(
            <CodeBlock filename="tailwind.config.js" language="js">
                {'const a = 1;'}
            </CodeBlock>,
        );
        expect(getRoot(container)).toHaveAttribute('data-agent-language', 'tailwind');
        rerender(<CodeBlock filename="Table.tsx" language="">{'x'}</CodeBlock>);
        expect(getRoot(container)).toHaveAttribute('data-agent-language', 'tsx');
    });

    it('draws the border around the code unless borderless is set', () => {
        const { container, rerender } = render(<CodeBlock>{'const a = 1;'}</CodeBlock>);
        expect(getContent(container)?.className).toBe('content contentTop contentBottom');
        rerender(<CodeBlock borderless>{'const a = 1;'}</CodeBlock>);
        expect(getContent(container)?.className).toContain('borderless');
    });

    it('appends preClassName after the prism and module classes on the <pre>', () => {
        const { container } = render(
            <CodeBlock preClassName="custom-pre">{'const a = 1;'}</CodeBlock>,
        );
        const pre = container.querySelector('pre');
        expect(pre?.className).toContain('language-jsx');
        expect(pre?.className.endsWith('custom-pre')).toBe(true);
    });

    it('lets the library style through: inline-block on a blank "plain" line only', () => {
        const { container } = render(<CodeBlock>{'const a = 1;\n\nconst b = 2;'}</CodeBlock>);
        const lines = getLines(container);
        expect(lines).toHaveLength(3);
        const blank = lines[1].querySelectorAll('.token');
        expect(blank).toHaveLength(1);
        expect(blank[0].className).toBe('token plain');
        expect(blank[0].getAttribute('style')).toBe('display: inline-block;');
        lines[0].querySelectorAll('.token').forEach((token) => {
            expect(token).not.toHaveAttribute('style');
        });
    });

    it('adds no inline style to a blank line inside JSX text ("plain-text" token)', () => {
        const { container } = render(<CodeBlock>{'<A>\n\n</A>'}</CodeBlock>);
        const lines = getLines(container);
        expect(lines).toHaveLength(3);
        const blank = lines[1].querySelectorAll('.token');
        expect(blank).toHaveLength(1);
        expect(blank[0].className).toBe('token plain-text');
        expect(blank[0]).not.toHaveAttribute('style');
    });

    it('tokenizes code — keyword tokens get the prism token class', () => {
        const { container } = render(<CodeBlock>{'const a = 1;'}</CodeBlock>);
        const keyword = container.querySelector('.token.keyword');
        expect(keyword).toBeInTheDocument();
        expect(keyword?.textContent).toBe('const');
    });

    it('supports extra prismjs languages registered via prism-setup (bash, wgsl)', () => {
        const { container, rerender } = render(
            <CodeBlock language="bash">{'echo "hello world"'}</CodeBlock>,
        );
        expect(container.querySelector('pre')?.className).toContain('language-bash');
        // If bash were not registered, everything would tokenize as plain text
        expect(container.querySelector('.token.string')).toBeInTheDocument();
        rerender(<CodeBlock language="wgsl">{'fn main() {}'}</CodeBlock>);
        expect(container.querySelector('.token.keyword')).toHaveTextContent('fn');
    });

    it.each(['diff', 'php', 'constructor'])('leaves %s plain: production has no grammar for it', (language) => {
        const { container } = render(
            <CodeBlock filename="a.x" language={language}>{'- if ("a") { // b'}</CodeBlock>,
        );
        const tokens = container.querySelectorAll('.token');
        expect(tokens).toHaveLength(1);
        expect(tokens[0].className).toBe('token plain');
    });

    it.each([
        ['next', 'jsx'],
        ['svelte', 'jsx'],
        ['Astro', 'jsx'],
        ['vue', 'markup'],
        ['mdx', 'markdown-source'],
    ])('highlights %s with the %s grammar, and still labels it by its own name', (language, grammar) => {
        const { container } = render(<CodeBlock language={language}>{'x'}</CodeBlock>);
        expect(container.querySelector('pre')?.className).toContain(`language-${grammar}`);
        expect(getRoot(container)).toHaveAttribute('data-agent-language', language);
    });

    it('reads a text block with a .toml filename as TOML', () => {
        const { container, rerender } = render(
            <CodeBlock filename="Pipfile.toml" language="text">{'a = 1'}</CodeBlock>,
        );
        expect(container.querySelector('pre')?.className).toContain('language-toml');
        rerender(<CodeBlock language="text">{'a = 1'}</CodeBlock>);
        expect(container.querySelector('pre')?.className).toContain('language-text');
    });

    it('highlights Markdown without its table tokens', () => {
        const { container } = render(
            <CodeBlock language="md">{'# Title\n\n| a | b |\n| - | - |\n| 1 | 2 |\n'}</CodeBlock>,
        );
        expect(container.querySelector('.token.title')).toBeInTheDocument();
        expect(container.querySelector('.token.table')).toBeNull();
    });

    // ── filename header ──

    it('renders the filename in a header that caps the frame', () => {
        const { container } = render(<CodeBlock filename="Table.jsx">{'x'}</CodeBlock>);
        const header = container.querySelector('[data-section="tabs"]');
        expect(header?.className).toBe('header headerFramed');
        expect(header).toContainElement(screen.getByText('Table.jsx'));
        expect(getContent(container)?.className).toBe('content contentBottom');
    });

    it('does not render header without filename', () => {
        const { container } = render(<CodeBlock>{'x'}</CodeBlock>);
        expect(container.querySelector('[data-section="tabs"]')).toBeNull();
    });

    it('renders filenameIcon inside an aria-hidden iconWrapper', () => {
        const { container } = render(
            <CodeBlock
                filename="index.ts"
                filenameIcon={<svg data-testid="file-icon" />}
            >
                {'x'}
            </CodeBlock>,
        );
        const icon = screen.getByTestId('file-icon');
        const iconWrapper = icon.parentElement;
        expect(iconWrapper?.className).toContain('iconWrapper');
        expect(iconWrapper).toHaveAttribute('aria-hidden', 'true');
        expect(container.querySelector('.header')).toContainElement(icon);
    });

    it('picks the icon by language, and "tailwind" in the filename wins', () => {
        const drawing = (language: string, filename: string) => {
            const { container, unmount } = render(
                <CodeBlock filename={filename} language={language}>{'x'}</CodeBlock>,
            );
            const viewBox = container.querySelector('.iconWrapper svg')?.getAttribute('viewBox');
            unmount();
            return viewBox;
        };
        expect(drawing('jsx', 'a.jsx')).toBe('-11.5 -10.23174 23 20.46348');
        expect(drawing('tsx', 'a.tsx')).toBe('0 0 512 512');
        expect(drawing('js', 'tailwind.config.js')).toBe('0 0 54 33');
        expect(drawing('sql', 'a.sql')).toBe('0 0 16 16');
        expect(drawing('', 'a.tsx')).toBe('0 0 512 512');
    });

    // ── Line numbers ──

    it('renders a line-number button per line by default', () => {
        const { container } = render(<CodeBlock>{MULTILINE_CODE}</CodeBlock>);
        const lineNumbers = container.querySelectorAll('.lineNumber');
        expect(lineNumbers).toHaveLength(3);
        expect(Array.from(lineNumbers).map((b) => b.textContent)).toEqual([
            '1',
            '2',
            '3',
        ]);
    });

    it('line-number buttons are aria-hidden, unfocusable, type button', () => {
        const { container } = render(<CodeBlock>{'x'}</CodeBlock>);
        const button = container.querySelector('.lineNumber');
        expect(button).toHaveAttribute('aria-hidden', 'true');
        expect(button).toHaveAttribute('tabindex', '-1');
        expect(button).toHaveAttribute('type', 'button');
        expect(button).toHaveAttribute(
            'aria-label',
            'Add line anchor to the URL',
        );
    });

    it('hideLineNumbers leaves the number buttons out', () => {
        const { container } = render(
            <CodeBlock hideLineNumbers>{MULTILINE_CODE}</CodeBlock>,
        );
        expect(getLines(container)).toHaveLength(3);
        expect(container.querySelectorAll('.lineNumber')).toHaveLength(0);
    });

    // ── Highlighted / added / removed lines ──

    it('marks highlightedLinesNumbers with data-highlighted, "false" on the other lines', () => {
        const { container, rerender } = render(
            <CodeBlock highlightedLinesNumbers={[2]}>{MULTILINE_CODE}</CodeBlock>,
        );
        const lines = getLines(container);
        expect(lines[0]).toHaveAttribute('data-highlighted', 'false');
        expect(lines[1]).toHaveAttribute('data-highlighted', 'true');
        rerender(<CodeBlock>{MULTILINE_CODE}</CodeBlock>);
        expect(getLines(container)[1]).not.toHaveAttribute('data-highlighted');
    });

    it('marks addedLinesNumbers with data-added="true"', () => {
        const { container } = render(
            <CodeBlock addedLinesNumbers={[1, 3]}>{MULTILINE_CODE}</CodeBlock>,
        );
        const lines = getLines(container);
        expect(lines[0]).toHaveAttribute('data-added', 'true');
        expect(lines[1]).toHaveAttribute('data-added', 'false');
        expect(lines[2]).toHaveAttribute('data-added', 'true');
    });

    it('marks removedLinesNumbers with data-removed="true"', () => {
        const { container } = render(
            <CodeBlock removedLinesNumbers={[2]}>{MULTILINE_CODE}</CodeBlock>,
        );
        const lines = getLines(container);
        expect(lines[0]).toHaveAttribute('data-removed', 'false');
        expect(lines[1]).toHaveAttribute('data-removed', 'true');
        expect(lines[2]).toHaveAttribute('data-removed', 'false');
    });

    // ── Referenced lines (per-line anchor id + click-to-link) ──

    it('gives each line a stable "C<hash>-L<n>" anchor id sharing one prefix', () => {
        const { container } = render(<CodeBlock>{MULTILINE_CODE}</CodeBlock>);
        const lines = getLines(container);
        const ids = Array.from(lines).map((l) => l.id);
        ids.forEach((id, idx) => {
            expect(id).toMatch(new RegExp(`^C[0-9a-f]{8}-L${idx + 1}$`));
        });
        const prefixes = ids.map((id) => id.split('-L')[0]);
        expect(new Set(prefixes).size).toBe(1);
    });

    it('builds the id from the filename when there is one, with the hash of production', () => {
        const { container, rerender } = render(<CodeBlock filename="Table.jsx">{'a'}</CodeBlock>);
        // Read on vercel.com/geist/code-block, whose first sample has this filename.
        expect(getLines(container)[0].id).toBe('C00da4a0f-L1');
        rerender(<CodeBlock filename="Table.jsx">{'b'}</CodeBlock>);
        expect(getLines(container)[0].id).toBe('C00da4a0f-L1');
    });

    it('clicking a line number puts it in the address bar and marks only that line of the page', () => {
        const { container } = render(
            <>
                <CodeBlock>{MULTILINE_CODE}</CodeBlock>
                <CodeBlock>{'other'}</CodeBlock>
            </>,
        );
        const pushState = vi.spyOn(window.history, 'pushState');
        const lines = getLines(container);
        const numbers = container.querySelectorAll<HTMLButtonElement>('.lineNumber');

        fireEvent.click(numbers[1]);
        expect(window.location.hash).toBe(`#${lines[1].id}`);
        // Not through location.hash, which would make the page jump to the line.
        expect(pushState).toHaveBeenCalledTimes(1);
        expect(lines[1]).toHaveAttribute('data-active', 'true');

        fireEvent.click(numbers[3]);
        expect(lines[1]).not.toHaveAttribute('data-active');
        expect(lines[3]).toHaveAttribute('data-active', 'true');
        pushState.mockRestore();
    });

    it('opened through a link to a line, scrolls to that line and marks it', () => {
        window.history.replaceState(null, '', '#C00da4a0f-L2');
        const { container } = render(<CodeBlock filename="Table.jsx">{MULTILINE_CODE}</CodeBlock>);
        const lines = getLines(container);
        expect(lines[1]).toHaveAttribute('data-active', 'true');
        expect(lines[0]).not.toHaveAttribute('data-active');
        expect(scrollIntoViewMock.mock.contexts).toEqual([lines[1]]);
        expect(scrollIntoViewMock).toHaveBeenCalledWith({ block: 'center' });
    });

    it('ignores an address that is not a link to a line', () => {
        window.history.replaceState(null, '', '#usage');
        const { container } = render(<CodeBlock>{MULTILINE_CODE}</CodeBlock>);
        expect(container.querySelector('[data-active]')).toBeNull();
        expect(scrollIntoViewMock).not.toHaveBeenCalled();
    });

    // ── Copy button ──

    it('floats the shared CopyButton over the code when there is no header', () => {
        render(<CodeBlock>{'x'}</CodeBlock>);
        const button = getCopy();
        expect(button).toHaveAttribute('data-oxobz-button', '');
        expect(button.className).toContain('floatingCopy');
        expect(button.className).toContain('secondary');
    });

    it('puts a tertiary copy button in the header when filename is set', () => {
        const { container } = render(<CodeBlock filename="app.tsx">{'x'}</CodeBlock>);
        const button = getCopy();
        expect(button.className).toContain('tertiary');
        expect(button.className).not.toContain('floatingCopy');
        expect(container.querySelector('.header')).toContainElement(button);
    });

    it('copyButtonPlacement="overlay" floats it below the header instead', () => {
        const { container } = render(
            <CodeBlock copyButtonPlacement="overlay" filename="app.tsx">{'x'}</CodeBlock>,
        );
        const button = getCopy();
        expect(button.className).toContain('floatingCopy floatingBesideHeader');
        expect(button.className).toContain('tertiary');
        expect(container.querySelector('.header')).not.toContainElement(button);
        expect(container.querySelector('.header')?.className).toContain('headerBesideCopy');
    });

    it('clicking copy writes the code to the clipboard', async () => {
        render(<CodeBlock filename="a.ts">{MULTILINE_CODE}</CodeBlock>);
        // async act flushes the clipboard promise so the copied-state update
        // does not fire outside act()
        await act(async () => {
            fireEvent.click(getCopy());
        });
        expect(writeTextMock).toHaveBeenCalledTimes(1);
        expect(writeTextMock).toHaveBeenCalledWith(MULTILINE_CODE);
    });

    it('copies the raw children string including trailing newline', async () => {
        render(<CodeBlock>{'line1\nline2\n'}</CodeBlock>);
        await act(async () => {
            fireEvent.click(getCopy());
        });
        expect(writeTextMock).toHaveBeenCalledWith('line1\nline2\n');
    });

    it('announces the copy to screen readers', async () => {
        render(<CodeBlock>{'x'}</CodeBlock>);
        await act(async () => {
            fireEvent.click(getCopy());
        });
        expect(screen.getByRole('status')).toHaveTextContent('Copied!');
    });

    it('copies textToCopy when given, and calls trackCopy after the click', async () => {
        const trackCopy = vi.fn();
        render(<CodeBlock textToCopy="other" trackCopy={trackCopy}>{'x'}</CodeBlock>);
        await act(async () => {
            fireEvent.click(getCopy());
        });
        expect(writeTextMock).toHaveBeenCalledWith('other');
        expect(trackCopy).toHaveBeenCalledTimes(1);
    });

    // ── Switcher (object API: switcher={{ options, value, onChange }}) ──

    it('renders switcher with the selected option label visible', () => {
        const { container } = render(
            <CodeBlock
                filename="index.js"
                switcher={{
                    options: SWITCHER_OPTIONS,
                    value: 'js',
                    onChange: () => { },
                }}
            >
                {'x'}
            </CodeBlock>,
        );
        const visible = container.querySelector('.visible');
        expect(visible).toHaveAttribute('aria-hidden', 'true');
        expect(visible?.textContent).toContain('JavaScript');
        const select = screen.getByRole('combobox');
        expect(select).toHaveValue('js');
        expect(screen.getAllByRole('option')).toHaveLength(2);
    });

    it('shows the first option when the value is not one of them', () => {
        const { container } = render(
            <CodeBlock
                filename="index.go"
                switcher={{ ariaLabel: 'Language', options: SWITCHER_OPTIONS, value: 'go', onChange: () => { } }}
            >
                {'x'}
            </CodeBlock>,
        );
        expect(container.querySelector('.visible')?.textContent).toBe('JavaScript');
        expect(screen.getByRole('combobox', { name: 'Language' })).toBeInTheDocument();
    });

    it('calls switcher.onChange with the picked option value', () => {
        const onChange = vi.fn();
        render(
            <CodeBlock
                filename="index.js"
                switcher={{ options: SWITCHER_OPTIONS, value: 'js', onChange }}
            >
                {'x'}
            </CodeBlock>,
        );
        fireEvent.change(screen.getByRole('combobox'), {
            target: { value: 'ts' },
        });
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledWith('ts');
    });

    it('does not render switcher when the switcher prop is absent', () => {
        render(<CodeBlock filename="index.js">{'x'}</CodeBlock>);
        expect(screen.queryByRole('combobox')).toBeNull();
    });

    it('does not render switcher without filename (switcher lives in the header)', () => {
        render(
            <CodeBlock
                switcher={{
                    options: SWITCHER_OPTIONS,
                    value: 'js',
                    onChange: () => { },
                }}
            >
                {'x'}
            </CodeBlock>,
        );
        expect(screen.queryByRole('combobox')).toBeNull();
    });

    // ── Tabs (object API: tabs={{ options, value, onChange }}) ──

    it('renders the tabs in a row above the header', () => {
        const { container } = render(
            <CodeBlock
                filename="index.js"
                tabs={{ ariaLabel: 'Language', options: SWITCHER_OPTIONS, value: 'js', onChange: () => { } }}
            >
                {'x'}
            </CodeBlock>,
        );
        const list = screen.getByRole('tablist', { name: 'Language' });
        expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
            'JavaScript',
            'TypeScript',
        ]);
        expect(getRoot(container)?.firstElementChild).toContainElement(list);
        expect(container.querySelector('.header')).not.toContainElement(list);
        expect(container.querySelector('.header')).toContainElement(getCopy());
    });

    it('without a filename the copy button sits beside the tabs', () => {
        const { container } = render(
            <CodeBlock tabs={{ options: SWITCHER_OPTIONS, value: 'js', onChange: () => { } }}>{'x'}</CodeBlock>,
        );
        const row = container.querySelector('.tabsRow');
        expect(row?.className).toContain('tabsRowEdge');
        expect(row).toContainElement(screen.getByRole('tablist'));
        expect(row).toContainElement(getCopy());
        expect(container.querySelector('.header')).toBeNull();
        expect(getContent(container)?.className).toBe('content contentBottom');
    });

    it('shows more options than maxItems as a select in the header', () => {
        const tabs = { options: SWITCHER_OPTIONS, value: 'js', onChange: () => { } };
        const { container } = render(<CodeBlock maxItems={1} tabs={tabs}>{'x'}</CodeBlock>);
        expect(screen.queryByRole('tablist')).toBeNull();
        expect(container.querySelector('.header')).toContainElement(screen.getByRole('combobox'));
        expect(container.querySelector('.actions')?.className).toContain('actionsEnd');
    });

    it('marks the active tab with aria-selected="true"', () => {
        render(
            <CodeBlock
                filename="index.js"
                tabs={{ options: SWITCHER_OPTIONS, value: 'ts', onChange: () => { } }}
            >
                {'x'}
            </CodeBlock>,
        );
        const [js, ts] = screen.getAllByRole('tab');
        expect(js).toHaveAttribute('aria-selected', 'false');
        expect(ts).toHaveAttribute('aria-selected', 'true');
    });

    it('calls tabs.onChange with the clicked tab value', () => {
        const onChange = vi.fn();
        render(
            <CodeBlock
                filename="index.js"
                tabs={{ options: SWITCHER_OPTIONS, value: 'js', onChange }}
            >
                {'x'}
            </CodeBlock>,
        );
        fireEvent.click(screen.getByRole('tab', { name: 'TypeScript' }));
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledWith('ts');
    });

    it('shows the tabs and the switcher when both are given', () => {
        const config = { options: SWITCHER_OPTIONS, value: 'js', onChange: () => { } };
        render(<CodeBlock filename="index.js" switcher={config} tabs={config}>{'x'}</CodeBlock>);
        expect(screen.getByRole('tablist')).toBeInTheDocument();
        expect(screen.getByRole('combobox')).toBeInTheDocument();
    });

    // ── v0 ──

    it('v0="ask" links to v0 with the whole code, encoded', () => {
        const { container } = render(<CodeBlock v0="ask">{'a && b # c'}</CodeBlock>);
        const link = screen.getByRole('link', { name: 'Ask v0' });
        const url = new URL(link.getAttribute('href') ?? '');
        expect(url.origin).toBe('https://v0.app');
        expect(url.searchParams.get('q')).toContain('explain what the code does: a && b # c');
        expect(link).toHaveAttribute('target', '_blank');
        expect(getContent(container)?.className).not.toContain('contentBottom');
    });

    it('v0="build" links to a minimal example, and to the full one from the menu', () => {
        render(<CodeBlock v0="build">{'a && b'}</CodeBlock>);
        const link = screen.getByRole('link', { name: 'Open in v0' });
        expect(link.getAttribute('href')).toContain(encodeURIComponent('this code: a && b'));
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'noopener noreferrer');
        fireEvent.click(screen.getByRole('button', { name: 'open in v0' }));
        expect(screen.getByRole('menuitem', { name: /MVP Example/ })).toHaveAttribute('target', '_blank');
        expect(screen.getByRole('menuitem', { name: /Full Example/ }).getAttribute('href')).toContain('Next.js');
    });

    // ── Frame ──

    it('headerActions opens a header of its own, in front of the copy button', () => {
        const { container } = render(
            <CodeBlock headerActions={<button type="button">Run</button>}>{'x'}</CodeBlock>,
        );
        const header = container.querySelector('.header');
        expect(header?.className).toBe('header');
        expect(header).toContainElement(screen.getByRole('button', { name: 'Run' }));
        expect(header).toContainElement(getCopy());
        expect(container.querySelector('.actions')?.className).toBe('actions actionsWide');
    });

    it('pure renders the <pre> alone', () => {
        const { container } = render(<CodeBlock filename="a.ts" pure>{'x'}</CodeBlock>);
        expect(container.children).toHaveLength(1);
        expect(container.firstElementChild?.tagName).toBe('PRE');
    });

    it('as, custom, fill and maxHeight reach their elements', () => {
        const { container } = render(
            <CodeBlock as="section" custom fill maxHeight={120}>{'x'}</CodeBlock>,
        );
        const root = container.querySelector('section');
        expect(root?.className).toContain('custom');
        expect(getContent(container)?.className).toContain('fill');
        expect(container.querySelector('pre')).toHaveStyle({ maxHeight: '120px' });
    });

    // ── className / prop forwarding / ref ──

    it('merges custom className onto the root wrapper', () => {
        const { container } = render(
            <CodeBlock className="my-custom-class">{'x'}</CodeBlock>,
        );
        const root = getRoot(container);
        expect(root?.className).toContain('my-custom-class');
        expect(root?.className).toContain('wrapper');
    });

    it('forwards extra HTML attributes to the root wrapper', () => {
        render(
            <CodeBlock aria-label="Example code" data-testid="code-block">
                {'x'}
            </CodeBlock>,
        );
        const root = screen.getByTestId('code-block');
        expect(root).toHaveAttribute('aria-label', 'Example code');
        expect(root).toHaveAttribute('data-oxobz-code-block', '');
    });

    it('forwards ref to the root wrapper div', () => {
        const ref = createRef<HTMLDivElement>();
        render(<CodeBlock ref={ref}>{'x'}</CodeBlock>);
        expect(ref.current).toBeInstanceOf(HTMLDivElement);
        expect(ref.current).toHaveAttribute('data-oxobz-code-block', '');
    });

    it('has displayName "CodeBlock"', () => {
        expect(CodeBlock.displayName).toBe('CodeBlock');
    });
});
