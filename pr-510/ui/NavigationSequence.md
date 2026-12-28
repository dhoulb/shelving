# NavigationSequence

- Kind: class
- Import: `import { NavigationSequence } from "shelving/ui";`
- Extends: `DeferredSequence<NavigationEvent>`

Sequence of navigation events that drives browser history and keeps a stack of pages for each tab.

- It is not a store: it holds no "current page" for the UI. Each change of page (a move, a replace, or the browser back and forward buttons) publishes one `NavigationEvent`, and `<Navigation>` keeps the page it shows in its own state.
- `url`, `stack` and `ordinal` say where the browser history is now. The page on screen can differ for a moment, for example during a swipe preview. To read the page on screen, read `Meta`.
- Each history entry saves a `NavigationEntryState` in `history.state`, with every stack as it was at that entry. So the stacks come back after a reload, also when iOS drops the page from memory.
- A page outside the listed stacks is floating: its stack is `null`. The floating stack has no root page and no tab.
- In a listed stack, ordinal `0` is always the stack's root path.
- With a `scope`, it uses only the state saved with the same scope. The stacks of another scope (for example another account, before a log out) are never used.
- After the app is away (hidden or closed) for longer than `expires`, each other tab starts again at its root. The current stack stays as it is.
- A server render has no stacks: `ordinal` is `undefined` and `history()` is empty.
- Owned by `<Navigation>`. Read it with `requireNavigation()`.

The sequence of navigation events that drives browser history and keeps one stack of pages for each tab. It is not a store: it holds no "current page" for the UI. Each change of page publishes one `NavigationEvent`, and `<Navigation>` keeps the page it shows in its own state. `<Navigation>` owns it. Read it with `requireNavigation()`, and do not make your own.

**Things to know:**

- Each change of page (a link, a back button, a replace, or the browser back and forward buttons) publishes one `NavigationEvent`: `{ url, stack, ordinal, direction }`.
- A move has a `direction` (`"forward"` or `"back"`), so `<Navigation>` shows it in a view transition of that type. A replace has no `direction`, so it shows at once.
- To read the page on screen, read `Meta` (`requireMeta()` or `requireMetaURL()`), not the sequence. The two can differ for a moment, for example during a swipe-back.
- `NavigationSequence.url`, `NavigationSequence.stack` and `NavigationSequence.path` say where the browser history is now. `NavigationSequence.current()` returns the same as an event with no direction.
- `NavigationSequence.stacks` is the root path of each stack, in tab order, from the `stacks` prop on `<Navigation>`. `/` is a normal stack root, like any other path.
- A page that is not in a listed stack is **floating**: its stack is `null`. See [Floating pages](#floating-pages).
- In a listed stack, ordinal `0` is always the stack's root path. A deeper page always has the root below it.
- `NavigationSequence.history()` returns the pages in the current stack (or a given stack), root first.
- `NavigationSequence.preview()` shows the page behind (or the page just ahead) before the history moves, for a swipe. End it with `commit()` or `cancel()`.
- Events sent in the same microtask merge: only the last one is shown.
- All URLs resolve against the sequence's `base`. Each method also takes a full same-origin URL.
- The stacks come back after a reload, also when iOS drops the page from memory.
- In a server render there are no stacks: `history()` returns `[]` and `ordinal` is `undefined`.

## Methods

| Method                  | What it does                                                                                                                                                                                                                                                                                                                | Slide                                 |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `forward(href, stack?)` | Opens `href` as a new page on top of the stack. If `href` is the top page of another stack, it switches to that stack (a tab switch). If `href` is the current URL, it is a replace.                                                                                                                                        | Forward. Across stacks, by tab order. |
| `back(href, stack?)`    | Goes back to `href`. If `href` is in the stack, the stack goes back to it, and the pages above it leave the stack. If `href` is the root of the stack, the stack goes to its root. Otherwise `href` takes the place of the top page of the stack. If the browser does not move, it pushes `href` instead. | Back                                  |
| `replace(href, stack?)` | Changes the URL of the current page. The stack, the ordinal and the mounted page stay the same. No new history entry. With another `stack`, the page moves into that stack: at its root if `href` is the root, else on top of its pages.                                                                                    | None                                  |
| `redirect(href)`        | Opens `href` as a new page in place of the current one: same place in the stack, no new history entry, so back skips the old page. The new page mounts fresh and slides in. Use it after a form makes or deletes something.                                                                                                 | Forward                               |
| `history(stack?)`       | Returns the pages in `stack`, root first.                                                                                                                                                                                                                                                                                   | —                                     |
| `current()`             | Returns where the browser history is now, as an event with no direction.                                                                                                                                                                                                                                                    | —                                     |
| `preview(direction)` | Shows the page `"back"` or `"forward"` in the stack, with its slide, and does not change the URL. Returns a `NavigationPreview` to `commit()` or `cancel()`, or `undefined` when there is no page that way. | The `direction` |

`stack` defaults to the current stack. Pass `null` to name the floating stack.

## Floating pages

A page changes stack only when you say so: with a `<StackButton>`, or with a `stack` argument to `forward()`, `back()` or `replace()`. Links never change stack. The page the app opens at starts in the `stack` set on `<Navigation>` (or the surrounding `<Meta>`), else it **floats**: its stack is `null`. For example: a deep link into the app, a fresh open of `/post/9`, or a login page.

- The floating stack is outside every tab. It has no root page and no `<StackButton>`, so no stack button is selected on a floating page.
- Links from a floating page push deeper in the floating stack, even a link to a stack root.
- To leave the floating stack, tap a `<StackButton>`, or name the stack. To move a page back into it, pass `null` as the `stack`.
- `<RouteCache>` drops floating pages like any other older page past `maxCached`, once you leave the floating stack.
- With no `stacks`, every page floats.

## Opening the app

- To select a tab when the app starts, set `stack` on `<Navigation>`. The app decides which stack the opening URL belongs to. After a reload, each history entry keeps the stacks it had.
- A deep page the app opens at, in a listed stack, starts at ordinal 1, so the stack root is its parent. A `<StackButton>` or a back gesture then goes to the root. A stack root starts at ordinal 0.
- A `stack` that is not in `stacks` is ignored: the page floats.

For example, a login page sends the user home after they log in, and names the Home stack:

```tsx
const nav = requireNavigation();
nav.replace("/home", "/home");
```

## How stacks work

The sequence saves a small state in `history.state` on each browser history entry: the pages in every stack, as they were at that entry, and the `stack` that the entry is in. See `NavigationEntryState`. The place of a page in its stack is its `ordinal` (`0` is the root).

Each move reads the lists of the current entry, changes them, and saves them on the new entry. So wherever the browser lands (a swipe, its back button), that entry says which pages are below it. The other stacks stay as they are now. After a reload, the entry brings every stack back.

When you go back in one stack while another stack's pages are after it in the history, the sequence cannot go back in the browser. It pushes a new entry for the page you went back to, and takes the pages above it out of the stack.

For example, with tabs `/home` and `/profile`:

| Step                | New history entry          | Home stack              | Profile stack |
| ------------------- | -------------------------- | ----------------------- | ------------- |
| Start at `/home`    | `/home` (ordinal 0)        | `/home`                 | —             |
| Open a post         | `/home/post/1` (ordinal 1) | `/home`, `/home/post/1` | —             |
| Tap the Profile tab | `/profile` (ordinal 0)     | `/home`, `/home/post/1` | `/profile`    |
| Tap the Home tab    | `/home/post/1` (ordinal 1) | `/home`, `/home/post/1` | `/profile`    |
| Tap the back button | `/home` (ordinal 0)        | `/home`                 | `/profile`    |

When the page you go back to is the entry just before the current one, `back()` goes back in the browser history and pushes nothing.

The browser back and forward buttons walk the history entries one at a time, as usual. Each entry holds the pages of its own stack, so the stacks are always right and the slide goes the right way.

### Limits

- **Lost state.** Safari can lose `history.state` when it opens again with an old tab. Then the page on screen starts a new list, with its root below it.
- **The page ahead** (the page you just left by going back) is in memory only. After a reload, `preview("forward")` finds nothing. The browser's own forward button still works.
- **Many changes.** Safari refuses more than 100 history changes in 10 seconds. Do not call `replace()` on each key press.

## Usage

```tsx
import { Button, requireNavigation } from "shelving/ui";

function LogoutButton() {
	const nav = requireNavigation();
	return <Button onClick={() => nav.replace("/login")}>Log out</Button>;
}
```

Read the current stack in a component from `Meta`:

```tsx
import { requireMeta } from "shelving/ui";

function TabTitle() {
	const { stack } = requireMeta();
	return <h1>{stack === "/profile" ? "Profile" : "Home"}</h1>;
}
```

Show the page behind before you go back to it. `<BackSwipe>` does this for you:

```tsx
const nav = requireNavigation();
const preview = nav.preview("back"); // Slides to the page behind. The URL does not change.
preview?.commit(); // Go back for real. The page already shows, so there is no second slide.
// Or: await preview?.cancel(); // Show the old page again.
```

List the pages in a stack (for example, for breadcrumbs):

```tsx
const nav = requireNavigation();
nav.history("/home"); // ["/home", "/home/post/1", "/home/post/1/comments"]
```

Make a sequence by hand only in tests:

```tsx
import { NavigationSequence } from "shelving/ui";

// URL, root, starting stack, scope (or `undefined`), then the stacks in tab order.
const nav = new NavigationSequence("https://example.com/home", "https://example.com/", "/home", undefined, "/home", "/profile");
nav.forward("/home/post/1");
```


## Signatures

```ts
new NavigationSequence(url: PossibleURL = typeof window === "undefined" ? "/" : window.location.href, base?: PossibleURL, stack: AbsolutePath | null = null, scope?: string | undefined, ...stacks: AbsolutePath[])
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `url` | `PossibleURL` | Defaults to `typeof window === "undefined" ? "/" : window.location.href`. |
| `base` | `PossibleURL` | Optional. |
| `stack` | `AbsolutePath \| null` | Defaults to `null`. |
| `scope` | `string \| undefined` | Optional. |
| `stacks` | `AbsolutePath[]` |  |

## Returns

| Type | Description |
| --- | --- |
| `NavigationSequence` |  |

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `stacks` | `readonly AbsolutePath[]` | Root path of each stack, in tab order. With none, every page floats. Read only. |
| `base` | `ImmutableURL \| undefined` | Base URL of the app, used to resolve relative URLs and to work out paths. Read only. |
| `scope` | `string \| undefined` | Scope saved on each history entry, or `undefined` for none. - State saved with another scope is ignored, as if the entry had none. - For example, give the signed-in account, so a tab never opens a page that the account before a log out saw. Read only. |
| `expires` | `unknown` | How long the app can be away (hidden or closed), in ms, before each other tab starts again at its root. Set it to `Infinity` to keep the stacks forever. - It is read when the app opens (`listen()`) and each time it comes back into view. Defaults to `HOUR`. |
| `url` | `ImmutableURL` | URL the browser history is on now. Read only. |
| `stack` | `AbsolutePath \| null` | Root path of the stack the browser history is on now, or `null` for a floating page. Read only. |
| `path` | `AbsolutePath \| undefined` | Path of the current URL relative to the app root (without its `?query`), or `undefined` if the URL is outside the app. Read only. |

## Methods

- [NavigationSequence.current()](NavigationSequence/current.md): Where the browser history is now, as an event with no direction.
- [NavigationSequence.committed()](NavigationSequence/committed.md): Tell a waiting preview that <Navigation> has committed a page.
- [NavigationSequence.listen()](NavigationSequence/listen.md): Start listening to the browser (back, forward and swipe).
- [NavigationSequence.history()](NavigationSequence/history.md): Get the pages in a stack, root first.
- [NavigationSequence.forward()](NavigationSequence/forward.md): Go forward to a URL, as a link does.
- [NavigationSequence.back()](NavigationSequence/back.md): Go back to a URL, as a back button does.
- [NavigationSequence.replace()](NavigationSequence/replace.md): Replace the current URL, with no transition.
- [NavigationSequence.redirect()](NavigationSequence/redirect.md): Go to a new page in place of the current one: it slides forward, and the current history entry changes to the new URL.
- [NavigationSequence.preview()](NavigationSequence/preview.md): Show the page behind (or ahead of) the current one, before the browser history moves. For example, a swipe shows the page below and scrubs its slide.
