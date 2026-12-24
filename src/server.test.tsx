// @vitest-environment node
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Calendar } from './components/Calendar';

afterEach(() => vi.unstubAllGlobals());

describe('a server component that imports the package', () => {
    it("meets no hook and no context outside a 'use client' file", () => {
        const seen = new Set<string>();
        const calls: string[] = [];
        const walk = (file: string) => {
            if (seen.has(file)) return;
            seen.add(file);
            const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
            if (/^\s*'use client'/.test(code)) return;
            for (const [, call] of code.matchAll(/\b(createContext|use[A-Z]\w*)(?:<[^()]*>)?\(/g)) {
                calls.push(`${file}: ${call}`);
            }
            for (const [, path] of code.matchAll(/from '(\.[^']+)'/g)) {
                const next = ['', '.ts', '.tsx', '/index.ts']
                    .map((ending) => join(dirname(file), path) + ending)
                    .find((name) => existsSync(name) && statSync(name).isFile());
                if (next && !next.endsWith('.css')) walk(next);
            }
        };
        walk(join('src', 'index.ts'));
        expect(seen.size).toBeGreaterThan(100);
        expect(calls).toEqual([]);
    }, 20_000);
});

/** Next.js stops the build of a page that looks at the time, and a page built ahead gets old. */
class StoppedDate extends Date {
    constructor(...args: [(number | string)?]) {
        if (args[0] === undefined) throw new Error('looked at the clock');
        super(args[0]);
    }

    static now(): number {
        throw new Error('looked at the clock');
    }
}

describe('Calendar on the server', () => {
    const start = new Date(2026, 7, 3, 20);
    const end = new Date(2026, 7, 5, 20);

    it.each([
        ['no value', {}],
        ['a range', { value: { start, end } }],
        ['a preset that runs until today', { presets: { week: { text: 'Week', start } }, presetKey: 'week' }],
    ])('does not look at the clock with %s', (_, props) => {
        vi.stubGlobal('Date', StoppedDate);
        expect(renderToString(<Calendar {...props} />)).toContain('Select Date Range');
    });
});
