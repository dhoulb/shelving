import { Activity, Fragment, type FragmentInstance, type ReactNode, use, useEffect, useLayoutEffect, useRef } from "react";
import type { AbsolutePath } from "../../util/path.js";
import { type ImmutableURL, matchURLPrefix } from "../../util/url.js";
import { MetaContext, requireMeta, requireMetaURL } from "../misc/MetaContext.js";
import { HorizontalTransition } from "../transition/HorizontalTransition.js";
import { mergeMeta } from "../util/meta.js";
import { NavigationContext } from "./NavigationContext.js";
import type { NavigationSequence } from "./NavigationSequence.js";

/**
 * A cached page: the rendered node, its page (see `_getPage()`), where it is in its stack, a `used` tick for least-recently-used eviction, and a `mount` number that remounts it when it changes.
 * - `fragment` is the `<Fragment>` around the page, so the cache can find elements in the page with no wrapper element.
 * - `focused` is the last element that had focus while the page was on screen.
 */
interface _CacheEntry {
	node: ReactNode;
	used: number;
	page: string;
	mount: number;
	redirects: number | undefined;
	readonly stack: AbsolutePath | null;
	readonly ordinal: number;
	fragment: _Fragment | null;
	focused: Element | undefined;
	readonly ref: (fragment: FragmentInstance | null) => void;
}

/** The page on screen, as the last commit showed it. */
interface _Shown {
	readonly key: string;
	readonly mount: number;
	readonly stack: AbsolutePath | null;
	readonly ordinal: number;
}

/** A `<Fragment>` ref, with the React DOM methods the cache uses. */
type _Fragment = FragmentInstance & Pick<Node, "compareDocumentPosition"> & Pick<Element, "getClientRects">;

/**
 * Props for `<RouteCache>`: the `maxCached` size and the content `children` to keep alive for each page in the stacks.
 *
 * @see https://shelving.cc/ui/RouteCacheProps
 */
export interface RouteCacheProps {
	/**
	 * Number of pages to keep mounted (but hidden), so the whole state of each one (scroll position, toggles, searches, form input, focus) is still there when you come back to it.
	 * - The current page, the page on each side of it, and the last page you saw in each listed stack are never dropped, even past the limit.
	 * - Set to `0` (or less) to turn the cache off and unmount each page as you leave it.
	 *
	 * @default 10
	 */
	readonly maxCached?: number | undefined;
	/** The content to render for the current page and keep alive (hidden) for the other pages in the stacks. */
	readonly children: ReactNode;
}

/**
 * Keep-alive page cache for the pages in the navigation stacks, which also slides the pages when they change.
 *
 * - Each page slides as one piece: in from the right on a `"forward"` move, in from the left on a `"back"` move (`<HorizontalTransition>`). Any other change (a replace, data that loads) does not slide it.
 * - A part of a page that stays still while the pages slide, for example a tab bar that both pages have, is a named `<Transition name>`. Every other part slides with its page.
 * - Put a `<Scroll vertical cover>` inside each page, so each kept page scrolls in its own box.
 * - Keeps each page mounted but hidden (with React's `<Activity>`), so going back to a page, or switching back to a tab, shows it exactly as you left it.
 * - Each page is keyed by the `stack` and `ordinal` in `Meta`, not by its URL. So `NavigationSequence.replace()` (a canonical URL, an in-page tab) keeps the same page mounted, and the same URL open in two tabs is two separate pages.
 * - When you arrive at a cached position from another page with a different URL (back to the stack, then forward to another page), the old page there is dropped and a new one mounts, at the top. Only a URL change on the page you are already on (a replace) keeps it.
 * - When you arrive at a page, it also renders the page behind it (hidden), if that page is not kept already. So a swipe or a back button never waits for the page to build. A hidden page loads its data, but runs no effects until it shows.
 * - It never drops the current page, the page behind it, the page just ahead of it (the one you left by going back), or the last page you saw in each listed stack. So an accidental back never loses what you typed.
 * - Past `maxCached` it drops older pages: first the page the most steps back in its own stack, then the one you saw longest ago.
 * - Each kept page is frozen under its own `<MetaContext>`, so the same `children` element renders a different page for each URL, and a hidden page never re-renders for another page's URL.
 * - `<Activity mode="hidden">` keeps a hidden page's state but unmounts its effects, so its subscriptions and timers pause and resume as it is hidden and shown.
 * - With no `ordinal` in `Meta` (a server render), or with `maxCached` of `0`, it renders the current page directly with no cache.
 *
 * Focus:
 * - The page you leave is hidden, so the element that had focus (often the link you clicked) is lost, and focus falls to `<body>`. So after each move to another page, the cache moves focus into the new page. A screen reader then reads the new page, and the keyboard starts there.
 * - After a back, focus goes back to the element that had focus when you left the page, if it is still there and visible.
 * - A text field, `<select>` or `contenteditable` element never gets focus back, so the on-screen keyboard does not open during the slide. Focus goes to the `<h1>` instead.
 * - After a forward, a tab switch or a redirect, focus goes to the page's first visible `<h1>`. The `<h1>` gets `tabindex="-1"`, so it can take focus.
 * - If the page has no `<h1>` yet (for example an inner `<Loader>` still shows its fallback), the cache waits up to 10 seconds for one. It stops waiting when anything takes focus, or on a tap or click.
 * - A preview (for example a swipe) moves focus when it shows the page. A cancelled preview gives focus back to the element that had it.
 * - Focus uses `preventScroll`, so each page keeps its scroll position.
 * - Focus does not move on the first page, on a replace, on a change of the `#hash` only, or when the new page took focus itself (for example an `autoFocus` input).
 * - A page with no `<h1>` keeps focus where it is.
 * - With no cache, focus does not move.
 *
 * @kind component
 * @see https://shelving.cc/ui/RouteCache
 */
export function RouteCache({ maxCached = 10, children }: RouteCacheProps): ReactNode {
	// Read the page from meta; each navigation re-renders this with the new page.
	const meta = requireMetaURL();
	const { stack = null, ordinal, redirects } = meta;
	const base = requireMeta();
	const nav = use(NavigationContext);
	const mapRef = useRef<Map<string, _CacheEntry>>(undefined);
	const usedRef = useRef(0);
	const keyRef = useRef<string>(undefined);
	const shownRef = useRef<_Shown>(undefined);
	const stopRef = useRef<() => void>(undefined);
	const returnRef = useRef<{ readonly key: string; readonly mount: number; readonly url: ImmutableURL }>(undefined);
	const cached = maxCached > 0 && ordinal !== undefined;
	const key = `${stack} ${ordinal}`;
	const page = _getPage(meta.url, meta.root);

	// Remember the last element that had focus while each page is on screen, so a back can give focus back to it.
	useEffect(() => {
		if (!cached) return;
		const onFocus = ({ target }: FocusEvent) => {
			const shown = shownRef.current;
			const entry = shown && mapRef.current?.get(shown.key);
			const fragment = entry?.fragment;
			if (!entry || !fragment || !(target instanceof Element)) return;
			// While a new page commits, the page on screen is already hidden (it has no boxes). Focus then belongs to the new page (for example its `autoFocus`), so skip it.
			if (_isInside(fragment, target) || fragment.getClientRects().length) entry.focused = target;
		};
		document.addEventListener("focusin", onFocus);
		return () => document.removeEventListener("focusin", onFocus);
	}, [cached]);

	// After a new page is on screen, move focus into it.
	// A layout effect runs after the new page's own `autoFocus`, and before the browser paints.
	useLayoutEffect(() => {
		if (!cached || ordinal === undefined) return;
		const entry = mapRef.current?.get(key);
		const from = shownRef.current;
		const now = { key, mount: entry?.mount ?? 0, stack, ordinal };
		shownRef.current = now;
		// The same page (a replace, or a `#hash`) keeps focus. A redirect mounts a new page in its place, so it moves focus like a forward.
		if (!from || (from.key === key && from.mount === now.mount)) return;
		stopRef.current?.();
		stopRef.current = undefined;
		// A preview (for example a swipe) shows a page before the browser history moves, and the history moves with no new render. So focus moves when the preview shows the page.
		// A cancelled preview shows the page it left again, and the history did not move (the same `nav.url`). That is a back, so focus goes back to where it was.
		const left = returnRef.current;
		const returned = !!left && left.key === key && left.mount === now.mount && left.url === nav?.url;
		returnRef.current = nav && _isPreview(nav, stack, ordinal) ? { key: from.key, mount: from.mount, url: nav.url } : undefined;
		if (entry) stopRef.current = _focusPage(entry, returned || (from.stack === stack && ordinal < from.ordinal));
	}, [cached, nav, key, stack, ordinal, redirects]);

	// Stop waiting for a heading when the cache unmounts.
	useEffect(() => () => stopRef.current?.(), []);

	// Caching turned off: render the page directly, so it unmounts as soon as you leave it.
	if (maxCached <= 0) return _slide(<MetaContext value={meta}>{children}</MetaContext>);

	// No history (a server render): render only the current page.
	// It is still inside an `<Activity>`, so a server render has the same structure as the first render in the browser, and hydration matches.
	if (ordinal === undefined) return <Activity mode="visible">{_slide(<MetaContext value={meta}>{children}</MetaContext>)}</Activity>;

	// Find (or make) the entry for the current page.
	const map = (mapRef.current ??= new Map());
	const entry = map.get(key) ?? _createEntry(null, page, redirects, stack, ordinal);
	map.set(key, entry);

	// Arriving from another page at a cached position with a different URL is a new page: mount it again, so it starts fresh (scroll, state).
	// A different URL on the page that is already showing is a replace, which keeps the page, unless it is a redirect (a new page in its place).
	if (entry.page !== page && (keyRef.current !== key || entry.redirects !== redirects)) entry.mount++;
	entry.page = page;
	entry.redirects = redirects;
	keyRef.current = key;

	// Snapshot the children under the live meta (frozen), so each kept page keeps rendering for the URL it last had.
	entry.node = <MetaContext value={meta}>{children}</MetaContext>;
	entry.used = ++usedRef.current;

	// Render the page behind this one too (hidden), so a swipe or a back button shows it at once.
	const behindKey = `${stack} ${ordinal - 1}`;
	const behind = ordinal > 0 ? nav?.history(stack)[ordinal - 1] : undefined;
	if (behind) {
		if (!map.has(behindKey)) {
			const behindMeta = mergeMeta(base, { url: behind, stack, ordinal: ordinal - 1 }, RouteCache);
			map.set(behindKey, _createEntry(<MetaContext value={behindMeta}>{children}</MetaContext>, behind, redirects, stack, ordinal - 1));
		}
	}

	_dropPages(map, entry, maxCached);

	// Render every cached page; only the current one is visible, the rest are kept alive but hidden.
	return Array.from(map, ([k, cached]) => (
		<Activity key={`${k} ${cached.mount}`} mode={k === key ? "visible" : "hidden"}>
			{/* The `<Fragment>` ref finds elements in the page with no wrapper element, so the layout does not change. */}
			<Fragment ref={cached.ref}>{_slide(cached.node)}</Fragment>
		</Activity>
	));
}

/**
 * Slide a page in and out with the page moves, and nothing else.
 * - Inside the page's `<Activity>`, so a kept page that shows or hides slides in or out like a new one.
 */
function _slide(page: ReactNode): ReactNode {
	return <HorizontalTransition default="none">{page}</HorizontalTransition>;
}

/** Get a URL the way `NavigationSequence.history()` lists it: the path relative to the app root, with its `?query`. A `#hash` is a place in the same page. */
function _getPage(url: ImmutableURL, root: ImmutableURL): string {
	return `${matchURLPrefix(url, root) ?? url.pathname}${url.search}`;
}

/**
 * Drop the pages that are not worth keeping.
 * - Never the current page, the page behind it, the page just ahead of it, or the last page seen in each listed stack.
 * - The page two ahead stays while there is room: during a swipe-back that is then cancelled, it is the page just ahead.
 * - Other pages ahead always go: no single step reaches them.
 * - Past `max`, the page the most steps back from the top of its own stack goes first, then the one seen longest ago.
 */
function _dropPages(map: Map<string, _CacheEntry>, current: _CacheEntry, max: number): void {
	const tops = new Map<AbsolutePath | null, _CacheEntry>();
	for (const entry of map.values()) {
		if (entry.stack !== null && entry.used > (tops.get(entry.stack)?.used ?? 0)) tops.set(entry.stack, entry);
	}
	tops.set(current.stack, current);

	const older: { key: string; steps: number; used: number }[] = [];
	for (const [key, { stack, ordinal, used }] of map) {
		// A floating page that is not in the current stack has no top page to go back from.
		const steps = (tops.get(stack)?.ordinal ?? Number.POSITIVE_INFINITY) - ordinal;
		const same = stack === current.stack;
		const near = same ? Math.abs(steps) <= 1 : !steps;
		if (steps < (same ? -2 : 0)) map.delete(key);
		else if (!near) older.push({ key, steps, used });
	}
	older.sort((a, b) => b.steps - a.steps || a.used - b.used);
	for (const { key } of older.slice(0, Math.max(0, map.size - max))) map.delete(key);
}

/** Is the page on screen a preview, not yet where the browser history is? */
function _isPreview(nav: NavigationSequence, stack: AbsolutePath | null, ordinal: number): boolean {
	return nav.stack !== stack || nav.current().ordinal !== ordinal;
}

/** Make a cache entry, with a stable `ref` that saves its `<Fragment>`. */
function _createEntry(
	node: ReactNode,
	page: string,
	redirects: number | undefined,
	stack: AbsolutePath | null,
	ordinal: number,
): _CacheEntry {
	const entry: _CacheEntry = {
		node,
		used: 0,
		page,
		mount: 0,
		redirects,
		stack,
		ordinal,
		fragment: null,
		focused: undefined,
		ref: fragment => {
			entry.fragment = fragment as _Fragment | null;
		},
	};
	return entry;
}
function _focusPage(entry: _CacheEntry, back: boolean): (() => void) | undefined {
	const { fragment, focused } = entry;
	if (!fragment) return;
	const active = document.activeElement;
	if (active && _isInside(fragment, active)) return;
	if (back && focused?.isConnected && _isVisible(focused) && !_isTextEntry(focused) && _focus(focused)) return;
	if (_focusHeading(fragment)) return;
	return _waitForHeading(entry);
}

/**
 * Wait for a page to show its first `<h1>`, then focus it.
 * - Stops when anything takes focus (the user, or the page itself), or after `_WAIT` ms.
 */
function _waitForHeading(entry: _CacheEntry): () => void {
	const observer = new MutationObserver(() => {
		if (entry.fragment && _getHeading(entry.fragment)) {
			stop();
			_focusHeading(entry.fragment);
		}
	});
	const timer = setTimeout(() => stop(), _WAIT);
	const stop = () => {
		observer.disconnect();
		clearTimeout(timer);
		document.removeEventListener("focusin", stop);
		document.removeEventListener("pointerdown", stop);
	};
	observer.observe(document.body, { childList: true, subtree: true });
	document.addEventListener("focusin", stop);
	document.addEventListener("pointerdown", stop);
	return stop;
}

/** How long to wait for a page to show its `<h1>`, in ms. */
const _WAIT = 10000;

/** Focus the first visible `<h1>` in a page, and say if it took focus. The `<h1>` gets `tabindex="-1"`, so it can take focus. */
function _focusHeading(fragment: _Fragment): boolean {
	const heading = _getHeading(fragment);
	if (!heading) return false;
	if (!heading.hasAttribute("tabindex")) heading.tabIndex = -1;
	return _focus(heading);
}

/** Get the first visible `<h1>` in a page, or `undefined` if it has none. */
function _getHeading(fragment: _Fragment): HTMLElement | undefined {
	for (const el of document.querySelectorAll<HTMLElement>("h1")) if (_isInside(fragment, el) && _isVisible(el)) return el;
}

/** Is a node inside the page that a `<Fragment>` holds? */
function _isInside(fragment: _Fragment, node: Node): boolean {
	return !!(fragment.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_CONTAINED_BY);
}

/** Buttons and other inputs that open no on-screen keyboard. */
const _NO_KEYBOARD = new Set(["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"]);

/** Is an element a text field (or a `<select>`), which opens the on-screen keyboard or a picker when it takes focus? */
function _isTextEntry(el: Element): boolean {
	if (el instanceof HTMLInputElement) return !_NO_KEYBOARD.has(el.type);
	return el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el instanceof HTMLElement && el.isContentEditable);
}

/** Is an element on screen? A browser with no `checkVisibility()` counts each element as visible. */
function _isVisible(el: Element): boolean {
	return el.checkVisibility?.() ?? true;
}

/** Focus an element with no scroll, and say if it took focus. */
function _focus(el: Element): boolean {
	if (!(el instanceof HTMLElement || el instanceof SVGElement)) return false;
	el.focus({ preventScroll: true });
	return document.activeElement === el;
}
