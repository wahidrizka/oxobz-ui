# @oxobz/ui

React design system components, styled after [Geist](https://vercel.com/geist).
80 components, CSS Modules, no runtime CSS-in-JS.

> **Pre-1.0.** The public API still changes between minor versions while
> components are verified against the Geist reference. Pin an exact version if
> that matters to you, and see [CHANGELOG.md](./CHANGELOG.md) before you move up.

## Install

```bash
npm install @oxobz/ui
```

`react` and `react-dom` (>= 18) are peer dependencies — the rest, including
[`@oxobz/icons`](https://www.npmjs.com/package/@oxobz/icons), installs
automatically.

## Usage

Import the stylesheet **once**, at the root of your app. Without it the
components render unstyled — all values live in CSS custom properties.

```tsx
import '@oxobz/ui/styles';
import { Button, Badge, Note, NoteContent } from '@oxobz/ui';

function App() {
  return (
    <>
      <Button variant="secondary">Deploy</Button>
      <Badge variant="green">Ready</Badge>
      <Note variant="warning">
        <NoteContent>Double-check the region.</NoteContent>
      </Note>
    </>
  );
}
```

### With Tailwind CSS v4

Import it from your CSS instead, in Tailwind's base layer. Utilities in a
`className` then win over the styles of the components, too:

```css
@import 'tailwindcss';
@import '@oxobz/ui/styles' layer(base);
```

### What it changes in your page

- Every element: `box-sizing: border-box`, no margin and no padding.
- `<body>`: Geist Sans with its font features, a line height of 1.5, and the
  text and background color of the theme.
- Buttons and form fields: the font around them, and a hand over buttons.
- `--font-sans` and `--font-mono`, two names that Tailwind uses as well, stand
  for the Geist fonts.

Rules of your own win over the first three, and so do Tailwind's utilities. If
your CSS puts cascade layers in an order itself, name `base` among the first
(`@layer reset, base, components;`) and import this stylesheet after that line:
its reset is in that layer.

A new Vite project has styles in `src/index.css` that stretch and enlarge the
components. Empty that file.

## Theming

Light is what the stylesheet starts with; dark is the class `dark-theme` on
`<html>`. `ThemeProvider` sets it after the visitor's system, and remembers what
the visitor chooses:

```tsx
import { ThemeProvider } from '@oxobz/ui';

<ThemeProvider>{children}</ThemeProvider>;
```

A server does not know the theme, so write text that depends on `useTheme()`
after mounting. Give the `<html>` of a page from a server, as in Next.js, a
`suppressHydrationWarning`: a script puts the class on it before React starts,
and React reports that otherwise.

The class also works on a part of the page. Give that part its colors as well,
`background: var(--ds-background-100); color: var(--ds-gray-1000)`. Menus and
dialogs that open from it stay light, because they are drawn at the end of
`<body>`.

## Toasts, cards and links

`toasts.success()` and the others show nothing without a `<Toasts />` in the page,
and a `ContextCardTrigger` or a `RelativeTimeCard` opens no card without a
`ContextCardProvider` around it. Put both at the root of the app:

```tsx
<ContextCardProvider>
  {children}
  <Toasts />
</ContextCardProvider>
```

`as` of a `Link` and `LinkComponent` of a `MenuItem` take the link of a router
that wants an `href`, such as `next/link`. The one of React Router wants `to`:

```tsx
import { forwardRef } from 'react';
import { Link as RouterLink } from 'react-router';

const AppLink = forwardRef<HTMLAnchorElement, { href: string }>(({ href, ...props }, ref) => (
  <RouterLink ref={ref} to={href} {...props} />
));

<Link as={AppLink} href="/settings">Settings</Link>;
```

## Fonts

The stylesheet self-hosts **Geist Sans** and **Geist Mono** as `woff2` and
declares them via `@font-face` — no network request to a font CDN, nothing to
configure. Both are licensed under the SIL Open Font License; the full text
ships in `dist/tokens/fonts/GEIST-FONT-LICENSE.txt`.

## Server Components

Interactive components carry the `"use client"` directive, so they work in the
Next.js App Router without `transpilePackages`. Purely presentational ones stay
server-renderable.

Next.js with webpack (the default up to version 15) sends the whole package along
with one component, unless you list it. Turbopack needs nothing:

```ts
// next.config.ts
experimental: { optimizePackageImports: ['@oxobz/ui'] }
```

## License

MIT — see [LICENSE](./LICENSE). The bundled fonts are OFL, as noted above. The address
formats in `AddressInput` are data of Google's
[libaddressinput](https://github.com/google/libaddressinput), shortened, under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
