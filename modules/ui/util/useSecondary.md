# useSecondary

Get a ref that calls a handler when a person right-clicks an element, or presses and holds it. Use it for the element's second action: open its menu in place of a "More" button, or edit its title. `<Button>`, `<Card>` and `<Clickable>` use it for their `onSecondary` prop, so a custom element that uses this hook works in the same way.

## Things to know

- A right click (or the keyboard's menu key) calls the handler at once. The browser's own menu does not show.
- A press that lasts `SECONDARY_DELAY` (500ms) calls the handler. A press that moves more than 10px (a scroll or a drag) does not count.
- The click that ends a long press is stopped, so the element's own `onClick` (a short tap) does not run as well.
- Nested elements: only the innermost element with a handler runs. A button with its own menu inside a card with a menu opens only the button's menu.
- While a handler is set, the element's text cannot be selected and iOS shows no link callout, so a long press does not select text or preview a link.
- With no handler, the ref does nothing, and the browser's menu shows as normal.
- The ref adds its own listeners to the element. If the element needs another ref too, join the two in one callback ref.

## Usage

```tsx
import { useSecondary } from "shelving/ui";

function Comment({ text, onOpen, onMenu }: CommentProps) {
	return (
		<div ref={useSecondary(onMenu)} onClick={onOpen}>
			{text}
		</div>
	);
}
```
