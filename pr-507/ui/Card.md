# Card

- Kind: component
- Import: `import { Card } from "shelving/ui";`

Cards are boxed areas for content to sit within.
- Rendered as `<article>`  since each card represents a self-contained piece of content (override with `props.as`).
- When `href` or `onClick` is set the card becomes navigable: a stretched overlay `<a>` / `<button>` covers the entire card while the children render normally inside.
- The overlay holds `title` as visually hidden text, so `title` is the link's accessible name. Set it to the card's heading text.
- Real interactive elements inside the card (e.g. inline `<a>` links) stay clickable thanks to `position: relative; z-index: 2` rules in the stylesheet.
- When `onSecondary` is set, a right click or a long press anywhere on the card calls it (for example to open the card's menu), and a short tap still opens the card. An element inside with its own `onSecondary` runs in place of the card's.
- Accepts a `status` colour and raw `ColorProps` — the card styles the box; lay out its contents however the use case needs.
- Trims the outer margins of its first and last children, so its padding is not doubled. Set `trim={false}` to keep them.
- Has no drop shadow by default — set `shadow="small"`, `shadow="normal"` or `shadow="large"` to raise a card.

A boxed surface that groups a self-contained piece of content. Rendered as an `<article>`, painted from the tint ladder (surface, text) and styled with rounded corners and padding by default.

**Things to know:**

- Set `href` or `onClick` to make the whole card navigable — a stretched, visually-hidden overlay `<a>` / `<button>` covers the card while the children render normally inside. Real interactive elements inside the card (inline links, buttons) stay clickable and keyboard-focusable.
- Set `title` to the card's heading text. The overlay holds `title` as visually hidden text, so it is the name that screen readers read for the link, and it also shows on hover. It defaults to "Open".
- Set `onSecondary` to open a menu for the card: a right click or a long press anywhere on the card calls it, and a short tap still opens the card. It works the same as `useSecondary()`.
- Trims the outer margins of its first and last children, so its padding is not doubled. Set `trim={false}` to keep them.
- It is `display: flow-root`, so the margins of its children stay inside it, also with `padding="none"`.
- The overlay comes first in the card and has no `z-index`. Links and buttons inside the card are `position: relative`, so they paint above it and stay clickable. The rest of the content has `pointer-events: none`, so a tap on it (even on positioned content) reaches the overlay. Links, buttons and form fields take taps again. To put your own absolute layer over the card's content, put it after the content, with no `z-index` and no lasting `transform`. A `transform` makes the layer a stacking context, and a `z-index` can make iOS WebKit drop the layer for one frame when a page view transition starts. Only a keyboard-focused overlay gets a `z-index`, so its focus ring shows above the content.
- `color=` and `status=` move the tint anchor for the card's scope, so the surface, text, and hover shade all re-derive together — and nested components (`<Tag>`, `<Preformatted>`, `<Button>`) inherit the same tint.
- A card styles only the box. Lay out its contents with the usual block components (`<Subheading>`, `<Paragraph>`, `<Row>`, …).
- Cards have no drop shadow by default — set `shadow="small"`, `shadow="normal"` or `shadow="large"` to raise a given card.
- Composes the standard styling variants: `color`, `status`, `padding`, `space`, `width`, `shadow`, plus typography.

## Usage

### Static card

```tsx live
import { Card, Subheading, Paragraph } from "shelving/ui";

<Card>
	<Subheading>Storage</Subheading>
	<Paragraph>1.2 GB of 5 GB used.</Paragraph>
</Card>;
```

### Navigable card

```tsx live
import { Card, Subheading, Paragraph } from "shelving/ui";

// The entire card is a link. `title` is the link's name, so use the card's heading text.
<Card href="/projects/shelving" title="Shelving">
	<Subheading>Shelving</Subheading>
	<Paragraph>TypeScript data toolkit.</Paragraph>
</Card>;
```

### Card with a menu

```tsx live
import { Card, Subheading, Paragraph, notifySuccess, Notices } from "shelving/ui";

// A tap opens the card. A right click or a long press opens its menu.
<Card href="/projects/shelving" title="Shelving" onSecondary={() => notifySuccess("Menu")}>
	<Subheading>Shelving</Subheading>
	<Paragraph>Right click or long press this card.</Paragraph>
</Card>
<Notices />
```

### Status and colour

```tsx live
import { Card, Subheading } from "shelving/ui";

<Card status="error"><Subheading>Couldn't load</Subheading></Card>
<Card color="purple" padding="large" space="none"><Subheading>Featured</Subheading></Card>
```

### Shadow

```tsx live
import { Card, Subheading } from "shelving/ui";

// Raise a card a little or a lot.
<Card shadow="small"><Subheading>Raised</Subheading></Card>
<Card shadow="large"><Subheading>Raised more</Subheading></Card>
```

## Styling

`Card` paints from the [tint ladder](/ui/TINT_CLASS); override these hooks at `:root` (or any ancestor scope) to retheme. Apply `color=` / `status=` (on the card or an ancestor scope) to recolour everything at once — surface, text, and hover shade re-derive together; reach for a per-property hook for a single surgical change.

Override these hooks at `:root`. The tint hooks (`--card-border`, `--card-background`, `--card-color`, `--card-hover-background`, `--card-hover-border`) are declared again in every tint scope, so override them at `:root, .tint`.

| Variable                  | Styles                                                                                                                     | Default                            |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `--card-background`       | Surface fill                                                                                                               | `var(--tint-90)`                   |
| `--card-hover-background` | Surface fill when a navigable card is hovered                                                                              | `var(--tint-95)`                   |
| `--card-color`            | Text colour                                                                                                                | `var(--tint-00)`                   |
| `--card-border`           | Border colour (width is `--card-stroke`)                                                                                   | `var(--tint-80)`                   |
| `--card-hover-border`     | Border colour when the overlay is hovered                                                                                  | `var(--tint-90)`                   |
| `--card-stroke`           | Border thickness — set `0` to hide the border                                                                              | `var(--stroke-normal)` (1px)       |
| `--card-radius`           | Corner radius                                                                                                              | `var(--radius-normal)` (16px)      |
| `--card-padding`          | Inner top and bottom padding (one length)                                                                                  | `var(--space-normal)` (16px)       |
| `--card-indent`           | Inner left and right padding (one length)                                                                                  | `var(--space-normal)` (16px)       |
| `--card-space`            | Outer block margin (top + bottom)                                                                                          | `var(--space-paragraph)` (16px)    |
| `--card-shadow`           | Drop shadow                                                                                                                | `none`                             |
| `--card-transition`       | Transition                                                                                                                 | `all var(--duration-fast)` (150ms) |
| `--card-focus-border`     | Focus outline colour, drawn on the navigable overlay so it shows above children like `<Panel>` (width is `--stroke-focus`) | `var(--color-focus)`               |

**Global tokens it reads** — move these to retheme broadly rather than overriding ladder steps directly: the tint ladder `--tint-00` / `--tint-80` / `--tint-90` / `--tint-95`, plus `--space-normal`, `--space-paragraph`, `--radius-normal`, `--stroke-normal`, `--stroke-focus`, `--color-focus`, and `--duration-fast`.

```css
/* Theme: raised cards with tighter corners. */
:root {
	--card-shadow: var(--shadow-normal);
	--card-radius: var(--radius-small);
}
```

The `--card-shadow` hook sets the app-wide default; the `shadow=` variant prop wins over it on a per-card basis.

To recolour cards, apply `color=` / `status=` to the card (or a tinted ancestor scope) — e.g. `<Card color="purple">` — rather than a per-component tint hook.


## Signatures

```ts
Card({
	as: Element = "article",
	children,
	href,
	onClick,
	onSecondary,
	title = "Open",
	className,
	...props
}: CardProps): ReactElement
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `props` | `CardProps` |  |
| `.as` | `BlockElement \| undefined` | Element this `<Card>` renders as, e.g. "header" to output a "<header>" Defaults to `"article"`. |
| `.title` | `string \| undefined` | Name of the card's link when `href` or `onClick` is set. The overlay holds it as hidden text, so screen readers read it, and it shows on hover. Use the card's own heading text. Defaults to `"Open"`. |

## Returns

| Type | Description |
| --- | --- |
| `ReactElement` |  |
