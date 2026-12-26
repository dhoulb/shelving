import { DeferredSequence } from "../../sequence/DeferredSequence.js";
import { createDeferred } from "../../util/async.js";
import { HOUR } from "../../util/constants.js";
import { BLACKHOLE } from "../../util/function.js";
import type { AbsolutePath } from "../../util/path.js";
import { getURL, type ImmutableURL, matchURLPrefix, type PossibleURL, requireURL } from "../../util/url.js";
import { waitForKeyboard } from "../util/keyboard.js";

/**
 * State that `NavigationSequence` saves on each browser history entry.
 *
 * @see https://shelving.cc/ui/NavigationEntryState
 */
export interface NavigationEntryState {
	/** Root path of the stack this page is in, or `null` for a floating page. */
	readonly stack: AbsolutePath | null;
	/** Position of this page in its stack, where `0` is the root. */
	readonly ordinal: number;
	/** Scope of the sequence that saved this entry (`NavigationSequence.scope`), or `undefined` for none. */
	readonly scope?: string | undefined;
	/** When this entry was last saved or last on screen, in ms since the epoch. */
	readonly time?: number | undefined;
}

/**
 * Direction of a move in a `NavigationEvent`: `"forward"` or `"back"`.
 *
 * @see https://shelving.cc/ui/NavigationDirection
 */
export type NavigationDirection = "forward" | "back";

/**
 * One change of page, published by `NavigationSequence`.
 * - A move (a link, a back button, the browser back and forward buttons) has a `direction`, so `<Navigation>` shows it inside a view transition of that type.
 * - A replace has no `direction`, so it shows at once with no transition.
 *
 * @see https://shelving.cc/ui/NavigationEvent
 */
export interface NavigationEvent {
	/** URL of the page. */
	readonly url: ImmutableURL;
	/** Root path of the stack the page is in, or `null` for a floating page. */
	readonly stack: AbsolutePath | null;
	/** Position of the page in its stack, where `0` is the root, or `undefined` without the Navigation API. */
	readonly ordinal: number | undefined;
	/** Direction of the move, or `undefined` for a replace or a change with no slide. */
	readonly direction?: NavigationDirection | undefined;
	/** Count of redirects so far (`NavigationSequence.redirect()`). When it changes, `<RouteCache>` mounts the current page again. */
	readonly redirects?: number | undefined;
}

/** One page in a stack: the entry that holds it, plus its saved state. */
interface _Page extends NavigationEntryState {
	readonly url: ImmutableURL;
	readonly path: AbsolutePath;
	readonly index: number;
	readonly key: string;
}

/** The parts of `Navigation` the store uses (so tests can pass a fake). */
type _Navigation = Pick<
	Navigation,
	"entries" | "currentEntry" | "traverseTo" | "updateCurrentEntry" | "addEventListener" | "removeEventListener"
>;

/**
 * Sequence of navigation events that drives browser history and keeps a stack of pages for each tab.
 *
 * - It is not a store: it holds no "current page" for the UI. Each change of page (a move, a replace, or the browser back and forward buttons) publishes one `NavigationEvent`, and `<Navigation>` keeps the page it shows in its own state.
 * - `url`, `stack` and `ordinal` say where the browser history is now. The page on screen can differ for a moment, for example during a swipe-back preview. To read the page on screen, read `Meta`.
 * - `publish()` sends an event by hand, for example to show the page below during a swipe-back.
 * - With the browser Navigation API, each history entry saves a `NavigationEntryState`, and each stack is read from `navigation.entries()` when it is needed. Nothing else is kept.
 * - A page outside the listed stacks is floating: its stack is `null`. The floating stack has no root page and no tab.
 * - In a listed stack, ordinal `0` is always the stack's root path.
 * - With a `scope`, it uses only the history entries saved with the same scope. Entries from another scope (for example another account, before a log out) are never part of a stack.
 * - After the app is away (hidden or closed) for longer than `expires`, the stacks start again: each tab opens at its root, and the page on screen stays as it is.
 * - Without the Navigation API (older browsers and server renders) there are no stacks: `stack` stays the starting stack, `history()` is empty, and `stack` arguments are ignored.
 * - Safari can lose its current entry after a swipe-back. From then on it works as if there is no Navigation API, so every link and swipe still moves. Then `stack` changes when you open the root of another stack.
 * - Owned by `<Navigation>`. Read it with `requireNavigation()`.
 *
 * @see https://shelving.cc/ui/NavigationSequence
 */
export class NavigationSequence extends DeferredSequence<NavigationEvent> {
	/** Root path of each stack, in tab order. With none, every page floats. */
	readonly stacks: readonly AbsolutePath[];

	/**
	 * Base URL of the app, used to resolve relative URLs and to work out paths.
	 *
	 * @see https://shelving.cc/ui/NavigationSequence/base
	 */
	readonly base: ImmutableURL | undefined;

	/** URL the browser history is on now. */
	private _url: ImmutableURL;
	/** Stack the browser history is on now. Without the Navigation API, it stays at the starting stack. */
	private _stack: AbsolutePath | null;
	private _redirects = 0;
	/** Callbacks waiting for `<Navigation>` to commit the next event. */
	private _waiting: (() => void)[] = [];

	/** The browser Navigation API when this was made, or `undefined` when it was not available. Read `_navigation` instead. */
	private readonly _api: _Navigation | undefined;
	/** Transition sent with the next navigation, and whether the browser animates it. */
	private _info: NavigationDirection | null | undefined = undefined;
	/** `true` while the store changes history itself, so it ignores the events that causes. */
	private _busy = false;

	/**
	 * Scope saved on each history entry, or `undefined` for none.
	 * - Only entries with the same scope are part of a stack. Entries from another scope are ignored, as if they had no saved state.
	 * - For example, give the signed-in account, so a tab never opens a page that the account before a log out saw.
	 *
	 * @see https://shelving.cc/ui/NavigationSequence/scope
	 */
	readonly scope: string | undefined;

	/**
	 * How long the app can be away (hidden or closed), in ms, before the stacks start again. Set it to `Infinity` to keep the stacks forever.
	 * - It is read when the app opens (`listen()`) and each time it comes back into view.
	 *
	 * @default HOUR
	 * @see https://shelving.cc/ui/NavigationSequence/expires
	 */
	expires = HOUR;

	/** Entries saved at or before this time are not part of a stack (see `expires`), or `0` before any restart. */
	private _since = 0;
	/** When the app was last hidden, or `undefined` while it shows. */
	private _hidden: number | undefined = undefined;

	/** Stack of the page the app opens at, when its history entry has no saved stack. */
	private readonly _start: AbsolutePath | null;

	constructor(
		url: PossibleURL = typeof window === "undefined" ? "/" : window.location.href,
		base?: PossibleURL,
		stack: AbsolutePath | null = null,
		scope?: string | undefined,
		...stacks: AbsolutePath[]
	) {
		super();
		this.base = getURL(base);
		this._url = requireURL(url, this.base, NavigationSequence);
		this.stacks = stacks;
		this.scope = scope;
		this._start = stack !== null && stacks.includes(stack) ? stack : null;
		this._api = _getNavigation();
		this._stack = this._navigation ? this._getState(this._navigation.currentEntry).stack : this._start;
	}

	/**
	 * The browser Navigation API, or `undefined` when it is not available, or has lost its current entry.
	 * - Safari loses it when a swipe goes back to an entry that is not in `navigation.entries()`. Then it publishes no more changes, and `updateCurrentEntry()` throws `InvalidStateError`.
	 */
	private get _navigation(): _Navigation | undefined {
		return this._api?.currentEntry ? this._api : undefined;
	}

	/**
	 * URL the browser history is on now.
	 *
	 * @see https://shelving.cc/ui/NavigationSequence/url
	 */
	get url(): ImmutableURL {
		return this._url;
	}

	/**
	 * Root path of the stack the browser history is on now, or `null` for a floating page.
	 *
	 * @see https://shelving.cc/ui/NavigationSequence/stack
	 */
	get stack(): AbsolutePath | null {
		return this._stack;
	}

	/**
	 * Where the browser history is now, as an event with no direction.
	 * - `<Navigation>` reads it for its first render, and again when it starts listening, to catch up on changes it missed.
	 *
	 * @see https://shelving.cc/ui/NavigationSequence/current
	 */
	current(): NavigationEvent {
		const navigation = this._navigation;
		return {
			url: this._url,
			stack: this._stack,
			ordinal: navigation ? this._getState(navigation.currentEntry).ordinal : undefined,
			redirects: this._redirects,
		};
	}

	/**
	 * Publish an event by hand, without changing history.
	 * - For example, a swipe-back publishes the page below with `direction: "back"`, so React runs its back transition, and the swipe scrubs it.
	 * - Then the real `back()` publishes the same page again, which `<Navigation>` skips, or the swipe publishes the current page again to cancel.
	 *
	 * @param event The event to publish.
	 * @returns A promise that resolves when `<Navigation>` has committed the event.
	 * @see https://shelving.cc/ui/NavigationSequence/publish
	 */
	publish(event: NavigationEvent): Promise<void> {
		const { promise, resolve } = createDeferred<void>();
		this._waiting.push(resolve);
		this.resolve(event);
		return promise;
	}

	/**
	 * Tell waiting `publish()` calls that `<Navigation>` has committed a page.
	 * - `<Navigation>` calls it after each commit.
	 *
	 * @see https://shelving.cc/ui/NavigationSequence/committed
	 */
	committed(): void {
		for (const resolve of this._waiting.splice(0)) resolve();
	}

	/**
	 * Path of the current URL relative to the app root (without its `?query`), or `undefined` if the URL is outside the app.
	 *
	 * @see https://shelving.cc/ui/NavigationSequence/path
	 */
	get path(): AbsolutePath | undefined {
		return this._getPath(this._url);
	}

	/**
	 * Start listening to the browser (back, forward and swipe).
	 * - Saves the current stack and ordinal on the current history entry, if it has none (or has one from another scope).
	 * - Starts the stacks again when the current entry was last on screen longer than `expires` ago, and again each time the app comes back into view after longer than that.
	 * - `<Navigation>` calls it once, when it mounts.
	 *
	 * @returns A function that stops listening.
	 * @see https://shelving.cc/ui/NavigationSequence/listen
	 */
	listen(): () => void {
		const navigation = this._navigation;
		if (!navigation) {
			if (typeof window === "undefined") return BLACKHOLE;
			const onPopState = () => this._change(window.location.href, null);
			window.addEventListener("popstate", onPopState);
			return () => window.removeEventListener("popstate", onPopState);
		}

		// Save the state of the entry the app opened at.
		const { currentEntry } = navigation;
		const saved = currentEntry?.getState();
		if (!this._isOwnState(saved)) this._touch();
		else if (_isExpired(saved.time, this.expires)) this._restart();

		// Record when the app goes away, and start the stacks again when it comes back after too long.
		const onVisibilityChange = () => {
			if (typeof document === "undefined") return;
			if (document.visibilityState === "hidden") {
				this._hidden = Date.now();
				this._touch();
			} else if (_isExpired(this._hidden, this.expires)) {
				this._hidden = undefined;
				this._restart();
			} else this._hidden = undefined;
		};
		const onPageHide = () => this._touch();

		const onNavigate = (e: NavigateEvent) => {
			const info = e.info;
			this._info = e.hasUAVisualTransition ? null : info === "forward" || info === "back" ? info : undefined;
		};
		const onChange = (e: NavigationCurrentEntryChangeEvent) => {
			if (this._busy) return;
			const entry = navigation.currentEntry;
			if (!entry?.url) return;
			// Another script replaced the entry with no state (for example `history.replaceState()`), so put the old state back.
			if (e.navigationType === "replace" && !_isEntryState(entry.getState())) {
				const from = e.from.getState();
				if (_isEntryState(from)) this._update(from);
			}
			const info = this._info;
			this._info = undefined;
			this._change(entry.url, info === undefined ? this._getDirection(e) : info, this._getState(entry).stack);
		};
		// Only `popstate` says that history moved after Safari has lost its current entry.
		const onPopState = () => {
			if (!this._navigation) this._change(window.location.href, null);
		};
		navigation.addEventListener("navigate", onNavigate);
		navigation.addEventListener("currententrychange", onChange);
		window.addEventListener("visibilitychange", onVisibilityChange, true);
		window.addEventListener("popstate", onPopState);
		window.addEventListener("pagehide", onPageHide);
		return () => {
			navigation.removeEventListener("navigate", onNavigate);
			navigation.removeEventListener("currententrychange", onChange);
			window.removeEventListener("visibilitychange", onVisibilityChange, true);
			window.removeEventListener("popstate", onPopState);
			window.removeEventListener("pagehide", onPageHide);
		};
	}

	/**
	 * Get the pages in a stack, root first, or every page in every stack.
	 * - Read from the browser history entries up to the current one.
	 * - A listed stack whose root entry is not in the history (a deep link, or the browser keeps a limited history) still starts with its root.
	 * - The floating stack (`null`) has no root, so it starts with its oldest page.
	 * - Without the Navigation API this is always empty.
	 *
	 * @param stack Root path of the stack, or `null` for the floating stack. Defaults to the current stack.
	 * @returns Paths relative to the app root, each with its `?query`.
	 * @example nav.history("/home") // ["/home", "/home/post/2"]
	 * @see https://shelving.cc/ui/NavigationSequence/history
	 */
	history(stack: AbsolutePath | null = this._stack): AbsolutePath[] {
		const pages = this._getPages(stack);
		const paths = pages.map(p => _getPathWithQuery(p));
		if (stack !== null && pages[0] && pages[0].ordinal > 0) paths.unshift(stack);
		return paths;
	}

	/**
	 * Go forward to a URL, as a link does.
	 * - The URL is the top page of `stack`: switch to that stack, at the same ordinal. This is a tab switch.
	 * - Else push the URL onto `stack`, one level deeper than its top page.
	 * - The URL you are already on: replace it instead.
	 * - A change of stack slides by tab order. Else it slides forward.
	 * - Lowers the on-screen keyboard first (see `_afterKeyboard()`).
	 *
	 * @param possible The destination URL, resolved against `base`.
	 * @param stack Root path of the stack to go to, or `null` for the floating stack. Defaults to the current stack.
	 * @throws RequiredError If `possible` cannot be resolved to a valid URL.
	 * @example nav.forward("/settings");
	 * @see https://shelving.cc/ui/NavigationSequence/forward
	 */
	forward(possible: PossibleURL, stack: AbsolutePath | null = this._stack): void {
		const url = requireURL(possible, this.base, this.forward);
		_afterKeyboard(() => this._forward(url, stack));
	}

	private _forward(url: ImmutableURL, stack: AbsolutePath | null): void {
		if (!this._navigation) {
			this._push(url, "forward");
			return;
		}
		const current = this._stack;
		if (stack === current && url.href === this._url.href) {
			this.replace(url);
			return;
		}
		const top = this._getPages(stack).at(-1);
		const ordinal = top ? (top.url.href === url.href ? top.ordinal : top.ordinal + 1) : this._getBottomOrdinal(url, stack);
		this._push(url, this._getOrder(current, stack) ?? "forward", { stack, ordinal });
	}

	/**
	 * Go back to a URL, as a back button does.
	 * - The URL is an earlier page in `stack`: go back to it. When it is the entry just before the current one, this goes back in the browser history. Else it pushes the URL again at that page's ordinal.
	 * - The URL is the root of `stack`: push it at ordinal 0.
	 * - Else push the URL in place of the top page of `stack`.
	 * - It works when the app was opened at the current page, so a back button always has somewhere to go.
	 * - If the browser refuses to go back with the Navigation API, it uses `history.back()`.
	 * - Lowers the on-screen keyboard first (see `_afterKeyboard()`).
	 *
	 * @param possible The destination URL, resolved against `base`.
	 * @param stack Root path of the stack to go back in, or `null` for the floating stack. Defaults to the current stack.
	 * @throws RequiredError If `possible` cannot be resolved to a valid URL.
	 * @example nav.back("/profile");
	 * @see https://shelving.cc/ui/NavigationSequence/back
	 */
	back(possible: PossibleURL, stack: AbsolutePath | null = this._stack): void {
		const url = requireURL(possible, this.base, this.back);
		_afterKeyboard(() => this._back(url, stack));
	}

	private _back(url: ImmutableURL, stack: AbsolutePath | null): void {
		const navigation = this._navigation;
		if (!navigation) {
			this._push(url, "back");
			return;
		}
		const current = this._stack;
		const pages = this._getPages(stack);
		const page = pages.slice(0, -1).findLast(p => p.url.href === url.href);
		if (page && stack === current && page.index === (navigation.currentEntry?.index ?? 0) - 1) {
			// Some browsers refuse `traverseTo()` in some frames (Safari throws `SecurityError` in a sandboxed iframe), so fall back to `history.back()`.
			const fallback = (e: unknown) => void (_isAbort(e) || window.history.back());
			try {
				const result = navigation.traverseTo(page.key, { info: this._getOrder(current, stack) ?? "back" });
				result.committed?.catch(fallback);
				result.finished?.catch(BLACKHOLE);
			} catch (e) {
				fallback(e);
			}
			return;
		}
		// The URL is an earlier page in the stack, else the root of the stack, else it takes the place of the top page.
		const ordinal = page ? page.ordinal : this._getPath(url) === stack ? 0 : (pages.at(-1)?.ordinal ?? this._getBottomOrdinal(url, stack));
		this._push(url, this._getOrder(current, stack) ?? "back", { stack, ordinal });
	}

	/**
	 * Replace the current URL, with no transition.
	 * - The page stays in the same stack, at the same ordinal, so a cached page stays mounted.
	 * - Use it for a page that knows its canonical URL, or for in-page tabs.
	 * - Pass a `stack` to move the page into that stack: at its root if the URL is the root, else on top of its pages. For example, a login page calls `replace("/home", "/home")`.
	 *
	 * @param possible The destination URL, resolved against `base`.
	 * @param stack Root path of the stack to move the page into, or `null` for the floating stack. Defaults to the current stack.
	 * @throws RequiredError If `possible` cannot be resolved to a valid URL.
	 * @example nav.replace("/login");
	 * @see https://shelving.cc/ui/NavigationSequence/replace
	 */
	replace(possible: PossibleURL, stack: AbsolutePath | null = this._stack): void {
		const url = requireURL(possible, this.base, this.replace);
		const saved = this._navigation?.currentEntry?.getState();
		let state = this._isOwnState(saved) ? saved : undefined;
		if (state && stack !== state.stack) {
			const top = this._getPages(stack)
				.filter(p => p.index !== this._navigation?.currentEntry?.index)
				.at(-1);
			state = { stack, ordinal: this._getPath(url) === stack ? 0 : top ? top.ordinal + 1 : this._getBottomOrdinal(url, stack) };
		}
		this._write(() => window.history.replaceState(null, "", url.href), state);
		this._change(url, null, state?.stack);
	}

	/**
	 * Go to a new page in place of the current one: it slides forward, and the current history entry changes to the new URL.
	 * - Use it after a form makes or deletes something, so back skips the form (for example `/squads/new` to the new squad).
	 * - The new page takes the place of the old one in the stack, but mounts fresh, so `<RouteCache>` slides it in. Back goes to the page before the old one.
	 * - Use `replace()` instead for the same page at another URL (a canonical URL, an in-page tab), so the page stays mounted.
	 * - Without the Navigation API it is the same as `replace()`.
	 *
	 * @param possible The destination URL, resolved against `base`.
	 * @throws RequiredError If `possible` cannot be resolved to a valid URL.
	 * @example nav.redirect(`/squad/${id}`);
	 * @see https://shelving.cc/ui/NavigationSequence/redirect
	 */
	redirect(possible: PossibleURL): void {
		const url = requireURL(possible, this.base, this.redirect);
		const saved = this._navigation?.currentEntry?.getState();
		if (this._isOwnState(saved)) {
			this._write(() => window.history.replaceState(null, "", url.href), saved);
			this._redirects++;
			this._change(url, "forward", saved.stack);
		} else {
			this.replace(url);
		}
	}

	/** Push a URL as a new history entry, with an optional state. */
	private _push(url: ImmutableURL, transition: NavigationDirection, state?: NavigationEntryState): void {
		this._write(() => window.history.pushState(null, "", url.href), state);
		this._change(url, this._navigation ? transition : null, state?.stack);
	}

	/** Change history and then save a state on the new entry, ignoring the events that causes. */
	private _write(write: () => void, state: NavigationEntryState | undefined): void {
		this._busy = true;
		try {
			write();
			if (state) this._update(state);
		} finally {
			this._busy = false;
		}
	}

	/** Save the current entry's state again, so its `time` is now. */
	private _touch(): void {
		const entry = this._navigation?.currentEntry;
		if (entry) this._update(this._getState(entry));
	}

	/** Start the stacks again: entries saved before now are not part of a stack, except the current one, which keeps its place. */
	private _restart(): void {
		const entry = this._navigation?.currentEntry;
		const state = entry ? this._getState(entry) : undefined;
		this._since = Date.now();
		if (state) this._update(state);
	}

	/** Save a state on the current entry, with this sequence's scope and the time now. */
	private _update({ stack, ordinal }: NavigationEntryState): void {
		const busy = this._busy;
		this._busy = true;
		try {
			// After a restart in the same ms, still count as newer than the restart.
			const time = Math.max(Date.now(), this._since + 1);
			const state: NavigationEntryState = { stack, ordinal, scope: this.scope, time };
			this._navigation?.updateCurrentEntry({ state });
		} finally {
			this._busy = busy;
		}
	}

	/** Record where history is now, and publish it as an event. */
	private _change(url: PossibleURL, direction: NavigationDirection | null, stack?: AbsolutePath | null): void {
		this._url = requireURL(url, this.base, this._change);
		if (stack !== undefined) this._stack = stack;
		else if (this._api && !this._navigation) this._stack = this.stacks.find(s => s === this.path) ?? this._stack;
		this.resolve({ ...this.current(), direction: direction ?? undefined });
	}

	/** Get the pages in a stack, root first: the newest entry in the stack, then the newest earlier entry at a lower ordinal, down to ordinal 0. */
	private _getPages(stack: AbsolutePath | null): _Page[] {
		const navigation = this._navigation;
		if (!navigation) return [];
		const entries = navigation.entries();
		const pages: _Page[] = [];
		let ordinal = Number.POSITIVE_INFINITY;
		const current = navigation.currentEntry?.index ?? -1;
		for (let i = current; i >= 0 && ordinal > 0; i--) {
			const entry = entries[i];
			// The current entry may not have its state saved yet (before `listen()`), so use its default.
			const state = i === current && entry ? this._getState(entry) : entry?.getState();
			if (!entry?.url || !this._isOwnState(state) || state.stack !== stack || state.ordinal >= ordinal) continue;
			const url = requireURL(entry.url, undefined, this._getPages);
			const path = this._getPath(url);
			if (!path) continue;
			ordinal = state.ordinal;
			pages.unshift({ ...state, url, path, index: entry.index, key: entry.key });
		}
		return pages;
	}

	/** Get the saved state of an entry, or for an entry with none of this scope (for example the page the app opened at), the starting stack at its bottom ordinal. */
	private _getState(entry: NavigationHistoryEntry | null): NavigationEntryState {
		const state = entry?.getState();
		if (this._isOwnState(state) && this._getStacks().includes(state.stack)) return state;
		const url = entry?.url ? requireURL(entry.url, undefined, this._getState) : undefined;
		return { stack: this._start, ordinal: url ? this._getBottomOrdinal(url, this._start) : 0 };
	}

	/** Is a value a `NavigationEntryState` saved with this sequence's scope, since the stacks last started again? */
	private _isOwnState(state: unknown): state is NavigationEntryState {
		return _isEntryState(state) && state.scope === this.scope && (this._since === 0 || (state.time ?? 0) > this._since);
	}

	/** Get the ordinal of a URL that is the first page of a stack: `0` for the stack's root path or for the floating stack, else `1` so the root stays below it. */
	private _getBottomOrdinal(url: ImmutableURL, stack: AbsolutePath | null): number {
		return stack === null || this._getPath(url) === stack ? 0 : 1;
	}

	/** Get every stack a page can be in: the listed stacks, plus the floating stack (`null`). */
	private _getStacks(): (AbsolutePath | null)[] {
		return [...this.stacks, null];
	}

	/** Get the path of a URL relative to the app root, or `undefined` if it is outside the app. */
	private _getPath(url: ImmutableURL): AbsolutePath | undefined {
		return matchURLPrefix(url, this.base ?? new URL("/", url));
	}

	/** Direction of a change the store did not make: tab order across stacks, else ordinal, else position. */
	private _getDirection(e: NavigationCurrentEntryChangeEvent): NavigationDirection | null {
		if (e.navigationType !== "traverse") return null;
		const from = this._getState(e.from);
		const to = this._getState(this._navigation?.currentEntry ?? null);
		const order = this._getOrder(from.stack, to.stack);
		if (order) return order;
		if (to.ordinal !== from.ordinal) return to.ordinal < from.ordinal ? "back" : "forward";
		return (this._navigation?.currentEntry?.index ?? 0) < e.from.index ? "back" : "forward";
	}

	/** Slide direction between two stacks by tab order, or `undefined` for the same stack. */
	private _getOrder(from: AbsolutePath | null, to: AbsolutePath | null): NavigationDirection | undefined {
		if (from === to || from === null || to === null) return;
		const a = this.stacks.indexOf(from);
		const b = this.stacks.indexOf(to);
		if (a < 0 || b < 0) return;
		return b > a ? "forward" : "back";
	}
}

/**
 * Lower the on-screen keyboard, then run `go`: at once when no keyboard is up, else when it is down (`waitForKeyboard()`).
 * - Every move waits here, before the history changes, for two reasons:
 *   - iOS Safari takes the snapshot for its own back swipe when the history changes. With the keyboard up, that snapshot keeps the keyboard's empty space.
 *   - A keyboard that closes during a page slide resizes the page in the middle of the slide, and the slide's snapshot is too short.
 */
function _afterKeyboard(go: () => void): void {
	const waiting = waitForKeyboard();
	if (waiting) void waiting.then(go);
	else go();
}

/** Get the browser Navigation API, or `undefined` if it is missing or unusable (for example in a sandboxed frame). */
function _getNavigation(): _Navigation | undefined {
	if (typeof navigation === "undefined" || typeof window === "undefined") return;
	if (!navigation.currentEntry) return;
	return navigation;
}

/** Get a page's path with its `?query`. */
function _getPathWithQuery({ path, url }: _Page): AbsolutePath {
	return `${path}${url.search}` as AbsolutePath;
}

/** Is a value a `NavigationEntryState`? */
function _isEntryState(state: unknown): state is NavigationEntryState {
	return (
		typeof state === "object" &&
		state !== null &&
		"stack" in state &&
		(typeof state.stack === "string" || state.stack === null) &&
		"ordinal" in state &&
		typeof state.ordinal === "number" &&
		(!("scope" in state) || state.scope === undefined || typeof state.scope === "string") &&
		(!("time" in state) || state.time === undefined || typeof state.time === "number")
	);
}

/** Is a time (in ms since the epoch) longer than `expires` ago? `undefined` is never expired. */
function _isExpired(time: number | undefined, expires: number): boolean {
	return time !== undefined && Date.now() - time > expires;
}

/** Is an error a navigation that was stopped by a newer one? That is not a failure, so it needs no fallback. */
function _isAbort(e: unknown): boolean {
	return e instanceof Error && e.name === "AbortError";
}
