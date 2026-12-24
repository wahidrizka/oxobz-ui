// @vitest-environment node
import { renderToString } from 'react-dom/server';
import { expect, it } from 'vitest';
import { ThemeProvider, useTheme } from './ThemeProvider';

function Shown() {
    return <p>{String(useTheme().theme)}</p>;
}

it('does not know the theme on the server, and gives its script the nonce', () => {
    const html = renderToString(
        <ThemeProvider nonce="abc">
            <Shown />
        </ThemeProvider>,
    );
    expect(html).toContain('<p>undefined</p>');
    expect(html).toMatch(/^<script id="theme-script" nonce="abc">/);
});
