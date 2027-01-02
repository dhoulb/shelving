# ForwardSwipe

- Kind: component
- Import: `import { ForwardSwipe } from "shelving/ui";`

Swipe from the right edge of the screen to return to the page you just left by going back, by scrubbing the normal forward slide.

- It renders nothing. Put it inside `<Navigation>`, next to `<BackSwipe>`.
- `<RouteCache>` keeps that page, so it shows as you left it, with anything you typed.
- It works only while the page is in memory. After a reload, or after a move to another page, it does nothing.
- It ignores touches in a `<nav>` and in dialogs.

Swipe from the right edge of the screen to return to the page you just left by going back, by scrubbing the normal forward slide with the finger. It is the mirror of `<BackSwipe>`.

**Things to know:**

- It renders nothing. Put it inside `<Navigation>`, next to `<BackSwipe>`.
- `<RouteCache>` keeps the page just ahead, so it shows as you left it, with anything you typed.
- It goes one page forward only. The page ahead is in memory only: after a reload, or after you open another page or tab, the swipe does nothing.
- It ignores touches in a `<nav>` and in dialogs.
- Render it only where the app owns the gesture, for example in an iPhone app. On Android, a swipe from each edge means back, so do not render it there.

## Usage

```tsx
import { BackSwipe, ForwardSwipe, Navigation, RouteCache, Router } from "shelving/ui";

<Navigation>
	<BackSwipe />
	<ForwardSwipe />
	<RouteCache>
		<Router routes={ROUTES} />
	</RouteCache>
</Navigation>;
```


## Signatures

```ts
ForwardSwipe(): null
```

## Returns

| Type | Description |
| --- | --- |
| `null` |  |
