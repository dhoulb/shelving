# RouteCache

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
