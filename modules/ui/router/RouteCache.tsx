import { Activity, Fragment, type FragmentInstance, type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import type { AbsolutePath } from "../../util/path.js";
import type { ImmutableURL } from "../../util/url.js";
import { MetaContext, requireMetaURL } from "../misc/MetaContext.js";
import { mergeMeta } from "../util/meta.js";

/**
 * A cached page: the rendered node, its URL, where it is in its stack, a `used` tick for least-recently-used eviction, and a `mount` number that remounts it when it changes.
 * - `fragment` is the `<Fragment>` around the page, so the cache can find elements in the page with no wrapper element.
 * - `focused` is the last element that had focus while the page was on screen.
 */
interface _CacheEntry {
	node: ReactNode;
	used: number;
	href: string;
	mount: number;
	readonly stack: AbsolutePath | null;
	readonly ordinal: number;
	fragment: _Fragment | null;
	focused: Element | undefined;
	readonly ref: (fragment: FragmentInstance | null) => void;
}

/** The page on screen, as the last commit showed it. */
interface _Shown {
	readonly key: string;
	readonly url: ImmutableURL;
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
	 * - The root page and the last page you saw in each listed stack are never dropped, even past the limit, so a tab always shows the page you left and always has its root below.
	 * - Floating pages get no such protection.
	 * - Keep it at `2` or more, so a swipe-back can show the page below and still keep the page you are leaving.
	 * - Set to `0` (or less) to turn the cache off and unmount each page as you leave it.
	 *
	 * @default 10
	 */
	readonly maxCached?: number | undefined;
	/** The content to render for the current page and keep alive (hidden) for the other pages in the stacks. */
	readonly children: ReactNode;
}

/**
 * Keep-alive page cache for the pages in the navigation stacks. Put it in a layout's content slot, around a `<Scroll vertical cover>` box.
 *
 * - Put a page transition around it, and a `<Scroll vertical cover>` inside it, so each kept page scrolls in its own box.
 * - Keeps each page mounted but hidden (with React's `<Activity>`), so going back to a page, or switching back to a tab, shows it exactly as you left it.
 * - Each page is keyed by the `stack` and `ordinal` in `Meta`, not by its URL. So `NavigationSequence.replace()` (a canonical URL, an in-page tab) keeps the same page mounted, and the same URL open in two tabs is two separate pages.
 * - When you arrive at a cached position from another page with a different URL (back to the stack, then forward to another page), the old page there is dropped and a new one mounts, at the top. Only a URL change on the page you are already on (a replace) keeps it.
 * - It knows nothing about history. It only drops pages when it has more than `maxCached`: first the pages deeper than the current page in its stack (pages you went back from), then the least recently used. So after a back, a forward shows the page as you left it, and a cancelled swipe-back still has the page it started from.
 * - The root page and the last page you saw in each listed stack are never dropped. Floating pages (stack `null`) get no such protection.
 * - When the current page is deeper than its stack's root and the root page is not cached (for example after a deep link), the root page is rendered hidden, so a swipe-back can show it.
 * - Each kept page is frozen under its own `<MetaContext>`, so the same `children` element renders a different page for each URL, and a hidden page never re-renders for another page's URL.
 * - `<Activity mode="hidden">` keeps a hidden page's state but unmounts its effects, so its subscriptions and timers pause and resume as it is hidden and shown.
 * - With no `ordinal` in `Meta` (older browsers, server renders), or with `maxCached` of `0`, it renders the current page directly with no cache.
 *
 * Focus:
 * - The page you leave is hidden, so the element that had focus (often the link you clicked) is lost, and focus falls to `<body>`. So after each move to another page, the cache moves focus into the new page. A screen reader then reads the new page, and the keyboard starts there.
 * - After a back, focus goes back to the element that had focus when you left the page, if it is still there and visible.
 * - After a forward or a tab switch, focus goes to the page's first visible `<h1>`. The `<h1>` gets `tabindex="-1"`, so it can take focus.
 * - If the page has no `<h1>` yet (for example it still shows a `<Suspense>` fallback), the cache waits up to 10 seconds for one. It stops waiting when anything takes focus.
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
	const { stack = null, ordinal } = meta;
	const mapRef = useRef<Map<string, _CacheEntry>>(undefined);
	const usedRef = useRef(0);
	const keyRef = useRef<string>(undefined);
	const shownRef = useRef<_Shown>(undefined);
	const cached = maxCached > 0 && ordinal !== undefined;
	const key = `${stack} ${ordinal}`;
	const url = meta.url;

	const stopRef = useRef<() => void>(undefined);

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
		const from = shownRef.current;
		shownRef.current = { key, url, stack, ordinal };
		if (!from || from.key === key) return;
		stopRef.current?.();
		stopRef.current = undefined;
		if (_isHashChange(from.url, url)) return;
		const entry = mapRef.current?.get(key);
		if (entry) stopRef.current = _focusPage(entry, from.stack === stack && ordinal < from.ordinal);
	}, [cached, key, url, stack, ordinal]);

	// Stop waiting for a heading when the cache unmounts.
	useEffect(() => () => stopRef.current?.(), []);

	// Caching turned off: render the page directly, so it unmounts as soon as you leave it.
	if (maxCached <= 0) return <MetaContext value={meta}>{children}</MetaContext>;

	// No stacks (server render, or no Navigation API): render only the current page.
	// It is still inside an `<Activity>`, so a server render has the same structure as the first render in the browser, and hydration matches.
	if (ordinal === undefined)
		return (
			<Activity mode="visible">
				<MetaContext value={meta}>{children}</MetaContext>
			</Activity>
		);

	// Find (or make) the entry for the current page.
	const map = (mapRef.current ??= new Map());
	const href = url.href;
	const entry = map.get(key) ?? _createEntry(null, href, stack, ordinal);
	map.set(key, entry);

	// Arriving from another page at a cached position with a different URL is a new page: mount it again, so it starts fresh (scroll, state).
	// A different URL on the page that is already showing is a replace, which keeps the page.
	if (entry.href !== href && keyRef.current !== key) entry.mount++;
	entry.href = href;
	keyRef.current = key;

	// Snapshot the children under the live meta (frozen), so each kept page keeps rendering for the URL it last had.
	entry.node = <MetaContext value={meta}>{children}</MetaContext>;
	entry.used = ++usedRef.current;

	// A listed stack always has its root page below a deeper page, so render the root (hidden) if it is not cached.
	const rootKey = `${stack} 0`;
	if (stack !== null && ordinal > 0 && !map.has(rootKey)) {
		const rootMeta = { ...mergeMeta(meta, { url: stack, stack, ordinal: 0 }, RouteCache), path: stack, params: {} };
		map.set(rootKey, _createEntry(<MetaContext value={rootMeta}>{children}</MetaContext>, rootMeta.url?.href ?? "", stack, 0));
	}

	// Past the limit, drop pages: never the current page, a stack's root, or the last page seen in each listed stack.
	const last = _getLastUsed(map);
	const droppable = (k: string, e: _CacheEntry) => k !== key && (e.stack === null || (e.ordinal !== 0 && last.get(e.stack) !== k));
	while (map.size > maxCached) {
		// First the pages deeper than the current page in its stack (pages you went back from), then the least recently used.
		const lru =
			_findLeastRecentlyUsed(map, (k, e) => e.stack === stack && e.ordinal > ordinal && droppable(k, e)) ??
			_findLeastRecentlyUsed(map, droppable);
		if (lru === undefined) break;
		map.delete(lru);
	}

	// Render every cached page; only the current one is visible, the rest are kept alive but hidden.
	// The `<Fragment>` ref finds elements in each page with no wrapper element, so the layout does not change.
	return Array.from(map, ([k, e]) => (
		<Activity key={`${k} ${e.mount}`} mode={k === key ? "visible" : "hidden"}>
			{/* biome-ignore lint/complexity/noUselessFragments: The `ref` needs the `<Fragment>`. */}
			<Fragment ref={e.ref}>{e.node}</Fragment>
		</Activity>
	));
}

/** Make a cache entry, with a stable `ref` that saves its `<Fragment>`. */
function _createEntry(node: ReactNode, href: string, stack: AbsolutePath | null, ordinal: number): _CacheEntry {
	const entry: _CacheEntry = {
		node,
		used: 0,
		href,
		mount: 0,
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

/** Is the change from `a` to `b` a change of the `#hash` only? */
function _isHashChange(a: ImmutableURL, b: ImmutableURL): boolean {
	return a.hash !== b.hash && a.origin === b.origin && a.pathname === b.pathname && a.search === b.search;
}

/**
 * Move focus into a page that is now on screen.
 * - Keep focus that the page took itself (for example an `autoFocus` input).
 * - After a back, give focus back to the element that had focus when the page was left.
 * - Else focus the page's first visible `<h1>`. If it has none yet (for example it still shows a `<Suspense>` fallback), wait for one.
 *
 * @returns A function that stops the wait, or `undefined` if there is no wait.
 */
function _focusPage(entry: _CacheEntry, back: boolean): (() => void) | undefined {
	const { fragment, focused } = entry;
	if (!fragment) return;
	const active = document.activeElement;
	if (active && _isInside(fragment, active)) return;
	if (back && focused?.isConnected && _isVisible(focused) && _focus(focused)) return;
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
	};
	observer.observe(document.body, { childList: true, subtree: true });
	document.addEventListener("focusin", stop);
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

/** Get the key of the most recently used page in each stack. */
function _getLastUsed(map: Map<string, _CacheEntry>): Map<AbsolutePath | null, string> {
	const last = new Map<AbsolutePath | null, string>();
	const used = new Map<AbsolutePath | null, number>();
	for (const [key, entry] of map) {
		if (entry.used > (used.get(entry.stack) ?? -1)) {
			used.set(entry.stack, entry.used);
			last.set(entry.stack, key);
		}
	}
	return last;
}

/** Find the key of the least-recently-used entry that may be dropped, or `undefined` if none may. */
function _findLeastRecentlyUsed(
	map: Map<string, _CacheEntry>,
	droppable: (key: string, entry: _CacheEntry) => boolean,
): string | undefined {
	let lruKey: string | undefined;
	let lruUsed = Number.POSITIVE_INFINITY;
	for (const [key, entry] of map) {
		if (entry.used < lruUsed && droppable(key, entry)) {
			lruUsed = entry.used;
			lruKey = key;
		}
	}
	return lruKey;
}
