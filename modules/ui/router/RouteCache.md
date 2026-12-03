# RouteCache

A keep-alive cache for the pages in the navigation stacks. Put it in a layout's content slot, around a `<Scroll vertical cover>` box. It keeps each page in the stacks mounted but hidden (with React's [`<Activity>`](https://react.dev/reference/react/Activity)), so when you go back to a page, or switch back to a tab, the page is exactly as you left it: scroll position, toggles, searches, form input and focus.

Layouts do not include a cache. The app composes it, so it can also choose the transition, or leave the cache out.

**Things to know:**

- Each page is keyed by the `stack` and `ordinal` in `Meta`, not by its URL. See `NavigationSequence` for how stacks work.
- It knows nothing about history. It drops pages only when it has more than `maxCached`: first the pages deeper than the current page in its stack (pages you went back from), then the least recently used.
- So after a back, the forward button shows the page as you left it, while the cache has room.
- The current page, the root page of each listed stack, and the last page you saw in each listed stack are never dropped. So each tab always shows the page you left, and always has its root below. Floating pages get no such protection.
- Keep `maxCached` at `2` or more, so a swipe-back can show the page below and still keep the page you are leaving.
- When the current page is deeper than its stack's root and the root page is not cached (for example after a deep link), the cache renders the root page hidden, so a swipe-back can show it. A hidden page runs no effects until it is shown.
- `NavigationSequence.replace()` and `className="replace"` links keep the same page mounted. A replace to another URL for the same component (for example from `/post/1` to `/post/2`) keeps its state. To reset the state, wrap the page content in an element with a `key`, for example `<Fragment key={id}>`.
- The same URL open in two stacks is two separate pages.
- When you go back and then forward to a different URL at the same place in a stack, the old page there is dropped, and the new page mounts fresh, at the top.
- A form that makes something stays in the cache with its input. Clear it after a successful submit, so it is empty the next time you see it (see the example below).
- Each kept page is frozen under its own `<Meta>`, so a hidden page never re-renders for another page's URL.
- `<Activity mode="hidden">` keeps a hidden page's state but unmounts its effects, so subscriptions, observers (for example infinite scroll) and timers pause and resume as the page is hidden and shown.
- **Nesting:** layout, then transition, then `<RouteCache>`, then `<Scroll vertical cover>`, then `<PageLoader>`, then `<Router>`. See the usage below.
- The scroll box goes **inside** the cache, so each kept page has its own scroll box and keeps its own scroll position. A scroll box outside the cache is shared by every page, so pages lose their scroll.
- Put a page `<Transition>` **around** the `<RouteCache>`, not inside it. Safari (iOS 18) loses the exit animation when each page has its own `<ViewTransition>`.
- Keep the layout **outside** the cache. Chrome in the layout (a sidebar, a tab bar) then has one copy, keeps its own state, and plays its own CSS transitions. Chrome inside the cache gets one copy per kept page.
- With no `ordinal` in `Meta` (no browser Navigation API, or a server render), or with `maxCached={0}`, there is no cache: the current page renders directly and unmounts when you leave it.

**Focus:**

- The page you leave is hidden, so the element that had focus (often the link you clicked) is lost. So after each move to another page, the cache moves focus into the new page. A screen reader then reads the new page, and the keyboard starts there.
- After a back, focus goes back to the element that had focus when you left the page, if it is still there and visible. For example, the sidebar link you clicked.
- After a forward or a tab switch, focus goes to the page's first visible `<h1>`. Use `<Title>` for the page title, so each page has one. The `<h1>` gets `tabindex="-1"`, so it can take focus. It shows a focus ring only for `:focus-visible`.
- If the page has no `<h1>` yet (for example it still shows a `<Suspense>` fallback while its data loads), the cache waits up to 10 seconds for one. It stops waiting when anything takes focus, for example the user or the page itself.
- Focus uses `preventScroll`, so each page keeps its scroll position.
- Focus does not move on the first page, on a replace, on a change of the `#hash` only, or when the new page took focus itself. So an `autoFocus` input in the new page keeps focus.
- A page with no `<h1>` keeps focus where it is.
- With no cache, focus does not move.

## Usage

```tsx
import { AppLayout, HorizontalTransition, PageLoader, RouteCache, Router, Scroll } from "shelving/ui";

<AppLayout nav={<StackBar />}>
	<HorizontalTransition default="none">
		<RouteCache>
			<Scroll vertical cover>
				<PageLoader>
					<Router routes={ROUTES} />
				</PageLoader>
			</Scroll>
		</RouteCache>
	</HorizontalTransition>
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
