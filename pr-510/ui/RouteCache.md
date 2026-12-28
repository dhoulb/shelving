# RouteCache

- Kind: component
- Import: `import { RouteCache } from "shelving/ui";`

Keep-alive page cache for the pages in the navigation stacks, which also slides the pages when they change.

- Each page slides as one piece: in from the right on a `"forward"` move, in from the left on a `"back"` move (`<HorizontalTransition>`). Any other change (a replace, data that loads) does not slide it.
- A part of a page that stays still while the pages slide, for example a tab bar that both pages have, is a named `<Transition name>`. Every other part slides with its page.
- Put a `<Scroll vertical cover>` inside each page, so each kept page scrolls in its own box.
- Keeps each page mounted but hidden (with React's `<Activity>`), so going back to a page, or switching back to a tab, shows it exactly as you left it.
- Each page is keyed by the `stack` and `ordinal` in `Meta`, not by its URL. So `NavigationSequence.replace()` (a canonical URL, an in-page tab) keeps the same page mounted, and the same URL open in two tabs is two separate pages.
- When you arrive at a cached position from another page with a different URL (back to the stack, then forward to another page), the old page there is dropped and a new one mounts, at the top. Only a URL change on the page you are already on (a replace) keeps it.
- When you arrive at a page, it also renders the page behind it (hidden), if that page is not kept already. So a swipe or a back button never waits for the page to build. A hidden page loads its data, but runs no effects until it shows.
- It never drops the current page, the page behind it, the page just ahead of it (the one you left by going back), or the last page you saw in each listed stack. So an accidental back never loses what you typed.
- Past `maxCached` it drops older pages: first the page the most steps back in its own stack, then the one you saw longest ago.
- Each kept page is frozen under its own `<MetaContext>`, so the same `children` element renders a different page for each URL, and a hidden page never re-renders for another page's URL.
- `<Activity mode="hidden">` keeps a hidden page's state but unmounts its effects, so its subscriptions and timers pause and resume as it is hidden and shown.
- With no `ordinal` in `Meta` (a server render), or with `maxCached` of `0`, it renders the current page directly with no cache.

Focus:
- The page you leave is hidden, so the element that had focus (often the link you clicked) is lost, and focus falls to `<body>`. So after each move to another page, the cache moves focus into the new page. A screen reader then reads the new page, and the keyboard starts there.
- After a back, focus goes back to the element that had focus when you left the page, if it is still there and visible.
- A text field, `<select>` or `contenteditable` element never gets focus back, so the on-screen keyboard does not open during the slide. Focus goes to the `<h1>` instead.
- After a forward, a tab switch or a redirect, focus goes to the page's first visible `<h1>`. The `<h1>` gets `tabindex="-1"`, so it can take focus.
- If the page has no `<h1>` yet (for example an inner `<Loader>` still shows its fallback), the cache waits up to 10 seconds for one. It stops waiting when anything takes focus, or on a tap or click.
- A preview (for example a swipe) moves focus when it shows the page. A cancelled preview gives focus back to the element that had it.
- Focus uses `preventScroll`, so each page keeps its scroll position.
- Focus does not move on the first page, on a replace, on a change of the `#hash` only, or when the new page took focus itself (for example an `autoFocus` input).
- A page with no `<h1>` keeps focus where it is.
- With no cache, focus does not move.

A keep-alive cache for the pages in the navigation stacks. Put it in a layout's content slot, around a `<Scroll vertical cover>` box. It keeps each page in the stacks mounted but hidden (with React's [`<Activity>`](https://react.dev/reference/react/Activity)), so when you go back to a page, or switch back to a tab, the page is exactly as you left it: scroll position, toggles, searches, form input and focus.

Layouts do not include a cache. The app composes it, so it can also choose the transition, or leave the cache out.

**Things to know:**

- Each page is keyed by the `stack` and `ordinal` in `Meta`, not by its URL. See `NavigationSequence` for how stacks work.
- **The page behind is ready.** When you arrive at a page, the cache also renders the page behind it, hidden, if it is not kept already (for example after a reload, or on a deep link). So a swipe or a back button never waits. A hidden page loads its data, but runs no effects until it shows.
- **Pages it never drops:** the current page, the page behind it, the page just ahead of it (the one you left by going back), and the last page you saw in each listed stack. So an accidental back never loses what you typed.
- **Pages it drops first:** past `maxCached`, the page the most steps back in its own stack, then the page you saw longest ago. A page more than two steps ahead is always dropped.
- `NavigationSequence.replace()` and `className="replace"` links keep the same page mounted. A replace to another URL for the same component (for example from `/post/1` to `/post/2`) keeps its state. To reset the state, wrap the page content in an element with a `key`, for example `<Fragment key={id}>`.
- `NavigationSequence.redirect()` (a new page in place of the current one, for example after a form makes something) drops the old page, and the new page mounts fresh and slides in.
- The same URL open in two stacks is two separate pages.
- When you go back and then forward to a different URL at the same place in a stack, the old page there is dropped, and the new page mounts fresh, at the top.
- A form that makes something stays in the cache with its input. Clear it after a successful submit, so it is empty the next time you see it (see the example below).
- Each kept page is frozen under its own `<Meta>`, so a hidden page never re-renders for another page's URL.
- `<Activity mode="hidden">` keeps a hidden page's state but unmounts its effects, so subscriptions, observers (for example infinite scroll) and timers pause and resume as the page is hidden and shown.
- **Each page slides as one piece.** The cache wraps each kept page in its own `<HorizontalTransition default="none">`, so a page slides in and out on a `"forward"` or `"back"` page change, and does not move for any other change. Do not put another page transition around the cache.
- **Parts that stay are named.** A part that must not slide with its page (a header that two pages share, a tab bar) goes in `<Transition name="…">`. Two pages with the same name morph from one to the other and the part stays still. A part with a name that only one page has slides with its page. Nothing stays still by accident.
- **Nesting:** layout, then `<PageLoader>`, then `<RouteCache>`, then `<Scroll vertical cover>`, then `<Router>`. See the usage below.
- **No `<Suspense>` at the root of a page.** Keep `<PageLoader>` **above** the cache. A page change waits in its transition until the new page is ready, and `<Navigation>` shows a progress bar while it waits. A `<Suspense>` at the root of a page shows its fallback instead, so the page slides in as a spinner and changes again when it loads. Inner `<Loader>` boundaries for parts of a page are fine.
- The scroll box goes **inside** the cache, so each kept page has its own scroll box and keeps its own scroll position. A scroll box outside the cache is shared by every page, so pages lose their scroll.
- Keep the layout **outside** the cache. Chrome in the layout (a sidebar, a tab bar) then has one copy, keeps its own state, and plays its own CSS transitions. Chrome inside the cache gets one copy per kept page.
- With no `ordinal` in `Meta` (a server render), or with `maxCached={0}`, there is no cache: the current page renders directly and unmounts when you leave it.

**Focus:**

- The page you leave is hidden, so the element that had focus (often the link you clicked) is lost. So after each move to another page, the cache moves focus into the new page. A screen reader then reads the new page, and the keyboard starts there.
- After a back, focus goes back to the element that had focus when you left the page, if it is still there and visible. For example, the sidebar link you clicked.
- A text field, `<select>` or `contenteditable` element never gets focus back, so the on-screen keyboard does not open during the slide. Focus goes to the `<h1>` instead. Checkboxes, radios and buttons do get focus back.
- After a forward, a tab switch or a `NavigationSequence.redirect()`, focus goes to the page's first visible `<h1>`. Use `<Title>` for the page title, so each page has one. The `<h1>` gets `tabindex="-1"`, so it can take focus. It shows a focus ring only for `:focus-visible`.
- If the page has no `<h1>` yet (for example an inner `<Loader>` still shows its fallback while its data loads), the cache waits up to 10 seconds for one. It stops waiting when anything takes focus (for example the user or the page itself), or on a tap or click.
- A swipe (`<BackSwipe>`, `<ForwardSwipe>`) moves focus when it shows the page, like a back or forward. A cancelled swipe gives focus back to the element that had it.
- Focus uses `preventScroll`, so each page keeps its scroll position.
- Focus does not move on the first page, on a replace, on a change of the `#hash` only, or when the new page took focus itself. So an `autoFocus` input in the new page keeps focus.
- A page with no `<h1>` keeps focus where it is.
- With no cache, focus does not move.

## Usage

```tsx
import { AppLayout, PageLoader, RouteCache, Router, Scroll } from "shelving/ui";

<AppLayout nav={<StackBar />}>
	<PageLoader>
		<RouteCache>
			<Scroll vertical cover>
				<Router routes={ROUTES} />
			</Scroll>
		</RouteCache>
	</PageLoader>
</AppLayout>;
```

Keep fewer pages:

```tsx
<RouteCache maxCached={5}>
	<Scroll vertical cover>
		<Router routes={ROUTES} />
	</Scroll>
</RouteCache>;
```

Clear a create form after it saves. Change the `key` of the `<Form>`, so it mounts again with no input:

```tsx
import { useState } from "react";
import { Form, requireNavigation } from "shelving/ui";

function NewPostPage() {
	const nav = requireNavigation();
	const [formKey, setFormKey] = useState(0);
	return (
		<Form
			key={formKey}
			schema={POST_SCHEMA}
			onSubmit={async data => {
				const id = await createPost(data);
				setFormKey(k => k + 1);
				nav.forward(`/post/${id}`);
			}}
		/>
	);
}
```

For a plain HTML `<form>`, call `form.reset()` after the submit.


## Signatures

```ts
RouteCache({ maxCached = 10, children }: RouteCacheProps): ReactNode
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `props` | `RouteCacheProps` |  |
| `.maxCached` | `number \| undefined` | Number of pages to keep mounted (but hidden), so the whole state of each one (scroll position, toggles, searches, form input, focus) is still there when you come back to it. - The current page, the page on each side of it, and the last page you saw in each listed stack are never dropped, even past the limit. - Set to `0` (or less) to turn the cache off and unmount each page as you leave it. Read only. Defaults to `10`. |
| `.children` | `ReactNode` | The content to render for the current page and keep alive (hidden) for the other pages in the stacks. Read only. |

## Returns

| Type | Description |
| --- | --- |
| `ReactNode` |  |
