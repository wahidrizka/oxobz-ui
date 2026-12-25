import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import dts from 'vite-plugin-dts';
import { resolve } from 'path';
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'fs';

// Rollup strips module-level "use client" directives when bundling (and warns).
// This plugin records which source modules declared the directive (stripping it
// pre-transform so Rollup/esbuild don't choke), then re-prepends it to the
// matching output chunk so RSC consumers (Next.js App Router) treat our
// interactive components as Client Components. Same job as
// rollup-preserve-directives, inlined to avoid a new dependency.
function preserveUseClient(): Plugin {
    const DIRECTIVE = /^\s*(['"])use client\1\s*;?/;
    const clientModules = new Set<string>();
    return {
        name: 'oxobz:preserve-use-client',
        enforce: 'pre',
        apply: 'build',
        transform(code, id) {
            if (!/\.tsx?$/.test(id)) return null;
            const match = code.match(DIRECTIVE);
            if (!match) return null;
            clientModules.add(id);
            return { code: code.slice(match[0].length), map: null };
        },
        renderChunk(code, chunk) {
            if (!chunk.moduleIds.some((mid) => clientModules.has(mid))) return null;
            return { code: `'use client';\n${code}`, map: null };
        },
    };
}

// package.json says that only CSS has side effects, which is right for whoever
// installs the package. In our own build it made Rollup list a component's
// stylesheet before the components it uses, so that theirs came later and won: a
// Banner showed its phone pill on wide screens. This keeps the import order, the
// one the docs site renders with.
function keepStyleOrder(): Plugin {
    return {
        name: 'oxobz:keep-style-order',
        apply: 'build',
        transform: (code, id) =>
            /\.tsx?$/.test(id) ? { code, map: null, moduleSideEffects: true } : null,
    };
}

// The package ships CSS separately from JS ("files": ["dist"]), so tokens +
// fonts must be copied into dist and stitched together with the extracted
// component CSS — otherwise the "./styles" export breaks after publish.
function copyStyles(): Plugin {
    return {
        name: 'oxobz:copy-styles',
        apply: 'build',
        closeBundle() {
            const tokens = resolve(__dirname, 'dist/tokens');
            cpSync(resolve(__dirname, 'src/tokens'), tokens, { recursive: true });
            for (const name of readdirSync(tokens).filter((file) => file.endsWith('.css'))) {
                const css = readFileSync(resolve(tokens, name), 'utf8');
                writeFileSync(resolve(tokens, name), css.replace(/\/\*[\s\S]*?\*\/\s*/g, ' '));
            }
            writeFileSync(
                resolve(__dirname, 'dist/styles.css'),
                "@import './tokens/index.css';\n@import './index.css';\n",
            );
            // TypeScript 6 and up wants a type file behind `import '@oxobz/ui/styles'` too.
            writeFileSync(resolve(__dirname, 'dist/styles.d.ts'), 'export {};\n');
            cpSync(resolve(__dirname, 'node_modules/prismjs/LICENSE'), resolve(__dirname, 'dist/vendor/prismjs/LICENSE'));
        },
    };
}

// Notes to ourselves about where and when something was read off Geist. They stay in
// the source: the paragraphs of a doc comment that hold one do not go into the type
// files, where they would turn up in other people's editors.
const OWN_NOTES =
    /bundle|turbopack|modules? \d|\bported?\b|\bread \d|re(built|-confirmed)|_nextstatic|chunk|snapshot|geistcn|vercel\.com\/geist|(?<!aria-)\blive\b|measured (live|off|\d)|captur|\.html\b|(prior|earlier|older?|previous) (build|revision)/i;
// (json-view.html, "Default"): which of our saved pages shows it.
const SAVED_PAGE = /\s*\([^()]*\.html[^()]*\)/g;

const withoutOwnNotes = (types: string) =>
    types.replace(/\/\*\*([\s\S]*?)\*\/\n?/g, (doc, written: string) => {
        const text = written.replace(SAVED_PAGE, '');
        if (text === written && !OWN_NOTES.test(text)) return doc;
        const kept = text.split(/\n\s*\*\s*(?=\n)/).filter((part) => !OWN_NOTES.test(part));
        return kept.join('').replace(/[\s*]/g, '') ? `/**${kept.join('\n *').trimEnd()}\n */\n` : '';
    });

// TypeScript's node16 and nodenext modes want whole file names between type files. Without
// them every type of the package quietly becomes `any` there.
const withFileNames = (path: string, types: string) => {
    const folder = resolve(path, '..').replace(resolve(__dirname, 'dist'), () => resolve(__dirname, 'src'));
    return types.replace(/(\bfrom |\bimport\()(['"])(\.{1,2}\/[^'"]*)\2/g, (_all, before, quote, to) => {
        const isFolder = existsSync(resolve(folder, to, 'index.ts'));
        return `${before}${quote}${to}${isFolder ? '/index' : ''}.js${quote}`;
    });
};

export default defineConfig({
    plugins: [
        preserveUseClient(),
        keepStyleOrder(),
        react(),
        dts({
            insertTypesEntry: true,
            include: ['src'],
            exclude: ['src/**/*.test.tsx', 'src/**/*.test.ts', 'src/test-setup.ts'],
            beforeWriteFile: (path, content) => ({ content: withFileNames(path, withoutOwnNotes(content)) }),
        }),
        copyStyles(),
    ],
    build: {
        lib: {
            entry: resolve(__dirname, 'src/index.ts'),
            formats: ['es', 'cjs'],
            // npm leaves folders called node_modules out of a package.
            fileName: (format, entryName) =>
                `${entryName.replace('node_modules/', 'vendor/')}.${format === 'es' ? 'js' : 'cjs'}`,
            cssFileName: 'index',
        },
        rollupOptions: {
            external: [
                'react',
                'react-dom',
                'react/jsx-runtime',
                '@oxobz/icons',
                // The language files of prismjs are part of the package: they need the Prism of
                // prism-setup.ts, and an app that puts every npm package into a file of its own
                // would run them before it.
                /^prism-react-renderer/,
                // Primitive libraries mirroring Geist production (approved 19 Jul 2026)
                /^react-aria/,
                /^@react-aria\//,
                /^@radix-ui\//,
                /^@base-ui\//,
                'cmdk',
                // Calendar reads typed periods with chrono-node and does its
                // date maths with Luxon, like the Geist bundle.
                'chrono-node',
                'luxon',
                'match-sorter',
                '@popperjs/core',
                'focus-trap',
                'tabbable',
            ],
            output: {
                preserveModules: true,
                preserveModulesRoot: 'src',
            },
        },
        cssCodeSplit: false,
    },
});
