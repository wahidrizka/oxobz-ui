# Changelog

Before 1.0 a minor version can break code that worked with the one before.

## 0.9.0

The other components follow today's Geist as well, and thirteen are new: every
component in Geist's menu is here now.

### What to change in your code

`Note`, `Slider` and `Table` have `data-slot` attributes in the place of
`data-oxobz-…`, such as `[data-slot="note"]`. `Combobox`, `EmptyState`, `Entity`,
`JsonView`, `MiddleTruncate`, `Progress`, `ProjectBanner`, `SplitButton`, `Switch`
and `Toggle` have neither now: select them by a `className` of your own. Most of
the others keep theirs.

| Component | 0.8.0 | 0.9.0 |
|---|---|---|
| `CodeBlock` | `tabs.onChange` on click | as soon as a language tab gets the focus |
| | the main button of `v0="build"` is a `<button>` | it is an `<a>` |
| `Collapse` | `onToggle` is the browser's event | `onToggle(wasOpen)` |
| | in a group without `multiple`, a click closes a panel with `defaultExpanded` | it stays open until another one opens, and comes back when that one closes |
| `Combobox` | as wide as its content | as wide as what it is in. Give it a `width` or a class |
| | a list below the field on every screen | up to 600px wide a button that opens a drawer. `disableMobileDrawer` keeps the list |
| | the list is inside it | in `<body>`. CSS of your own reaches it through `ComboboxList`: `className` is for the panel, `style` and `ref` for the `<ul>` |
| | nothing to empty it with | a cross. `clearable={false}` takes it away |
| | `ref` is an `HTMLDivElement` | a `ComboboxHandle`: that element with `setValue()`, `clear()`, `close()` and more. Its `focus()` goes to the field |
| | picks on `click` | when the mouse button comes up, and writes the name into the field 150 ms later. A test needs `mouseUp` and a wait |
| | says "No results found." | says "No results". `emptyMessage` on the `ComboboxList` changes it |
| | `required` on the `ComboboxInput` holds the form on every screen | not on a phone, where the field is in a drawer. Give it an `onInvalid`, or check the value yourself |
| `Entity` | `<Entity onClick>` is an `<li>` | it is a `<button>`. `as="li"` keeps the list item |
| | a `title` or `description` that is not a string gets a `<p>` with its look | it goes in as it is |
| `FieldsetFooterAction` | `<FieldsetFooterAction><Button>Save</Button></FieldsetFooterAction>` | `<FieldsetFooterAction>Save</FieldsetFooterAction>`: it is the button |
| `Gauge` | `value` is cut off at 0 and 100 | it is said as given |
| | below the lowest threshold of `colors`: the color of that threshold | the color of text |
| `Grid` | `crosses={[{ row: 1, column: 1 }]}`, with `GridCross` as its type | a `<GridCross row={1} column={1} />` among the cells, with `GridCrossProps` |
| | `hideGuides="both"` | `hideGuides` |
| `JsonView` | opens one level | opens three. `defaultExpandDepth={1}` for one |
| | new `data` closes what is open | it stays open. Another `key` starts over |
| | a block with a `className` for its width | inline. Put the width on an element around it |
| | `makeJsonViewHighlightPattern()` always returns a `RegExp` | `null` when no term is longer than one letter |
| `Menu` | as wide as its longest item | 150px wide. `width` changes it, except on phones, where the menu is a drawer |
| | `className`, `style` and `ref` on `MenuContainer` | gone: it has no element of its own |
| | the arrow keys go round | they stop at the ends. `<MenuContainer rotate>` goes round |
| | `[data-highlighted]`, and `data-state` on the menu | `[data-selected]`, and no `data-state` |
| | opens on click | opens when the mouse button goes down |
| | a `MenuLink` to another site opens in the same tab | in a new one, like a `MenuItem`. `target="_self"` keeps the tab |
| `Modal` | a dialog on every screen | up to 600px wide a sheet from the bottom. `drawer={false}` keeps the dialog |
| | a click beside it closes it when the button comes up | when it goes down. `onClickOutside(event)` |
| | `ModalAction` is a medium `Button` | it is small |
| | the first button gets the focus, so that Enter presses it | a `ModalAction` does not get it by itself. `initialFocusRef` gives it to one |
| `Progress` | about 160px wide without `width` | as wide as what it is in |
| | the `value` of a stop counts against `max` | it is a percentage of the bar |
| | `colors` compares percentages | it compares `value` itself |
| `ProjectBanner` | a `callToAction` with only a `label` is a button that does nothing | it is left out. Give it an `href` or an `onClick` |
| `Scroller` | scrolls down by default | scrolls both ways. `overflow="y"` for a list, and for its buttons |
| | the buttons go to the first and the last child | to the previous and the next one. `overflow="both"` has no buttons |
| | `--scroller-gradient`, `--shadow-width-left`, … | `--scroller-fade-size`, `--scroller-mask` |
| `Select` | `suffix={null}` keeps the chevron | it leaves the chevron out |
| `Slider` | a thumb is a `<span>` with `aria-valuemin` and `aria-valuemax` | an `<input type="range">` with `min` and `max` |
| | the thumbs of a range and their boxes are called "Minimum" and "Maximum" | the thumbs have the name of the slider, read out as "start range" and "end range". `getAriaLabel` names them one by one. The boxes are the "Starting range value" and the "Ending range value" |
| | `ref` is an `HTMLSpanElement` | an `HTMLDivElement` |
| | a number typed in a box is rounded to `step` and kept within `min` and `max` | `onValueChange` gets it as typed |
| `Switch` | `size` and `name` on a `Switch.Control` | those of the `Switch` win |
| | `--switch-checked-color` | `checkedColor` |
| | an `<svg>` as icon is made 16px | it keeps its own size |
| `Table` | `virtualize` renders every row | only the ones in and near the window. It wants an array of rows, each one line high |
| | a link with `data-cell-link` | `<TableCellLink>`, or `hasCellLink` on the cell |
| `Tabs` | Enter or a click selects a tab | the focus does, so the arrow keys select at once |
| | the arrow keys go round | they stop at the first and the last tab |
| `ThemeProvider` | `data-theme` on `<html>` | the class `light-theme` or `dark-theme` |
| | `defaultTheme` overrules what the visitor chose | it is for visitors who have not chosen yet |
| | `useTheme()` outside of it throws | it returns no theme |
| | `useTheme()` returns a theme on a server | it returns none there |
| | nothing to add on a server | `<html suppressHydrationWarning>`: a script puts the class on it before React starts, and React reports that otherwise |
| `Toggle` | `onChange(event)` | `onChange(checked)` |
| | `id`, `value`, `required`, `data-testid` and other attributes on the checkbox | on the `<label>`. `inputProps` reaches the checkbox, whose `id` is `<id>-input` |

### New

- `AddressInput` with `getAddressErrors()`, `ContextCardTrigger` with its
  `ContextCardProvider`, `ContextMenu`, `DestructiveActionModal`,
  `DestructiveConfirmationInput`, `DotsMenu`, `FilterParamsBar` with its hooks,
  `Link`, `MultiSelectRoot` with its parts, `PieGauge`, `RelativeTimeCard`,
  `SecretValue` and `Sheet`.
- `GridCross`, also with a line per width such as `row={{ sm: 1, lg: 2 }}`,
  `GridPage`, `TableCellLink`, and the text style `text-copy-14-mono`.
- On a phone a `Menu`, a `Modal` and a `Combobox` come up from the bottom, and a
  finger swipes them away.
- `Combobox` puts the best match first, looks past accents, and takes options that
  are actions. `filter`, `loading`, `inputValue` and more are props now.
- `TableBody virtualize` draws only the rows in and near the window. `density`
  and `removeSpacing` make a `TableBody` tighter.
- `Select type="secondary"` and `type="ghost"`, `Switch.Control href`, more colors
  of `Toggle`, `EmptyState secondary`, `Fieldset hasShadow`, `Collapse card`,
  `Slider onValueCommitted` and `MenuContainer hoverMode`, among others: the types
  list them.
- `ThemeProvider` starts a page from a server in the right theme, and follows a
  choice made in another tab. `forcedTheme` holds on to one.
- Geist Mono comes in the files that Geist itself serves. A page loads the letters
  it uses.

### Fixed

- A `Feedback` inside a form of the page no longer loads the page again.
- `MiddleTruncate` keeps an emoji whole, and copying a part of it no longer gives
  the whole text.
- `JsonView` keeps open what the visitor opened when new data comes in, takes data
  typed as an `interface`, and can be read on a page that runs from right to left.
- A press on a toast leaves the `Sheet` below it open, and screen readers read out a
  toast that has a button.
- Of `Modal`s and a `CommandMenu` on top of each other, Escape, the Tab key and a press
  beside them only concern the top one.
- A `Modal` that takes the place of another one keeps the focus and what is typed in
  it, and closing it leads back to what opened the first.
- After Escape in a `CommandMenu` the focus goes back to where it was. Opened from a
  `Modal` it lies over that one.
- A `Menu` stays inside the window when there is no room on either side, and an item
  with two lines of text makes its row higher.
- A tab that the arrow keys go to scrolls into view when the row is wider than the
  window.
- The guides of a `Grid` stop at a solid cell that stands elsewhere at another width.
- After a form is reset, as React 19 does after every action, a controlled `Select`
  and the `ThemeSwitcher` show and send what they had, as the others do since 0.8.0.
- The boxes of a `Slider` take fractions and negative numbers. 9.5 came out as 95.
- A `Calendar` that starts on a `presetIndex` shows the name of the period that was
  picked after it.
- A click on a `Radio`, a `Switch` or a `ChoiceboxGroup` in a box that scrolls no
  longer moves the whole page, and one on the circle of a `Radio` without a label
  picks it.
- `Switch`, `Calendar` and `ThemeSwitcher` are off inside a disabled `Fieldset`, and
  `disabled` on a `Calendar` covers its presets and the clear button, too.
- A `Toggle` answers to Enter as well, and does not send the form around it.
- `Toggle`, `Checkbox` and `RadioGroup.Item` show the number 0 as their text.
- Nobody has to double tap: a second tap on a `Button` no longer enlarges the page
  on a phone.

### Good to know

- `ContextCardTrigger` and `RelativeTimeCard` are `<div>`s: in a `<p>`, pass
  `render={<span />}`. A `RelativeTimeCard` that holds only text opens for the keyboard
  with `tabIndex={0}`.
- `Combobox`, `Menu` and `Modal` weigh more than before: about 63, 50 and 47 kB with
  everything they use, gzipped, instead of 4, 14 and 13. `CodeBlock` went from 71 to
  104 kB, and `FilterParamsBar` has 97.
- On a page from a server the `ThemeSwitcher` marks no choice until the visitor makes
  one, as on Geist's own site.
- After a text in a `Combobox` is erased, its options stand in the order of their values
  until the list closes, as on Geist.
- A `CommandMenu` lies over a `Modal` now, and a `Drawer` still lies below one. Let the
  item of a `CommandMenu` that opens a `Modal` close the menu, as it does without
  `closeOnCallback={false}`.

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
| `Select` | the value of the placeholder is its text | it is empty, so `required` and a state that starts with `''` work |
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
