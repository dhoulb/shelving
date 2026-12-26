import { DeferredSequence } from "../../sequence/DeferredSequence.js";
import { createDeferred } from "../../util/async.js";
import { HOUR } from "../../util/constants.js";
import type { AbsolutePath } from "../../util/path.js";
import { getURL, type ImmutableURL, matchURLPrefix, type PossibleURL, requireURL } from "../../util/url.js";
import { waitForKeyboard } from "../util/keyboard.js";

/**
 * State that `NavigationSequence` saves in `history.state` on each browser history entry.
 * - Each entry holds every stack as it was at that entry. So wherever the browser lands (a swipe, a reload), the entry brings its own stacks with it.
 *
 * @see https://shelving.cc/ui/NavigationEntryState
 */
export interface NavigationEntryState {
	/** Root path of the stack this page is in, or `null` for a floating page. */
	readonly stack: AbsolutePath | null;
	/**
	 * Pages in each stack, root first, by the root path of the stack (`""` for the floating stack).
	 * - Each page is a path relative to the app root, with its `?query`. Its ordinal is its place in the array.
	 * - This page is the last one in its own stack.
	 */
	readonly stacks: { readonly [stack: string]: readonly AbsolutePath[] };
	/** Place of this entry in the browser history. A lower position is further back. */
	readonly position: number;
	/** Is the entry just before this one the page below this one in its stack? Then a back button can go back in the browser history. */
	readonly below: boolean;
	/** Scope of the sequence that saved this entry (`NavigationSequence.scope`), or `undefined` for none. */
	readonly scope?: string | undefined;
	/** When this entry was last saved, in ms since the epoch. It is saved again each time the app is hidden or closed. */
	readonly time: number;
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
	/** Position of the page in its stack, where `0` is the root, or `undefined` in a server render. */
	readonly ordinal: number | undefined;
	/** Direction of the move, or `undefined` for a replace or a change with no slide. */
	readonly direction?: NavigationDirection | undefined;
	/** Count of redirects so far (`NavigationSequence.redirect()`). When it changes, `<RouteCache>` mounts the current page again. */
	readonly redirects?: number | undefined;
}

/**
 * A page shown before the browser history moves to it, from `NavigationSequence.preview()`. End it with `commit()` or `cancel()`.
 *
 * @see https://shelving.cc/ui/NavigationPreview
 */
export interface NavigationPreview {
	/** Move the browser history to the page shown. */
	readonly commit: () => void;
	/** Show the page from before the preview again. The promise resolves when `<Navigation>` has committed it. */
	readonly cancel: () => Promise<void>;
}

/** Pages that stay in a stack's list, as well as its root. Safari keeps 100 history entries. */
const _MAX_PAGES = 100;

/** How long to wait for `history.back()` to move, in ms, before the page below is pushed instead. */
const _BACK_TIMEOUT = 500;

/**
 * Sequence of navigation events that drives browser history and keeps a stack of pages for each tab.
 *
 * - It is not a store: it holds no "current page" for the UI. Each change of page (a move, a replace, or the browser back and forward buttons) publishes one `NavigationEvent`, and `<Navigation>` keeps the page it shows in its own state.
 * - `url`, `stack` and `ordinal` say where the browser history is now. The page on screen can differ for a moment, for example during a swipe preview. To read the page on screen, read `Meta`.
 * - Each history entry saves a `NavigationEntryState` in `history.state`, with every stack as it was at that entry. So the stacks come back after a reload, also when iOS drops the page from memory.
 * - A page outside the listed stacks is floating: its stack is `null`. The floating stack has no root page and no tab.
 * - In a listed stack, ordinal `0` is always the stack's root path.
 * - With a `scope`, it uses only the state saved with the same scope. The stacks of another scope (for example another account, before a log out) are never used.
 * - After the app is away (hidden or closed) for longer than `expires`, each other tab starts again at its root. The current stack stays as it is.
 * - A server render has no stacks: `ordinal` is `undefined` and `history()` is empty.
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

	/**
	 * Scope saved on each history entry, or `undefined` for none.
	 * - State saved with another scope is ignored, as if the entry had none.
	 * - For example, give the signed-in account, so a tab never opens a page that the account before a log out saw.
	 *
	 * @see https://shelving.cc/ui/NavigationSequence/scope
	 */
	readonly scope: string | undefined;

	/**
	 * How long the app can be away (hidden or closed), in ms, before each other tab starts again at its root. Set it to `Infinity` to keep the stacks forever.
	 * - It is read when the app opens (`listen()`) and each time it comes back into view.
	 *
	 * @default HOUR
	 * @see https://shelving.cc/ui/NavigationSequence/expires
	 */
	expires = HOUR;

	/** URL the browser history is on now. */
	private _url: ImmutableURL;
	/** State of the history entry the browser is on now. */
	private _state: NavigationEntryState;
	/** Is this in a browser? A server render has no history. */
	private readonly _live: boolean;
	private _redirects = 0;
	/** Callbacks waiting for `<Navigation>` to commit the next event. */
	private _waiting: (() => void)[] = [];
	/** When the app was last hidden, or `undefined` while it shows. */
	private _hidden: number | undefined = undefined;
	/** The page just left by going back in the current stack. It is in memory only. */
	private _ahead: ImmutableURL | undefined = undefined;
	/** Timer that waits for `history.back()`, or `undefined` when nothing waits. */
	private _going: ReturnType<typeof setTimeout> | undefined = undefined;
	/** The page a preview shows, until the browser history moves or the preview is cancelled. */
	private _preview: NavigationEvent | undefined = undefined;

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
		this._live = typeof window !== "undefined";
		const start = stack !== null && stacks.includes(stack) ? stack : null;
		this._state = this._getSaved(this._url) ?? this._createState(this._url, start, this._live ? window.history.length - 1 : 0);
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
		return this._state.stack;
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
	 * Where the browser history is now, as an event with no direction.
	 * - `<Navigation>` reads it for its first render, and again when it starts listening, to catch up on changes it missed.
	 *
	 * @see https://shelving.cc/ui/NavigationSequence/current
	 */
	current(): NavigationEvent {
		return {
			url: this._url,
			stack: this._state.stack,
			ordinal: this._live ? _getOrdinal(this._state) : undefined,
			redirects: this._redirects,
		};
	}

	/**
	 * Tell a waiting preview that `<Navigation>` has committed a page.
	 * - `<Navigation>` calls it after each commit.
	 *
	 * @see https://shelving.cc/ui/NavigationSequence/committed
	 */
	committed(): void {
		for (const resolve of this._waiting.splice(0)) resolve();
	}

	/**
	 * Start listening to the browser (back, forward and swipe).
	 * - Saves the state of the entry the app opened at.
	 * - Starts each other tab again at its root when the entry was last saved longer than `expires` ago, and again each time the app comes back into view after longer than that.
	 * - `<Navigation>` calls it once, when it mounts.
	 *
	 * @returns A function that stops listening.
	 * @see https://shelving.cc/ui/NavigationSequence/listen
	 */
	listen(): () => void {
		if (_isExpired(this._state.time, this.expires)) this._restart();
		else this._save();

		// Save the time when the app goes away, and start the other tabs again when it comes back after too long.
		const onVisibilityChange = () => {
			if (typeof document === "undefined") return;
			if (document.visibilityState === "hidden") {
				this._hidden = Date.now();
				this._save();
			} else {
				if (_isExpired(this._hidden, this.expires)) this._restart();
				this._hidden = undefined;
			}
		};
		const onPageHide = () => this._save();
		const onPopState = (e: PopStateEvent) => this._land(e);

		window.addEventListener("popstate", onPopState);
		window.addEventListener("visibilitychange", onVisibilityChange, true);
		window.addEventListener("pagehide", onPageHide);
		return () => {
			window.removeEventListener("popstate", onPopState);
			window.removeEventListener("visibilitychange", onVisibilityChange, true);
			window.removeEventListener("pagehide", onPageHide);
			this._stopGoing();
		};
	}

	/**
	 * Get the pages in a stack, root first.
	 * - The floating stack (`null`) has no root, so it starts with its oldest page.
	 * - A stack that was never opened, and every stack in a server render, is empty.
	 * - Only the root and the last 100 pages of a very deep stack are kept. The root takes the place of the pages between.
	 *
	 * @param stack Root path of the stack, or `null` for the floating stack. Defaults to the current stack.
	 * @returns Paths relative to the app root, each with its `?query`.
	 * @example nav.history("/home") // ["/home", "/home/post/2"]
	 * @see https://shelving.cc/ui/NavigationSequence/history
	 */
	history(stack: AbsolutePath | null = this._state.stack): readonly AbsolutePath[] {
		return (this._live && this._state.stacks[stack ?? ""]) || [];
	}

	/**
	 * Go forward to a URL, as a link does.
	 * - The URL is the top page of another `stack`: switch to that stack, at the same ordinal. This is a tab switch.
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
	forward(possible: PossibleURL, stack: AbsolutePath | null = this._state.stack): void {
		const url = requireURL(possible, this.base, this.forward);
		_afterKeyboard(() => this._forward(url, stack));
	}

	private _forward(url: ImmutableURL, stack: AbsolutePath | null): void {
		const { stack: current } = this._state;
		const same = stack === current;
		if (same && url.href === this._url.href) return this.replace(url);
		const pages = this.history(stack);
		const path = this._getPage(url);
		if (!pages.length) this._push(url, stack, this._createPages(url, stack), "forward");
		else if (!same && path === pages.at(-1)) this._push(url, stack, pages, "forward");
		else this._push(url, stack, [...pages, path], "forward", same);
	}

	/**
	 * Go back to a URL, as a back button does.
	 * - The URL is an earlier page in `stack`: go back to it. When it is the entry just before the current one, this goes back in the browser history. Else it pushes the URL again at that page's ordinal.
	 * - The URL is the root of `stack`: push it at ordinal 0.
	 * - Else push the URL in place of the top page of `stack`.
	 * - It works when the app was opened at the current page, so a back button always has somewhere to go.
	 * - If the browser does not move (for example it has dropped its oldest entries), it pushes the URL instead.
	 * - Lowers the on-screen keyboard first (see `_afterKeyboard()`).
	 *
	 * @param possible The destination URL, resolved against `base`.
	 * @param stack Root path of the stack to go back in, or `null` for the floating stack. Defaults to the current stack.
	 * @throws RequiredError If `possible` cannot be resolved to a valid URL.
	 * @example nav.back("/profile");
	 * @see https://shelving.cc/ui/NavigationSequence/back
	 */
	back(possible: PossibleURL, stack: AbsolutePath | null = this._state.stack): void {
		const url = requireURL(possible, this.base, this.back);
		_afterKeyboard(() => this._back(url, stack));
	}

	/** @param shown The page to show there, when a preview changed its URL. */
	private _back(url: ImmutableURL, stack: AbsolutePath | null, shown = url): void {
		// A second tap while the browser still goes back does nothing.
		if (this._going) return;
		const { stack: current, below } = this._state;
		const pages = this.history(stack);
		const page = this._getPage(url);
		const ordinal = pages.lastIndexOf(page, -2);
		if (below && stack === current && ordinal >= 0 && ordinal === pages.length - 2) {
			this._going = setTimeout(() => this._push(shown, stack, [...pages.slice(0, ordinal), this._getPage(shown)], "back"), _BACK_TIMEOUT);
			window.history.back();
		} else if (ordinal >= 0) this._push(shown, stack, [...pages.slice(0, ordinal), this._getPage(shown)], "back");
		else if (pages.length < 2 || this._getPath(url) === stack) this._push(url, stack, this._createPages(url, stack), "back");
		else this._push(url, stack, [...pages.slice(0, -1), page], "back");
	}

	/**
	 * Replace the current URL, with no transition.
	 * - The page stays in the same stack, at the same ordinal, so a cached page stays mounted.
	 * - Use it for a page that knows its canonical URL, or for in-page tabs.
	 * - Pass a `stack` to move the page into that stack: at its root if the URL is the root, else on top of its pages. For example, a login page calls `replace("/home", "/home")`.
	 * - During a preview (`preview()`) it changes the URL of the page shown. The browser history changes only after `commit()`.
	 *
	 * @param possible The destination URL, resolved against `base`.
	 * @param stack Root path of the stack to move the page into, or `null` for the floating stack. Defaults to the current stack.
	 * @throws RequiredError If `possible` cannot be resolved to a valid URL.
	 * @example nav.replace("/login");
	 * @see https://shelving.cc/ui/NavigationSequence/replace
	 */
	replace(possible: PossibleURL, stack: AbsolutePath | null = this._state.stack): void {
		const url = requireURL(possible, this.base, this.replace);
		if (this._preview) return this._changePreview(url);
		this._replace(url, stack);
		this._publish();
	}

	/**
	 * Go to a new page in place of the current one: it slides forward, and the current history entry changes to the new URL.
	 * - Use it after a form makes or deletes something, so back skips the form (for example `/squads/new` to the new squad).
	 * - The new page takes the place of the old one in the stack, but mounts fresh, so `<RouteCache>` slides it in. Back goes to the page before the old one.
	 * - Use `replace()` instead for the same page at another URL (a canonical URL, an in-page tab), so the page stays mounted.
	 *
	 * @param possible The destination URL, resolved against `base`.
	 * @throws RequiredError If `possible` cannot be resolved to a valid URL.
	 * @example nav.redirect(`/squad/${id}`);
	 * @see https://shelving.cc/ui/NavigationSequence/redirect
	 */
	redirect(possible: PossibleURL): void {
		const url = requireURL(possible, this.base, this.redirect);
		if (this._preview) return this._changePreview(url);
		this._replace(url, this._state.stack);
		this._redirects++;
		this._publish("forward");
	}

	/**
	 * Show the page behind (or ahead of) the current one, before the browser history moves. For example, a swipe shows the page below and scrubs its slide.
	 * - `"back"` is the page before this one in the stack. `"forward"` is the page just left by going back, while it is in memory.
	 * - It publishes the page with that `direction`, so React runs the slide. The URL does not change until `commit()`.
	 * - Any other move ends the preview.
	 *
	 * @param direction Which page to show.
	 * @returns The preview to `commit()` or `cancel()`, or `undefined` when there is no page that way.
	 * @see https://shelving.cc/ui/NavigationSequence/preview
	 */
	preview(direction: NavigationDirection): NavigationPreview | undefined {
		const { stack } = this._state;
		const page = this.history().at(-2);
		const url = direction === "forward" ? this._ahead : page && requireURL(page, this.base, this.preview);
		if (stack === null || !url || this._preview || this._going) return;
		const ordinal = _getOrdinal(this._state) + (direction === "forward" ? 1 : -1);
		const start: NavigationEvent = { url, stack, ordinal, direction, redirects: this._redirects };
		this._preview = start;
		// Lower the keyboard before the slide starts, so the page does not resize in the middle of it.
		let shown = false;
		_afterKeyboard(() => {
			if (this._preview !== start) return;
			shown = true;
			this.resolve(start);
		});
		return {
			commit: () => {
				if (!this._preview) return;
				if (direction === "forward") this._forward(this._preview.url, stack);
				else this._back(url, stack, this._preview.url);
			},
			cancel: async () => {
				if (!this._preview) return;
				this._preview = undefined;
				if (!shown) return;
				const { promise, resolve } = createDeferred<void>();
				this._waiting.push(resolve);
				this._publish();
				return promise;
			},
		};
	}

	/** Change the URL of the page a preview shows. */
	private _changePreview(url: ImmutableURL): void {
		if (!this._preview) return;
		this._preview = { ...this._preview, url, direction: undefined };
		this.resolve(this._preview);
	}

	/** The browser moved to another entry: read that entry's state, and publish it. */
	private _land(e: PopStateEvent): void {
		const from = this._state;
		const preview = this._preview;
		const landed = requireURL(window.location.href, undefined, this._land);
		const saved = this._getSaved(landed);
		const to = saved ?? this._createLost(landed);
		this._move(landed, to);
		if (!saved) this._save();
		if (preview) {
			// The page already shows. It may have changed its URL in the preview, before the browser went back to it.
			const isTarget = preview.stack === to.stack && preview.ordinal === _getOrdinal(to);
			if (isTarget && this._getPage(preview.url) !== this._getPage(landed)) this._replace(preview.url, to.stack);
			return this._publish();
		}
		// The browser already animated the change, or is too old to say so: show the page at once, so it never slides twice.
		if (!("hasUAVisualTransition" in e) || e.hasUAVisualTransition) return this._publish();
		// React never animates an update inside a `popstate` event, so publish after it.
		const { _url: url } = this;
		const direction = this._getOrder(from.stack, to.stack) ?? _getDirection(from, to);
		setTimeout(() => this._url === url && this._publish(direction));
	}

	/** Push a page as a new history entry, on top of `pages` in `stack`. */
	private _push(
		url: ImmutableURL,
		stack: AbsolutePath | null,
		pages: readonly AbsolutePath[],
		direction: NavigationDirection,
		below = false,
	): void {
		const { stack: from, stacks, position } = this._state;
		const state = { ...this._state, stack, stacks: { ...stacks, [stack ?? ""]: _trimPages(pages) }, position: position + 1, below };
		this._save(state, "pushState", url);
		this._move(url, state);
		this._publish(this._getOrder(from, stack) ?? direction);
	}

	/** Change the URL of the current history entry, and move it into `stack`. */
	private _replace(url: ImmutableURL, stack: AbsolutePath | null): void {
		const { stack: from, stacks, below } = this._state;
		const left = this.history(from).slice(0, -1);
		const page = this._getPage(url);
		const pages = this.history(stack);
		let next: readonly AbsolutePath[];
		if (stack === from) next = [...left, page];
		else if (pages.length && this._getPath(url) !== stack) next = [...pages, page];
		else next = this._createPages(url, stack);
		const state = {
			...this._state,
			stack,
			// The page leaves its old stack.
			stacks: { ...stacks, [from ?? ""]: left, [stack ?? ""]: next },
			below: below && stack === from,
		};
		this._save(state, "replaceState", url);
		const ahead = this._ahead;
		this._move(url, state);
		if (stack === from) this._ahead = ahead;
	}

	/** Record where the browser history is now. */
	private _move(url: ImmutableURL, state: NavigationEntryState): void {
		const from = this._state;
		this._ahead = from.stack === state.stack && _getOrdinal(from) === _getOrdinal(state) + 1 ? this._url : undefined;
		this._preview = undefined;
		this._stopGoing();
		this._url = url;
		this._state = state;
	}

	/** Publish where the browser history is now. */
	private _publish(direction?: NavigationDirection | undefined): void {
		this.resolve({ ...this.current(), direction });
	}

	/** Save a state on the current history entry (or on a new one), with the time now. */
	private _save(
		state: NavigationEntryState = this._state,
		method: "pushState" | "replaceState" = "replaceState",
		url?: ImmutableURL,
	): void {
		window.history[method]({ ...state, time: Date.now() } satisfies NavigationEntryState, "", url?.href);
	}

	/** Start each other stack again at its root. The current stack stays as it is. */
	private _restart(): void {
		const { stack } = this._state;
		this._state = { ...this._state, stacks: { [stack ?? ""]: this.history() } };
		this._save();
	}

	/** Stop waiting for `history.back()`. */
	private _stopGoing(): void {
		clearTimeout(this._going);
		this._going = undefined;
	}

	/** Get the state saved on the current history entry, or `undefined` if it has none from this scope. */
	private _getSaved(url: ImmutableURL): NavigationEntryState | undefined {
		const state: unknown = this._live ? window.history.state : undefined;
		if (!_isEntryState(state) || state.scope !== this.scope) return;
		if (state.stack !== null && !this.stacks.includes(state.stack)) return;
		// Another script can change the URL and keep the state, so the top page is always the URL.
		const key = state.stack ?? "";
		const pages = state.stacks[key] ?? [];
		return { ...state, stacks: { ...state.stacks, [key]: [...pages.slice(0, -1), this._getPage(url)] } };
	}

	/** Create the state of a page that starts a stack. */
	private _createState(url: ImmutableURL, stack: AbsolutePath | null, position: number): NavigationEntryState {
		return {
			stack,
			stacks: { [stack ?? ""]: this._createPages(url, stack) },
			position,
			below: false,
			scope: this.scope,
			time: Date.now(),
		};
	}

	/** Create the state of an entry the browser moved to that has none from this scope. The other stacks stay as they are. */
	private _createLost(url: ImmutableURL): NavigationEntryState {
		const { stack: current, stacks, position } = this._state;
		// Only the `#hash` changed: the browser made a new entry for the same page.
		if (url.pathname === this._url.pathname && url.search === this._url.search)
			return { ...this._state, position: position + 1, below: false };
		// The entry is from before the app lost its state (Safari can lose it when it restores a tab), so it is further back.
		// A page that belongs to another scope stays in the current stack, and never opens in its own tab.
		const root = window.history.state ? undefined : this.stacks.find(s => s === this._getPath(url));
		const state = this._createState(url, root ?? current, position - 1);
		return { ...state, stacks: { ...stacks, ...state.stacks } };
	}

	/** Create the pages of a stack from its first page. A listed stack always has its root below. */
	private _createPages(url: ImmutableURL, stack: AbsolutePath | null): readonly AbsolutePath[] {
		const page = this._getPage(url);
		return stack === null || this._getPath(url) === stack ? [page] : [stack, page];
	}

	/** Get a URL as a page in a stack: its path relative to the app root, with its `?query`. */
	private _getPage(url: ImmutableURL): AbsolutePath {
		return `${this._getPath(url) ?? (url.pathname as AbsolutePath)}${url.search}`;
	}

	/** Get the path of a URL relative to the app root, or `undefined` if it is outside the app. */
	private _getPath(url: ImmutableURL): AbsolutePath | undefined {
		return matchURLPrefix(url, this.base ?? new URL("/", url));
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

/** Get the ordinal of the page a state is for: the top page of its stack. */
function _getOrdinal({ stack, stacks }: NavigationEntryState): number {
	return Math.max(0, (stacks[stack ?? ""]?.length ?? 0) - 1);
}

/** Direction of a move inside one stack: by ordinal, else by place in the browser history. The same page (at another `#hash`) has none. */
function _getDirection(from: NavigationEntryState, to: NavigationEntryState): NavigationDirection | undefined {
	const deeper = _getOrdinal(to) - _getOrdinal(from);
	if (!deeper && _getTop(from) === _getTop(to)) return;
	return (deeper || to.position - from.position) < 0 ? "back" : "forward";
}

/** Get the page a state is for. */
function _getTop({ stack, stacks }: NavigationEntryState): AbsolutePath | undefined {
	return stacks[stack ?? ""]?.at(-1);
}

/** Keep the list of a very deep stack small. The root takes the place of the oldest pages, so every ordinal stays the same. */
function _trimPages(pages: readonly AbsolutePath[]): readonly AbsolutePath[] {
	const [root] = pages;
	const last = pages.length - _MAX_PAGES;
	return root && last > 1 ? pages.map((page, i) => (i < last ? root : page)) : pages;
}

/** Is a value a `NavigationEntryState`? */
function _isEntryState(state: unknown): state is NavigationEntryState {
	return (
		typeof state === "object" &&
		state !== null &&
		"stack" in state &&
		(typeof state.stack === "string" || state.stack === null) &&
		"stacks" in state &&
		typeof state.stacks === "object" &&
		state.stacks !== null &&
		Object.values(state.stacks).every(Array.isArray) &&
		"position" in state &&
		typeof state.position === "number" &&
		"time" in state &&
		typeof state.time === "number"
	);
}

/** Is a time (in ms since the epoch) longer than `expires` ago? `undefined` is never expired. */
function _isExpired(time: number | undefined, expires: number): boolean {
	return time !== undefined && Date.now() - time > expires;
}
