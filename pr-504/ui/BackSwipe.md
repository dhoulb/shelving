# BackSwipe

- Kind: component
- Import: `import { BackSwipe } from "shelving/ui";`

Swipe from the left edge of the screen to go back one page in the current stack, by scrubbing the normal back slide.

- It renders nothing. Put it inside `<Navigation>`, next to the pages.
- It shows the page behind with `NavigationSequence.preview()`, and `useSwipe()` scrubs the slide. The URL changes only when the swipe completes.
- On the bottom page of a stack, or on a floating page, it does nothing, so it never goes back into another tab.
- It ignores touches in a `<nav>` and in dialogs.

Swipe from the left edge of the screen to go back one page in the current stack, by scrubbing the normal back slide with the finger.

**Things to know:**

- It renders nothing. Put it inside `<Navigation>`, next to the pages.
- It is built on `useSwipe()` and `NavigationSequence.preview()`. When the swipe starts, `<Navigation>` shows the page behind in a back transition, and the finger scrubs it. The URL does not change yet.
- On release past about a third, or after a flick, the slide ends and the history goes back. The page already shows, so there is no second slide.
- A swipe that you do not finish plays the slide back. The URL never changes.
- On the bottom page of a stack, or on a floating page, it does nothing, so it never goes back into another tab.
- It ignores touches in a `<nav>` and in dialogs.
- Browsers and web apps on iOS have their own edge swipe. Render `<BackSwipe>` only where the app owns the gesture, for example in a native wrapper. Add `<ForwardSwipe>` for the other edge.

## Usage

```tsx
import { BackSwipe, Navigation, RouteCache, Router } from "shelving/ui";

<Navigation>
	<BackSwipe />
	<RouteCache>
		<Router routes={ROUTES} />
	</RouteCache>
</Navigation>;
```


## Signatures

```ts
BackSwipe(): null
```

## Returns

| Type | Description |
| --- | --- |
| `null` |  |
