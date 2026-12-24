# Changelog

Before 1.0 a minor version can break code that worked with the one before.

## 0.8.0

Thirty components follow today's Geist again, in their looks, their behaviour
and the names of their props. The others follow later. Needs `@oxobz/icons` 2.1,
which is installed along.

### What to change in your code

With Tailwind CSS v4, import the stylesheet from your CSS, after Tailwind.
Classes on `Text` and `Stack` have no effect otherwise:

```css
@import 'tailwindcss';
@import '@oxobz/ui/styles' layer(base);
```

| Component | 0.7.1 | 0.8.0 |
|---|---|---|
| `Avatar` | `name`, `alt` | `title`. A letter avatar takes `aria-label` |
| | `squared`, `resolved` | `mask={false}`, `placeholder`. `imgProps` is gone |
| | `<Avatar letter="AB">`, 32px wide | `<Avatar placeholder letter="AB" size={32}>`. Without `placeholder` it loads a picture from vercel.com, and it is 80px wide by default |
| `AvatarGroup` | `<Avatar>`s as children, a member's `src` | `members={[{ url }]}`. It shows three, `limit={0}` shows all of them |
| `Badge` | a `<span>` | a `<div>`. In a paragraph: `<Badge asChild><span>…</span></Badge>` |
| | `href` | `<Badge asChild><a href="…">…</a></Badge>` |
| `Banner` | works without `button` | `button` is required |
| `Breadcrumb` | `<BreadcrumbItem href>`, `Breadcrumb.Item` | a link inside a `<BreadcrumbItem>`. With `type="menu"`: `<BreadcrumbItem as="a" href="…">` |
| `Calendar` | shows a picked range by itself | shows the `value` it is given: keep it in a state |
| | `onChange(range)`, `end` at the start of its day | `onChange(range, presetKey)`, `end` at the end of its day. The range is `undefined` once it is cleared |
| | `weekStartsOn`, `isDateUnavailable` | gone. The week starts where it does in the visitor's region |
| `Checkbox` | `style` on the `<input>` | on the `<label>` |
| `ChoiceboxGroup` | `direction` | gone. `listClassName` reaches the list |
| | an item's `style`, `ref` and `id` on the card | on the `<input>` |
| `CodeBlock` | Java, PHP, Ruby, SCSS and diffs in color | plain text, as on Geist |
| `CommandMenu` | `groups`, `placeholder`, `emptyMessage` | `CommandMenu.Input`, `.List`, `.Group`, `.Item` and `.Divider` as children |
| | `onOpenChange`, `title` | `setOpen`, `description` |
| `CopyButton` | `onCopy(text)` | `onCopySuccess()` and `onCopyError(error)` |
| `DisabledWall` | always blocks the box it is put in | only inside something disabled, such as `<Fieldset disabled>` |
| `Error` | `<Error.Action>` | `error={{ message, action, link }}` |
| `ErrorCard` | `message` is there for screen readers | it is nowhere in the page |
| `Feedback` | `prompt` | `copy` |
| `FileTree` | `<FileTree>`, a folder's `onOpenChange` | `<Tree>` with `<Folder>` and `<File>`, `onToggle` |
| `Input`, `ClearableInput` | `className` on the `<input>` | on the box around it |
| `Label` | `className` on the `<label>` | on the text in it. `wrapperClassName` is for the `<label>` |
| | the text as children | `value`. Children are the field |
| | `id` is its own | `id` is that of the field, like `htmlFor` |
| `SearchInput` | `cmdk` moves the focus there on ⌘K | it only shows the hint |
| `Select` | the value of the placeholder is its text | it is empty, so `required` and a state that starts with `''` work. Leave `placeholder` out when an option of your own has `value=""` |
| `Separator` | `decorative` | gone. It is always announced as a separator |
| `Snippet` | `onCopy(text)` | `onCopy()` |
| `Spinner` | `color`, a number as `size` | a `color` in CSS, one of the named sizes |
| `TextWithCopyButton` | `copied`, `onCopy` | gone |
| `Toast` | `<ToastArea><App /></ToastArea>` | `<App /><Toasts />` |
| | `toasts.success(<b>Saved</b>)`, `duration` | `toasts.success({ text: <b>Saved</b> })`, `timeout` |
| | returns `id` and `dismiss` | returns nothing. Give it a `key`, and `toasts.removeToastByKey()` takes it away |
| `Tooltip` | opens on keyboard focus | only with `sticky` |
| | `type="default"` | leave `type` out |

### New

- `Drawer`, `badgeVariants()`, `Banner` with a short form for phones, `Tooltip`
  that finds its own side, `Calendar` for a single day, typed periods in the
  Calendar's preset box.
- Forced colors (high contrast), and the P3 range of colors on displays that can
  show it.
- `import '@oxobz/ui/styles'` has a type file, as TypeScript 6 and up wants.

### Fixed

- The reset of the stylesheet sits in a cascade layer. In 0.7.1 it took every
  margin and padding away from a page that uses Tailwind CSS v4.
- The styles of the package come in the right order. In 0.7.1 a `Banner` showed
  its phone version on wide screens, for example.
- Enter and Space press a `Button` that has a `typeName`.
- An open `Menu` takes the focus, so the arrow keys work after a click.
- A click in a menu that belongs to a `Modal` leaves the `Modal` open.
- Two `Modal`s that open one after the other or close together leave a page that
  scrolls, and the focus where the visitor is. Tab reaches everything in a dialog
  on top of another.
- The arrow keys reach a `MenuLink` and what comes after it, and Enter follows it.
- `Combobox` finds an option by its text when JSX made several pieces of it
  (`{name} ({code})`), and stays closed after a pick inside a `<label>`.
- `MenuButton`, `SplitButton` and the buttons of a `Scroller` no longer send the
  form around them.
- A `Collapse` grows with what is in it.
- After a form is reset, as React 19 does after every action, `Checkbox`, `Radio`,
  `Switch` and `Toggle` send what they show.
- Screen readers hear the error of a `Textarea`, the name of a `Slider` and what is
  wrong in the fields of a `Calendar`.
- `CodeBlock` runs in an app that puts every npm package into a file of its own.
- A closed `Collapse` keeps the Tab key out in React 18 as well.
- A ref function that returns a cleanup (React 19) works.

### Good to know

- In a page that comes from a server, a `Calendar` writes its range once the page
  runs. The server knows neither the time zone nor the language of the visitor.
- `Calendar`, `CodeBlock` and `CommandMenu` weigh more than before: about 113, 68
  and 43 kB with everything they use, gzipped. To load one of them later, put it
  into a file of your own and load that file with `lazy()`, or with `dynamic()`
  and `ssr: false`. `import('@oxobz/ui')` itself brings the whole package.
- A `Modal` lies at `z-index` 300 (`--ds-z-modal`), no longer at 1000.
- On phones a `CommandMenu` waits for a tap before it shows the keyboard.
  `<CommandMenu.Input autoFocus />` does not wait. Its items are made anew when the
  search is cleared, so keep their state outside the list.
- `Badge` and `Spinner` are `<div>`s, and so is the label of `LoadingDots`: not for the
  inside of a `<p>`.
- Source maps are no longer part of the package.
