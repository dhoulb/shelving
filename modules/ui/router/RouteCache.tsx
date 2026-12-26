import { Activity, type ReactNode, use, useRef } from "react";
import type { AbsolutePath } from "../../util/path.js";
import { type ImmutableURL, matchURLPrefix } from "../../util/url.js";
import { MetaContext, requireMeta, requireMetaURL } from "../misc/MetaContext.js";
import { HorizontalTransition } from "../transition/HorizontalTransition.js";
import { mergeMeta } from "../util/meta.js";
import { NavigationContext } from "./NavigationContext.js";

/** A cached page: the rendered node, its page (see `_getPage()`), where it is in its stack, a `used` tick for least-recently-used eviction, and a `mount` number that remounts it when it changes. */
interface _CacheEntry {
	node: ReactNode;
	used: number;
	page: string;
	mount: number;
	redirects: number | undefined;
	readonly stack: AbsolutePath | null;
	readonly ordinal: number;
}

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

	// Caching turned off: render the page directly, so it unmounts as soon as you leave it.
	if (maxCached <= 0) return _slide(<MetaContext value={meta}>{children}</MetaContext>);

	// No history (a server render): render only the current page.
	// It is still inside an `<Activity>`, so a server render has the same structure as the first render in the browser, and hydration matches.
	if (ordinal === undefined) return <Activity mode="visible">{_slide(<MetaContext value={meta}>{children}</MetaContext>)}</Activity>;

	// Find (or make) the entry for the current page.
	const map = (mapRef.current ??= new Map());
	const key = `${stack} ${ordinal}`;
	const page = _getPage(meta.url, meta.root);
	const entry = map.get(key) ?? { node: null, used: 0, page, mount: 0, redirects, stack, ordinal };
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
			map.set(behindKey, {
				node: <MetaContext value={behindMeta}>{children}</MetaContext>,
				used: 0,
				page: behind,
				mount: 0,
				redirects,
				stack,
				ordinal: ordinal - 1,
			});
		}
	}

	_dropPages(map, entry, maxCached);

	// Render every cached page; only the current one is visible, the rest are kept alive but hidden.
	return Array.from(map, ([k, cached]) => (
		<Activity key={`${k} ${cached.mount}`} mode={k === key ? "visible" : "hidden"}>
			{_slide(cached.node)}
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
