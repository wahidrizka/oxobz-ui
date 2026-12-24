import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sheets = (readdirSync('src', { recursive: true }) as string[])
    .filter((file) => file.endsWith('.css'))
    .map((file) => ({ file, css: readFileSync(`src/${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '') }));

/** Every rule outside a cascade layer, as its selectors. */
function selectorsWithoutLayer(css: string): string[] {
    const found: string[] = [];
    const open: string[] = [];
    let text = '';
    for (const char of css) {
        if (char === '{') {
            const prelude = text.trim();
            if (!prelude.startsWith('@') && !open.some((outer) => /^@(layer|keyframes)/.test(outer))) {
                const list = prelude.replace(/\((?:[^()]|\([^()]*\))*\)/g, (inner) => inner.replaceAll(',', ' '));
                found.push(...list.split(',').map((selector) => selector.trim()));
            }
            open.push(prelude);
        } else if (char === '}') open.pop();
        text = /[{};]/.test(char) ? '' : text + char;
    }
    return found;
}

const layerNames = (css: string) => [...css.matchAll(/@layer\s+([^{;]+)/g)].map(([, name]) => name.trim());

describe('the stylesheet, seen from the page that imports it', () => {
    it('finds the stylesheets', () => {
        expect(sheets.length).toBeGreaterThan(70);
        expect(selectorsWithoutLayer('a, .b:is(c, :has(d)) e { } @layer x { i {} } @media y { u { } }')).toEqual(['a', '.b:is(c  :has(d)) e', 'u']);
    });

    // A plain `strong` rule once made bold text on dark buttons invisible.
    it('styles plain elements only inside a layer, where any CSS of the page wins', () => {
        const plain = sheets.flatMap(({ file, css }) =>
            selectorsWithoutLayer(css)
                .filter((selector) => !/[.[#]|^:(root|host)/.test(selector))
                .map((selector) => `${file}: ${selector}`),
        );
        expect(plain).toEqual([]);
    });

    // Tailwind v3 refuses a file with one of them, and in v4 they change the order of its own layers.
    it("does not use the names of Tailwind's layers on their own", () => {
        const names = sheets.flatMap(({ css }) => layerNames(css));
        expect(names).toContain('base.oxobz');
        expect(names.filter((name) => /^(theme|base|components|utilities)$/.test(name))).toEqual([]);
    });

    // Whoever builds an app with the package drops a file that nobody takes anything from.
    it('says which files do their work by being imported', () => {
        const { sideEffects } = JSON.parse(readFileSync('package.json', 'utf8'));
        expect(sideEffects).toEqual(['**/*.css', '**/prism-setup.*', '**/vendor/prismjs/**']);
    });

    // A page may load this sheet ahead of Tailwind v4: whoever names `base` first says where it stands.
    it("states Tailwind's order before it adds to `base`", () => {
        const tokens = sheets.find(({ file }) => /^tokens.index\.css$/.test(file));
        expect(layerNames(tokens?.css ?? '')).toEqual(['properties, theme, base, components, utilities', 'base.oxobz']);
    });
});
