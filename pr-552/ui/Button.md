# Button

- Kind: component
- Import: `import { Button } from "shelving/ui";`

Render either a `<button>` or an `<a href="">` styled as a button, based on whether an `onClick` or `href` prop is provided.
- Content-width by default (never grows); it won't shrink below its label. Pass `full` to fill the available width.
- Light by default (a pale fill with dark text). Use `solid` for the main action, or `plain` / `outline` to de-emphasise.
- `color=` / `status=` set the colour of every look.
- Hover and focus are one step darker than the resting fill, and pressed is two steps darker, in every look.
- A button with only an icon is square. Add `radius="round"` to make it a circle.
- Pass `selected` to make a toggle, or a group of buttons (such as tabs): the selected one is two steps darker. Use `plain` for a group, so only the selected one has a fill.
- Accepts all `ButtonVariants` styling props plus the `ClickableProps` (`onClick`, `href`, `disabled`, etc.).

A clickable styled as a button. Renders an `<a href="">` when given `href`, or a `<button>` when given `onClick` — the shared `<Clickable>` primitive picks the element, so a button is always the right semantics for what it does.

**Things to know:**

- Content-width by default: it sizes to its label and never grows. Pass `full` to fill the available width (it then shrinks to share a row, down to the content floor).
- There are four looks:
  - **Default** — a pale fill of the tint colour with the tint colour as text. Use it for most actions.
  - **`solid`** — a strong fill of the tint colour with white text. Use it for the main action on a screen, such as a form's submit button.
  - **`plain`** — no fill or border until hover or focus. Use it for chrome-level actions, such as breadcrumbs and a dialog's close button.
  - **`outline`** — like `plain`, but with a border until hover or focus.
- One rule sets the fill of every state, in every look. The tint ladder has steps of 5, and `plain` and `outline` count from white (100):

  | Look                | Rest | Hover, focus | Pressed | Selected | Selected hover, focus | Selected pressed |
  | ------------------- | ---- | ------------ | ------- | -------- | --------------------- | ---------------- |
  | Default             | 90   | 85           | 80      | 80       | 75                    | 70               |
  | `plain` / `outline` | none | 95           | 90      | 90       | 85                    | 80               |
  | `solid`             | 50   | 45           | 40      | 40       | 35                    | 30               |

- `color=` / `status=` move the tint anchor, so they set the colour of every look. A colourless button stays a neutral grey.
- `selected` makes a toggle, or a group of buttons such as tabs. `selected={true}` sets `aria-pressed` (or `aria-current` on a link) and gives the button the selected look. `selected={false}` sets `aria-pressed={false}` and adds no style. Leave it `undefined` for a button that is not in a group.
- Make a group of tabs or filters `plain`, so only the selected one has a fill.
- `small` tightens the padding.
- `xsmall` also tightens the left and right padding, so it is the same on every side. Use it for a dense row of icons or counts, such as reactions. It has its own hooks for the text size and icon size, so a theme can make it even smaller.
- An icon at the start or end of a button sits as far from the side as it does from the top and bottom, so it is centred in the corner at any radius. Text keeps the full `--button-indent`, or starts where the curve of the corner ends if that is further in (a pill). So the icon side has less padding than the text side. This needs no prop, and it works with an icon at either end, or both. Two icons side by side sit closer together than an icon and a label.
- A button with only an icon is as wide as it is tall, at every size. This needs no prop.
- `radius` sets the corners of one button, from `none` (square) to `round`. With `radius="round"` a button with only an icon is a circle, and a button with a label is a pill. It wins over `--button-radius`.
- It takes the block variants, like any block: `space` sets its outer margin (`space="none"` removes it), `padding` and `indent` set its inner padding, and `width` sizes it. A `padding` variant sets the padding but not the minimum height, which `--button-padding` sets.
- `getButtonClass(variants)` returns the same `className` the component composes — use it to style a non-`<button>` element as a button when `Button` itself doesn't fit.
- `className` attaches an app class to one button, merged after the computed classes so an app stylesheet wins — see `ClassProps`.

## Usage

### Colours and looks

Each row is a colour and each column is a look. The last two columns hold one icon.

```tsx live desktop "Every colour and look"
import { AddIcon } from "shelving/icon/AddIcon";
import { Button, Table } from "shelving/ui";

const COLORS = [
	undefined,
	"primary",
	"secondary",
	"tertiary",
	"red",
	"orange",
	"yellow",
	"green",
	"aqua",
	"blue",
	"purple",
	"pink",
	"gray",
] as const;
const click = () => {};

<Table padding="xsmall">
	<thead>
		<tr>
			<th>Colour</th>
			<th>Default</th>
			<th>Solid</th>
			<th>Outline</th>
			<th>Plain</th>
			<th>Square</th>
			<th>Round</th>
		</tr>
	</thead>
	<tbody>
		{COLORS.map(color => (
			<tr key={color ?? "none"}>
				<td>{color ?? "None"}</td>
				<td>
					<Button color={color} space="none" onClick={click}>
						Save
					</Button>
				</td>
				<td>
					<Button color={color} space="none" onClick={click} solid>
						Save
					</Button>
				</td>
				<td>
					<Button color={color} space="none" onClick={click} outline>
						Save
					</Button>
				</td>
				<td>
					<Button color={color} space="none" onClick={click} plain>
						Save
					</Button>
				</td>
				<td>
					<Button color={color} space="none" onClick={click} title="Add">
						<AddIcon />
					</Button>
				</td>
				<td>
					<Button color={color} space="none" onClick={click} radius="round" solid title="Add">
						<AddIcon />
					</Button>
				</td>
			</tr>
		))}
	</tbody>
</Table>;
```

### Statuses and looks

`status=` sets the colour from the meaning of the action, like `color=`.

```tsx live desktop "Every status and look"
import { Button, STATUSES, Table } from "shelving/ui";

const click = () => {};

<Table padding="xsmall">
	<thead>
		<tr>
			<th>Status</th>
			<th>Default</th>
			<th>Solid</th>
			<th>Outline</th>
			<th>Plain</th>
		</tr>
	</thead>
	<tbody>
		{STATUSES.map(status => (
			<tr key={status}>
				<td>{status}</td>
				<td>
					<Button status={status} space="none" onClick={click}>
						Save
					</Button>
				</td>
				<td>
					<Button status={status} space="none" onClick={click} solid>
						Save
					</Button>
				</td>
				<td>
					<Button status={status} space="none" onClick={click} outline>
						Save
					</Button>
				</td>
				<td>
					<Button status={status} space="none" onClick={click} plain>
						Save
					</Button>
				</td>
			</tr>
		))}
	</tbody>
</Table>;
```

### States and sizes

Each row is a look and each column is a state or size.

```tsx live desktop "Every look in every state"
import { Button, Table } from "shelving/ui";

const LOOKS = [{ name: "Default" }, { name: "Solid", solid: true }, { name: "Outline", outline: true }, { name: "Plain", plain: true }];
const click = () => {};

<Table padding="xsmall">
	<thead>
		<tr>
			<th>Look</th>
			<th>Normal</th>
			<th>Small</th>
			<th>Extra small</th>
			<th>Selected</th>
			<th>Disabled</th>
		</tr>
	</thead>
	<tbody>
		{LOOKS.map(({ name, ...look }) => (
			<tr key={name}>
				<td>{name}</td>
				<td>
					<Button {...look} color="primary" space="none" onClick={click}>
						Save
					</Button>
				</td>
				<td>
					<Button {...look} color="primary" space="none" onClick={click} small>
						Save
					</Button>
				</td>
				<td>
					<Button {...look} color="primary" space="none" onClick={click} xsmall>
						Save
					</Button>
				</td>
				<td>
					<Button {...look} color="primary" space="none" onClick={click} selected>
						Save
					</Button>
				</td>
				<td>
					<Button {...look} color="primary" space="none" disabled>
						Save
					</Button>
				</td>
			</tr>
		))}
	</tbody>
</Table>;
```

### Icon buttons

Put an icon before or after the label. A button with only an icon is square, or a circle with `radius="round"`. It needs a `title` for screen readers.

```tsx live "Buttons with icons"
import { AddIcon } from "shelving/icon/AddIcon";
import { CloseIcon } from "shelving/icon/CloseIcon";
import { MenuIcon } from "shelving/icon/MenuIcon";
import { RightIcon } from "shelving/icon/RightIcon";
import { Button, Column, Row } from "shelving/ui";

const click = () => {};

<Column gap="small">
	<Row gap="small" wrap>
		<Button onClick={click} solid color="primary">
			<AddIcon /> Add item
		</Button>
		<Button onClick={click}>
			Next <RightIcon />
		</Button>
	</Row>
	<Row gap="small" wrap>
		<Button onClick={click} title="Menu">
			<MenuIcon />
		</Button>
		<Button onClick={click} solid color="primary" title="Add">
			<AddIcon />
		</Button>
		<Button onClick={click} outline title="Next">
			<RightIcon />
		</Button>
		<Button onClick={click} plain title="Close">
			<CloseIcon />
		</Button>
	</Row>
	<Row gap="small" wrap>
		<Button onClick={click} radius="round" title="Menu">
			<MenuIcon />
		</Button>
		<Button onClick={click} radius="round" solid color="primary" title="Add">
			<AddIcon />
		</Button>
		<Button onClick={click} radius="round" outline title="Next">
			<RightIcon />
		</Button>
		<Button onClick={click} radius="round" plain title="Close">
			<CloseIcon />
		</Button>
	</Row>
	<Row gap="small" wrap>
		<Button onClick={click} small title="Add">
			<AddIcon />
		</Button>
		<Button onClick={click} small radius="round" solid color="primary" title="Add">
			<AddIcon />
		</Button>
		<Button onClick={click} small>
			<AddIcon /> Add
		</Button>
		<Button onClick={click} xsmall title="Add">
			<AddIcon />
		</Button>
		<Button onClick={click} xsmall>
			<AddIcon /> Add
		</Button>
	</Row>
</Column>;
```

### Actions and links

`onClick` makes a `<button>`, and `href` makes a link. A button with neither shows as text.

```tsx live
import { Button, notifySuccess, Notices } from "shelving/ui";

<Button onClick={() => notifySuccess("Saved")} solid color="primary">Save</Button>
<Button onClick={() => Promise.reject("Could not delete")} status="error">Delete</Button>
<Notices />
```

Add `target="_blank"` to open a link in a new tab.

```tsx
import { Button } from "shelving/ui";

<Button href="https://shelving.cc/" target="_blank">
	Open the docs
</Button>;
```

### Context menu

`onSecondary` runs on a right click or a long press, for example to open a menu. A short tap still runs `onClick`. It works the same as `useSecondary()`.

```tsx live
import { Button, notifySuccess, Notices } from "shelving/ui";

<Button onClick={() => notifySuccess("Tap")} onSecondary={() => notifySuccess("Menu")}>Tap or hold me</Button>
<Notices />
```

### Spacing and size

```tsx live
import { Button } from "shelving/ui";

// No outer margin: it sits flush with the content around it.
<Button full space="none" onClick={() => {}}>
	Start
</Button>;
```

### A row of buttons

```tsx live
import { Button, Row } from "shelving/ui";

<Row gap="small" right>
	<Button plain onClick={() => {}}>
		Cancel
	</Button>
	<Button solid color="primary" onClick={() => {}}>
		Continue
	</Button>
</Row>;
```

### Tabs

```tsx live
import { useState } from "react";
import { Button, Row } from "shelving/ui";

const SECTIONS = [
	{ key: "posts", label: "Posts" },
	{ key: "photos", label: "Photos" },
	{ key: "people", label: "People" },
];

function Tabs() {
	const [section, setSection] = useState("posts");
	return (
		<Row gap="xsmall">
			{SECTIONS.map(({ key, label }) => (
				<Button key={key} small plain selected={key === section} onClick={() => setSection(key)}>
					{label}
				</Button>
			))}
		</Row>
	);
}

<Tabs />;
```

### A one-off treatment

```tsx
import { Button } from "shelving/ui";

// `.spongy-press` lives in the app's own stylesheet — use it for what the theme hooks below can't express.
<Button className="spongy-press" onClick={claim}>
	Claim
</Button>;
```

### Reusing the button class

```tsx live
import { getButtonClass } from "shelving/ui";

// Style an arbitrary element as a button.
<label className={getButtonClass({ color: "primary", solid: true, small: true })}>
	Upload
	<input type="file" hidden />
</label>;
```

## Styling

`Button` paints from the [tint ladder](/ui/TINT_CLASS). Apply `color=` / `status=` (on the button or an ancestor scope) to recolour the whole button, or use a per-property hook for one change.

`Button.module.css` declares every hook below in `@layer defaults`, so the rules read them with no fallback. Override a hook at `:root`. Override a **tint hook** at `:root, .tint`: these hooks read the ladder, so the module declares them again in every tint scope, and an override at `:root` alone does not reach a button inside a tint scope. The tint hooks are `--button-background`, `--button-text`, `--button-hover-background`, `--button-active-background`, the `--button-solid-*` colour hooks (including `--button-solid-border`), `--button-plain-text`, `--button-plain-hover-background`, `--button-plain-active-background`, the `--button-plain-selected-*` hooks, `--button-outline-border` and the `--button-selected-*` hooks. Use `:root, .tint` also for any override whose value reads the ladder.

Each `--button-*-border` hook takes a colour, not a shorthand. `--button-stroke` sets the width of every border, so the style is always `solid`. For a dashed border or another one-off, use an app class (see the example above).

A hook whose default reads another hook (for example `--button-selected-text` reads `--button-text`) resolves where it is declared. So when you change the first hook in a smaller scope, also set the hooks that read it there. The fills do not read each other: when you change a resting fill, also set its hover, active and selected fills.

`--button-padding` sets the top and bottom padding, and `--button-indent` the left and right. Each takes one length, not a shorthand.

`--button-radius` also takes one length, because the side padding is calculated from it. For square corners use `0px`, not `0`: a `0` with no unit breaks the calculation.

Every button is at least as tall as a button with an icon, so buttons line up whether they have an icon or not, and at every text size. The minimum height is `--button-icon-size` plus two `--button-padding` plus two `--button-stroke`. It is calculated in the rule from those hooks, so it stays correct when a theme or a smaller scope changes them. It has no hook of its own: change the parts instead. The `small` variant uses `--button-small-padding` in the same formula, and `xsmall` uses `--button-xsmall-padding` and `--button-xsmall-icon-size`. Inputs use the same formula, so an input and a button sit at the same height by default.

The `--button-*` colour hooks without a look in their name paint the default look. `solid` has its own `--button-solid-*` colour hooks.

`--button-shadow`, `--button-hover-transform` and the `--button-active-*` pressed-state hooks are static and apply to every button, with one exception: `plain` and `outline` never paint a box shadow in any state — they have no fill until hover, so a raised edge under them reads broken. The hover and pressed transforms still apply to them, so all buttons move together. `--button-transition` already covers animating the press and release.

`plain` and `outline` share the `--button-plain-*` hooks: `--button-plain-text` recolours the label, `--button-plain-hover-background` / `--button-plain-hover-border` paint the hover and focus state, and the `--button-plain-active-*` pair paints the pressed state. The `--button-plain-selected-*` hooks paint the selected state, and `--button-selected-text` its label. `--button-plain-border` sets the resting border of `plain` (transparent by default), and `--button-outline-border` sets the resting border of `outline`.

Backgrounds paint to the button's true edge: `background-origin` is set to `border-box`, so a gradient or image background in any state reaches through the transparent border instead of stopping short at the padding box.

| Variable                                    | Styles                                                       | Default                                          |
| ------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------ |
| `--button-background`                       | Surface fill                                                 | `var(--tint-90)`                                 |
| `--button-hover-background`                 | Surface fill on hover / focus                                | `var(--tint-85)`                                 |
| `--button-hover-border`                     | Border colour on hover / focus                               | `transparent`                                    |
| `--button-hover-transform`                  | Transform on hover / focus                                   | `none`                                           |
| `--button-text`                             | Label colour                                                 | `var(--tint-50)`                                 |
| `--button-border`                           | Border colour                                                | `transparent`                                    |
| `--button-stroke`                           | Border / outline thickness                                   | `var(--stroke-normal)` (1px)                     |
| `--button-radius`                           | Corner radius (one length; the `radius` variant wins over it) | `var(--radius-xsmall)` (8px)                     |
| `--button-padding`                          | Top and bottom padding (one length)                          | `var(--space-small)` (12px)                      |
| `--button-indent`                           | Left and right padding (one length)                          | `calc(var(--space-normal) * 1.25)` (20px)        |
| `--button-small-padding`                    | Top and bottom padding when `small` (one length)             | `var(--space-xxsmall)` (4px)                     |
| `--button-small-indent`                     | Left and right padding when `small` (one length)             | `var(--space-small)` (12px)                      |
| `--button-xsmall-padding`                   | Top and bottom padding when `xsmall` (one length)            | `var(--space-xxsmall)` (4px)                     |
| `--button-xsmall-indent`                    | Left and right padding when `xsmall` (one length)            | `var(--button-xsmall-padding)` (4px)             |
| `--button-xsmall-size`                      | Font size when `xsmall`                                      | `var(--button-size)` (16px)                      |
| `--button-xsmall-icon-size`                 | Icon size when `xsmall`                                      | `var(--button-icon-size)` (24px)                 |
| `--button-icon-size`                        | Icon size, and the base of the minimum height                | `var(--size-icon)` (24px)                        |
| `--button-gap`                              | Gap between icon and label                                   | `var(--space-small)` (12px)                      |
| `--button-small-gap`                        | Gap between icon and label when `small`                      | `var(--space-xxsmall)` (4px)                     |
| `--button-xsmall-gap`                       | Gap between icon and label when `xsmall`                     | `var(--space-xxsmall)` (4px)                     |
| `--button-space`                            | Outer block margin                                           | `var(--space-small)` (12px)                      |
| `--button-font`                             | Font family                                                  | `var(--font-body)`                               |
| `--button-weight`                           | Font weight                                                  | `var(--weight-normal)` (400)                     |
| `--button-size`                             | Font size                                                    | `var(--size-normal)`                             |
| `--button-leading`                          | Line height                                                  | `var(--leading-auto)`                            |
| `--button-shadow`                           | Box shadow (never on `plain`)                                | `none`                                           |
| `--button-active-background`                | Surface fill while pressed                                   | `var(--tint-80)`                                 |
| `--button-active-border`                    | Border colour while pressed                                  | `var(--button-hover-border)`                     |
| `--button-active-shadow`                    | Box shadow while pressed                                     | `var(--button-shadow)`                           |
| `--button-active-transform`                 | Transform while pressed                                      | `var(--button-hover-transform)`                  |
| `--button-transition`                       | Transition                                                   | `all var(--duration-fast)` (150ms)               |
| `--button-focus-border`                     | Focus outline colour (width is `--stroke-focus`)             | `var(--color-focus)`                             |
| `--button-disabled-opacity`                 | Opacity when disabled                                        | `0.5`                                            |
| `--button-solid-border`                     | Resting border colour when `solid`                           | `var(--tint-45)` (one step darker than the fill) |
| `--button-solid-background`                 | Surface fill when `solid`                                    | `var(--tint-50)`                                 |
| `--button-solid-text`                       | Label colour when `solid`                                    | `var(--tint-100)` (white)                        |
| `--button-solid-hover-background`           | Surface fill on hover / focus when `solid`                   | `var(--tint-45)`                                 |
| `--button-solid-active-background`          | Surface fill while pressed when `solid`                      | `var(--tint-40)`                                 |
| `--button-solid-selected-background`        | Fill when selected and `solid`                               | `var(--tint-40)`                                 |
| `--button-solid-selected-hover-background`  | Fill on hover / focus when selected and `solid`              | `var(--tint-35)`                                 |
| `--button-solid-selected-active-background` | Fill while pressed when selected and `solid`                 | `var(--tint-30)`                                 |
| `--button-plain-text`                       | Label colour when `plain` or `outline`                       | `var(--tint-50)`                                 |
| `--button-plain-border`                     | Resting border colour when `plain`                           | `transparent`                                    |
| `--button-outline-border`                   | Resting border colour when `outline`                         | `var(--tint-80)`                                 |
| `--button-selected-background`              | Fill when selected                                           | `var(--tint-80)`                                 |
| `--button-selected-hover-background`        | Fill on hover / focus when selected                          | `var(--tint-75)`                                 |
| `--button-selected-active-background`       | Fill while pressed when selected                             | `var(--tint-70)`                                 |
| `--button-selected-text`                    | Label colour when selected (not `solid`)                     | `var(--button-text)` (`var(--tint-50)`)          |
| `--button-plain-hover-background`           | Fill on hover / focus when `plain` or `outline`              | `var(--tint-95)`                                 |
| `--button-plain-hover-border`               | Border colour on hover / focus when `plain` or `outline`     | `var(--button-hover-border)`                     |
| `--button-plain-active-background`          | Fill while pressed when `plain` or `outline`                 | `var(--tint-90)`                                 |
| `--button-plain-selected-background`        | Fill when selected and `plain` or `outline`                  | `var(--tint-90)`                                 |
| `--button-plain-selected-hover-background`  | Fill on hover / focus when selected and `plain` or `outline` | `var(--tint-85)`                                 |
| `--button-plain-selected-active-background` | Fill while pressed when selected and `plain` or `outline`    | `var(--tint-80)`                                 |
| `--button-plain-active-border`              | Border colour while pressed when `plain` or `outline`        | `var(--button-plain-hover-border)`               |

**Global tokens it reads:** the tint ladder `--tint-30` / `--tint-35` / `--tint-40` / `--tint-45` / `--tint-50` / `--tint-70` / `--tint-75` / `--tint-80` / `--tint-85` / `--tint-90` / `--tint-95` / `--tint-100`, plus `--size-icon`, `--space-normal`, `--space-small`, `--space-xxsmall`, `--radius-xsmall`, `--stroke-normal`, `--stroke-focus`, `--color-focus`, `--font-body`, `--weight-normal`, `--size-normal`, `--leading-auto`, and `--duration-fast`.

```css
/* Theme: pill-shaped buttons, with roomier inline padding. */
:root {
	--button-radius: 999px;
	--button-indent: var(--space-xlarge);
}
```

```css
/* Theme: outline buttons use the label colour for their edge. A tint hook, so override it at `:root, .tint`. */
:root,
.tint {
	--button-outline-border: var(--tint-50);
}
```

```css
/* Theme: buttons are raised and press down flat — `plain` and `outline` press down too but never casts a shadow. The shadows read the ladder, so override them at `:root, .tint`. */
:root,
.tint {
	--button-shadow: 0 0.25rem 0 var(--tint-30);
	--button-active-transform: translateY(0.2rem);
	--button-active-shadow: 0 0.05rem 0 var(--tint-30);
	--button-transition: all var(--duration-fast) cubic-bezier(0.34, 1.56, 0.64, 1);
}
```


## Signatures

```ts
Button({ className, ...props }: ButtonProps): ReactElement
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `props` | `ButtonProps` |  |

## Returns

| Type | Description |
| --- | --- |
| `ReactElement` |  |
