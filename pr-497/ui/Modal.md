# Modal

- Kind: component
- Import: `import { Modal } from "shelving/ui";`

Styled `<section>` panel for content inside a `<Dialog>`, with dark text on a light surface.

- Centred by default. It fades in and out with its `<Dialog>`.
- Has a `--shadow-large` drop shadow by default. Set `shadow="none"`, `shadow="small"` or `shadow="normal"` to change it.
- `top`, `right`, `bottom`, or `left` pins it to that edge. It then takes its own layer in the `<Dialog>` view transition, and slides in from that edge and out to it.
- A pinned panel in a `<Dialog>` with `onClose` can be swiped toward its edge to close the dialog. The swipe scrubs the same slide. A swipe that goes back closes nothing, and the dialog keeps its state.
- A swipeable panel shows a grab handle on the inner side. The handle is a "Close" button, so a tap, the keyboard, or a screen reader can also close the dialog.

The panel inside a `<Dialog>`. `<Dialog>` dims the page; `Modal` gives the content a shadowed surface with dark text on a light fill.

**Things to know:**

- A native `<dialog>` does both jobs. Shelving splits them: `<Dialog>` is the overlay and `Modal` is the panel. Content placed directly in a `<Dialog>` shows as white text on the dark overlay.
- `Modal` sets its text back to `--tint-00`, so it reads on its own `--tint-100` surface.
- `DialogsStore.show()` wraps its content in a `<Dialog>` only. It does not add a `Modal`, so put the `Modal` in the content yourself.
- A tap inside a `Modal` never closes its `<Dialog>`, except on a link or a `<nav>` button. A tap on the overlay outside it does.
- `Modal` only styles the box. Lay out its contents with the usual block components.
- A centred `Modal` fills the width of its `<Dialog>`, so set `--dialog-width` to change it. `--modal-width` sets the width of a `left` or `right` panel, and the maximum width of a `top` or `bottom` panel.
- The `padding` variant (for example `padding="large"`) sets the top and bottom padding, and the `indent` variant sets the left and right padding, the same as on `<Panel>`.
- The `radius` variant sets the corner radius. On a pinned panel, corners that touch a screen edge stay square.
- It has a `--shadow-large` drop shadow by default. Set `shadow="none"`, `shadow="small"` or `shadow="normal"` to change it, the same as on `<Card>`.
- Set `top`, `right`, `bottom`, or `left` to pin the panel to that edge of the screen. A top or bottom panel is full width up to `--modal-width`, and centred on a wider screen. A left or right panel is full height. Use these for mobile menus, bottom sheets, and side menus.
- A centred panel fades in and out with its `<Dialog>`. A pinned panel slides in from its edge and out to it, in its own view-transition layer. With reduced motion, a pinned panel fades in place. `Modal` has no transition of its own: it animates only when its `<Dialog>` does (see `Dialog`).
- In a `<Dialog>` with `onClose` (every dialog from `DialogsStore.show()`), a pinned panel can be swiped toward its edge to close the dialog: down for `bottom`, up for `top`, and so on. The swipe scrubs the same slide-out with the finger, through `useSwipe()`. Release past about a third, or flick, to close. Otherwise the panel slides back, and the dialog keeps its state.
- A swipeable panel shows a grab handle: a rounded bar on the side away from its edge. That side gets `--space-small` extra padding, so the handle does not sit on the content.
- The grab handle is a "Close" button. A tap on it, the keyboard, or a screen reader can close the dialog without the swipe. It comes last in the panel, so the dialog still gives first focus to your content.
- `Modal` is a `<section>`. The `<Dialog>` around it is already announced as a dialog.

## Usage

### Declarative

Put the `Modal` inside a `<Dialog>` that you mount from React state.

```tsx
import { Dialog, Modal } from "shelving/ui";

function ConfirmDelete({ onConfirm, onClose }: { onConfirm: () => void; onClose: () => void }) {
	return (
		<Dialog onClose={onClose}>
			<Modal>
				<p>Delete this item?</p>
				<button type="button" onClick={onConfirm}>
					Delete
				</button>
			</Modal>
		</Dialog>
	);
}
```

### Imperative

Pass the `Modal` to `DialogsStore.show()`. The store adds the `<Dialog>` for you. See `<DialogsContext>` and `<Dialogs>` for the setup.

```tsx
import { Modal, requireDialogs } from "shelving/ui";

function DeleteButton({ onConfirm }: { onConfirm: () => void }) {
	const dialogs = requireDialogs();
	const open = () =>
		dialogs.show(
			<Modal>
				<p>Delete this item?</p>
				<button type="button" onClick={onConfirm}>
					Delete
				</button>
			</Modal>,
		);
	return (
		<button type="button" onClick={open}>
			Delete
		</button>
	);
}
```

### Padding, indent, and radius

```tsx live
import { Modal, Paragraph } from "shelving/ui";

// A modal shows on the page when it is not in a dialog, so you can see its box.
<Modal padding="large" indent="large" radius="large">
	<Paragraph>More space on all sides, and rounder corners.</Paragraph>
</Modal>;
```

### Shadow

```tsx live
import { Modal, Paragraph } from "shelving/ui";

<Modal shadow="small">
	<Paragraph>Sits closer to the page.</Paragraph>
</Modal>;
```

### Pinned to an edge

```tsx
import { Menu, MenuItem, Modal, requireDialogs } from "shelving/ui";

function MenuButton() {
	const dialogs = requireDialogs();
	const open = () =>
		dialogs.show(
			<Modal left>
				<Menu>
					<MenuItem href="/">Home</MenuItem>
					<MenuItem href="/settings">Settings</MenuItem>
				</Menu>
			</Modal>,
		);
	return (
		<button type="button" onClick={open}>
			Menu
		</button>
	);
}
```

A link click inside a `<Dialog>` closes it, so the menu slides out as the page changes. Use `<Modal bottom>` for a bottom sheet on mobile.

### Try each edge

Swipe a pinned panel toward its edge to close it.

```tsx live "A modal on each edge"
import { Button, Dialogs, DialogsContext, Menu, MenuItem, Modal, Paragraph, requireDialogs, Row, Subheading } from "shelving/ui";

const EDGES = ["top", "right", "bottom", "left"] as const;

function EdgeButtons() {
	const dialogs = requireDialogs();
	return (
		<Row gap="small" wrap>
			<Button
				onClick={() =>
					dialogs.show(
						<Modal>
							<Subheading>Centred</Subheading>
							<Paragraph>Tap outside the panel to close it.</Paragraph>
						</Modal>,
					)
				}
			>
				Centre
			</Button>
			{EDGES.map(edge => (
				<Button
					key={edge}
					onClick={() =>
						dialogs.show(
							<Modal {...{ [edge]: true }}>
								<Menu>
									<MenuItem onClick={() => {}}>Home</MenuItem>
									<MenuItem onClick={() => {}}>Settings</MenuItem>
								</Menu>
							</Modal>,
						)
					}
				>
					{edge}
				</Button>
			))}
		</Row>
	);
}

<DialogsContext>
	<EdgeButtons />
	<Dialogs />
</DialogsContext>;
```

## Styling

`Modal` paints a shadowed surface with no border. Set `--modal-stroke` (for example `var(--stroke-normal)`) to show the themed border, or `--modal-border` to replace it. A pinned panel then has no visible border on the side that touches the screen edge. That side has a transparent border as wide as the screen's safe area (notch, rounded corners, home bar), so the content stays clear of it and the background fills it. On a pinned panel, only the corners that do not touch a screen edge are round. Override these hooks at `:root` (or any ancestor scope) to retheme.

Override these hooks at `:root`. The tint hooks (`--modal-border`, `--modal-background`, `--modal-color`, `--modal-handle-color`) are declared again in every tint scope, so override them at `:root, .tint`.

| Variable                      | Styles                                                                                                                                            | Default                        |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `--modal-width`               | Width of a `left` or `right` panel, and maximum width of a `top` or `bottom` panel (a centred panel takes `--dialog-width`)                       | `var(--width-narrow)`          |
| `--modal-stroke`              | Border width                                                                                                                                      | `0` (no border)                |
| `--modal-border`              | Border colour (width is `--modal-stroke`)                                                                                                         | `var(--tint-80)`               |
| `--modal-radius`              | Corner radius (the `radius` variant wins over it)                                                                                                 | `var(--radius-normal)` (16px)  |
| `--modal-background`          | Surface fill                                                                                                                                      | `var(--tint-100)`              |
| `--modal-padding`             | Inner top and bottom padding (one length; the `padding` variant overrides it)                                                                     | `var(--space-normal)` (16px)   |
| `--modal-indent`              | Inner left and right padding (one length; the `indent` variant overrides it)                                                                      | `var(--space-normal)` (16px)   |
| `--modal-color`               | Text colour                                                                                                                                       | `var(--tint-00)`               |
| `--modal-max-height`          | Maximum height of a `top` or `bottom` panel (it scrolls past this)                                                                                | `100%`                         |
| `--modal-transition-duration` | Length of the slide for a pinned panel. Keep it the same as `--fade-transition-duration`, so the panel and the `<Dialog>` overlay finish together | `var(--duration-fast)` (150ms) |
| `--modal-shadow`              | Drop shadow (the `shadow` variant wins over it)                                                                                                   | `var(--shadow-large)`          |
| `--modal-handle-color`        | Colour of the grab handle on a swipeable pinned panel                                                                                             | `var(--tint-80)`               |
| `--modal-focus-border`        | Colour of the focus ring on the grab handle (width is `--stroke-focus`)                                                                           | `var(--color-focus)`           |

**Global tokens it reads** — move these to retheme broadly: the tint ladder `--tint-00` / `--tint-80` / `--tint-100`, plus `--width-narrow`, `--space-xsmall`, `--space-small`, `--space-normal`, `--radius-normal`, `--shadow-large`, `--stroke-focus`, `--color-focus`, and `--duration-fast`.


## Signatures

```ts
Modal({ children, className, ...props }: ModalProps): ReactElement
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `props` | `ModalProps` |  |

## Returns

| Type | Description |
| --- | --- |
| `ReactElement` |  |
