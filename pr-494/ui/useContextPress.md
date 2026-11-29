# useContextPress()

- Kind: function
- Import: `import { useContextPress } from "shelving/ui";`

Call `onContext` when a person right-clicks an element, or presses and holds it, so every element opens its menu the same way.
- Spread the result on the element: `<div {...useContextPress(open)}>`. `<Button>`, `<Card>` and `<Clickable>` do this for their `onContext` prop.
- A right click (or the keyboard's menu key) runs `onContext` at once, and the browser's own menu does not show.
- A press that lasts `CONTEXT_PRESS_DELAY` (500ms) runs `onContext`. A press that moves (a scroll or a drag) does not count.
- The click that ends a long press is stopped, so the element's `onClick` (a short tap) does not run as well.
- Nested elements: only the innermost element with an `onContext` runs.
- The returned `style` stops text selection and the iOS link callout. Merge it if the element has a `style` of its own.
- With no `onContext`, it returns no props, and the browser's menu shows as normal.

Call a handler when a person right-clicks an element, or presses and holds it. Use it to open a menu for the element, in place of a "More" button. `<Button>`, `<Card>` and `<Clickable>` use it for their `onContext` prop, so a custom component that uses this hook works in the same way.

## Things to know

- A right click (or the keyboard's menu key) calls the handler at once. The browser's own menu does not show.
- A press that lasts `CONTEXT_PRESS_DELAY` (500ms) calls the handler. A press that moves more than 10px (a scroll or a drag) does not count.
- The click that ends a long press is stopped, so the element's own `onClick` (a short tap) does not run as well.
- Nested elements: only the innermost element with a handler runs. A button with its own menu inside a card with a menu opens only the button's menu.
- The returned `style` stops text selection and the iOS link callout during a long press. If the element has a `style` of its own, merge the two.
- With no handler, the hook returns no props, and the browser's menu shows as normal.

## Usage

```tsx
import { useContextPress } from "shelving/ui";

function Comment({ text, onOpen, onMenu }: CommentProps) {
	const press = useContextPress(onMenu);
	return (
		<div {...press} onClick={onOpen}>
			{text}
		</div>
	);
}
```


## Signatures

```ts
useContextPress(onContext: ContextCallback | undefined): ContextPressProps
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `onContext` | `ContextCallback \| undefined` | The handler to call, or `undefined` for none. |

## Returns

| Type | Description |
| --- | --- |
| `ContextPressProps` | The props to spread on the element. |
