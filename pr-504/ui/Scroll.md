# Scroll

- Kind: component
- Import: `import { Scroll } from "shelving/ui";`

Wrap children in a scrollable container with horizontal and/or vertical scrolling enabled.
- With `cover`, it fills a layout's content slot, so each page in a `<RouteCache>` scrolls in its own box.
- With `main`, it is the page's main scroll area: the root (`<html>`) stops scrolling while it shows, and `scrollToTop()` scrolls it to the top, or `scrollToBottom()` to the bottom when `reverse`.
- With `onPull`, a pull down from the top shows a round button, and letting go past 64px calls `onPull` (pull to refresh).

A box that scrolls its content on one or both axes. Use it for a wide table on a small screen, or as the scroll box of each page in an app.

**Things to know:**

- Set `vertical`, `horizontal`, or both. With neither, the box clips its content and does not scroll.
- Set `cover` to fill the nearest positioned ancestor (`position: absolute; inset: 0`). A layout's content slot is positioned, so `<Scroll vertical cover>` fills it.
- A `cover` box pads its top by `--scroll-inset-top`, and the content scrolls up under that space. `<AppLayout>` and `<FixedLayout>` set it to the notch (the top safe-area inset). A `cover` box inside another one has no top inset.
- Set `reverse` to start at the end and stay there when the content grows, for example a chat. Put the content in one child: only the scroll is reversed, so the child keeps its own order. No script is needed.
- Set `main` on the main scroll area of a page. While it shows, the root does not scroll (`html:has()` in CSS, no script): `<html>` is pinned to the screen with `overflow: hidden` and `touch-action: none`, and `<body>` is fixed. So a drag outside a scroll box (for example on a fixed bar) does nothing, iOS Safari does not drag the whole screen, and it does not scroll the screen when an input gets focus. `<AppLayout>`, `<FixedLayout>` and `<SidebarLayout>` then turn into a fixed frame. A page with no `main` box lets the document scroll as usual. It works in the server-rendered HTML too. A page hidden in a `<RouteCache>` does not lock the root: the rule skips a box inside an inline `display: none`, which is how React hides it. `scrollToTop()` scrolls it to the top, for example on a tap on the status bar or on the current tab. With `reverse`, it listens for `scrollToBottom()` instead, for example for a "go to the end" button in a chat. Only the visible page listens: a page hidden in a `<RouteCache>` stops its effects.
- Set `onPull` for pull to refresh. When the box is at the top, a touch that drags down pulls the content down with the finger, and a round button with a down arrow shows in the gap above it. The finger move writes straight to the page (like `useSwipe()`), so the page does not render again on each move. A sideways move or a second finger does not start a pull. Past 64px the button lights up (the `solid` look) and shows a refresh arrow. Let go then, and it calls `onPull` and shows a spinner until the promise it returns settles. Then it shows a green tick (or a red cross when the promise rejects), and the content slides back up. A new pull cannot start before then. Do not use it with `reverse`.
- Overscroll stops at the box edge (`overscroll-behavior: none`), so a scroll inside the box never scrolls the page behind it.
- When the box has keyboard focus, it shows a focus outline.

## Usage

### A wide table

```tsx live
import { Scroll, Table } from "shelving/ui";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Swipe the table left and right.
<Scroll horizontal>
	<Table>
		<thead>
			<tr>
				<th>Team</th>
				{MONTHS.map(month => (
					<th key={month}>{month}</th>
				))}
			</tr>
		</thead>
		<tbody>
			{["Red", "Blue", "Green"].map((team, t) => (
				<tr key={team}>
					<td>{team}</td>
					{MONTHS.map((month, m) => (
						<td key={month}>{(t + 1) * (m + 3)}</td>
					))}
				</tr>
			))}
		</tbody>
	</Table>
</Scroll>;
```

### A centred row that can overflow

A `<Row center>` is centred while it fits. When it is wider than the box, it starts at the left edge and scrolls, so no item is cut off. Use this for a bar of tabs.

```tsx live
import { Button, Row, Scroll } from "shelving/ui";

const FEW = ["Posts", "Photos", "People"];
const MANY = ["Posts", "Photos", "People", "Places", "Events", "Groups", "Pages", "Videos"];

// Centred while it fits.
<Scroll horizontal>
	<Row center gap="xsmall">
		{FEW.map((label, i) => <Button key={label} small plain selected={i === 0} onClick={() => {}}>{label}</Button>)}
	</Row>
</Scroll>

// Starts at the left edge and scrolls when it is wider.
<Scroll horizontal>
	<Row center gap="xsmall">
		{MANY.map((label, i) => <Button key={label} small plain selected={i === 0} onClick={() => {}}>{label}</Button>)}
	</Row>
</Scroll>
```

### A scroll box for each page

Put `<Scroll vertical cover main>` inside `<RouteCache>`, so each kept page has its own scroll box and keeps its own scroll position, and the root does not scroll. The layout gives its content slot `position: relative`, and the scroll box fills it.

```tsx
import { AppLayout, HorizontalTransition, PageLoader, RouteCache, Router, Scroll } from "shelving/ui";

<AppLayout nav={<StackBar />}>
	<HorizontalTransition>
		<RouteCache>
			<Scroll vertical cover main>
				<PageLoader>
					<Router routes={ROUTES} />
				</PageLoader>
			</Scroll>
		</RouteCache>
	</HorizontalTransition>
</AppLayout>;
```

### Use the top inset

A header with a background can go up behind the notch, so its colour reaches the top of the screen. Pull it up with a negative margin, and pad its content back down:

```css
.header {
	margin-top: calc(0px - var(--scroll-inset-top, 0px));
	padding-top: var(--scroll-inset-top, 0px);
}
```

Use this only on the first thing in the page. Other pages keep the empty space at the top.

### A chat

```tsx live
import { Card, Paragraph, Scroll } from "shelving/ui";

// The box starts at the newest message, at the bottom.
<div style={{ position: "relative", height: "20rem" }}>
	<Scroll vertical cover reverse>
		<div>
			{Array.from({ length: 20 }, (_, i) => (
				<Card key={i} padding="small" color={i % 2 ? "primary" : undefined}>
					<Paragraph>Message {i + 1}</Paragraph>
				</Card>
			))}
		</div>
	</Scroll>
</div>;
```

## Styling

Override these hooks at `:root`. The pull to refresh button is a `<Button>`, so the `--button-*` hooks style it (its shadow is `--button-shadow`, the same as every other button).

| Variable                 | Styles                                                                                                                    | Default                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `--scroll-focus-border`  | Outline when the box has keyboard focus                                                                                   | `var(--stroke-focus) solid var(--color-focus)` |
| `--scroll-inset-top`     | Space at the top of a `cover` box that the content scrolls under (layouts set it to the notch)                            | `0px`                                          |
| `--scroll-pull-progress` | How far the box is pulled, from 0 to 1 (the content's and the button's position). `<Scroll>` sets it while a person pulls | `0`                                            |

**Global tokens it reads** — `--stroke-focus`, `--stroke-normal`, `--color-focus` and `--duration-normal`.


## Signatures

```ts
Scroll({ children, main = false, onPull, ...props }: ScrollComponentProps): ReactElement
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `props` | `ScrollComponentProps` |  |
| `.main` | `boolean \| undefined` | Mark the main scroll area of the page: the root (`<html>`) stops scrolling while it shows, and it scrolls to the top on `scrollToTop()`, or to the bottom on `scrollToBottom()` when `reverse` (defaults to `false`). Optional. |
| `.onPull` | `(() => Promise<void> \| void) \| undefined` | Call this when a person pulls the box down from the top and lets go, for example to load the page again. A spinner shows until it settles, then a tick. Optional. |

## Returns

| Type | Description |
| --- | --- |
| `ReactElement` | A `<div>` element with the computed scroll class. |
