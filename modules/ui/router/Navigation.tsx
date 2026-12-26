import { type ReactElement, useEffect, useLayoutEffect, useTransition } from "react";
import { useInstance } from "../../react/useInstance.js";
import { useSequenceTransition } from "../../react/useSequenceTransition.js";
import type { AbsolutePath } from "../../util/path.js";
import { MetaContext, requireMeta } from "../misc/MetaContext.js";
import { getModuleClass } from "../util/css.js";
import { mergeMeta, type PossibleMeta } from "../util/index.js";
import type { OptionalChildProps } from "../util/props.js";
import NAVIGATION_CSS from "./Navigation.module.css";
import { NavigationContext } from "./NavigationContext.js";
import { type NavigationEvent, NavigationSequence } from "./NavigationSequence.js";

const NAVIGATION_PROGRESS_CLASS = getModuleClass(NAVIGATION_CSS, "progress");

/**
 * Props for `<Navigation>`: the initial `Meta` (url, root and stack), the `stacks`, and optional `children`.
 *
 * @see https://shelving.cc/ui/NavigationProps
 */
export interface NavigationProps extends PossibleMeta, OptionalChildProps {
	/**
	 * Root path of each stack, in tab order, for an app with a tab bar (for example `["/home", "/discover", "/profile"]`).
	 * - Each stack keeps its own pages, so each tab remembers where you left it, and a back button goes back within its tab.
	 * - A page outside these stacks is floating: its stack is `null`, and no tab is selected.
	 * - With no stacks, every page floats.
	 */
	readonly stacks?: readonly AbsolutePath[] | undefined;
	/**
	 * Stack of the page the app opens at (for example `"/home"`), like `url` and `root`.
	 * - Read from this prop, else from the surrounding `<Meta>`, else `null` (floating).
	 * - Used only when the opening history entry has no saved stack. A reload keeps the stack it had.
	 */
	readonly stack?: AbsolutePath | null | undefined;
	/**
	 * Scope saved on each history entry (`NavigationSequence.scope`), for example the signed-in account's id, or `undefined` for none.
	 * - Required with `stacks`, so an app with tabs cannot forget it.
	 * - The stacks use only the state saved with the same scope. So after a log out, or a log in as another account, each tab starts again at its root, and never opens a page the old account saw.
	 * - The browser keeps its history, so its own back button can still go to an older entry.
	 */
	readonly scope?: string | undefined;
	/**
	 * How long the app can be away (hidden or closed), in ms, before each other tab starts again at its root (`NavigationSequence.expires`).
	 *
	 * @default HOUR
	 */
	readonly expires?: number | undefined;
}

/** `scope` is required when `stacks` is set. */
type _NavigationScope = { readonly stacks?: undefined } | { readonly stacks: readonly AbsolutePath[]; readonly scope: string | undefined };

/**
 * Top-level navigation provider, with one stack of pages for each tab.
 * - Owns a single `NavigationSequence` made from the surrounding `<Meta>` url and root.
 * - Turns clicks on same-origin links into `NavigationSequence.forward()`, or `NavigationSequence.back()` for a link with `className="back"`, or `NavigationSequence.replace()` for a link with `className="replace"`. Clicks with a modifier key, or on links with `download` or a `target`, are left to the browser.
 * - Opens links to another origin in a new window, unless the link sets its own `target`.
 * - Holds the page it shows in its own state, and publishes its `url`, `stack` and `ordinal` into `Meta`. Read the current page from `Meta`.
 * - Each move lowers the on-screen keyboard before it changes the history: see `NavigationSequence.forward()`.
 * - Takes each `NavigationEvent` with `useSequenceTransition()`. A move is set inside a transition with its `"forward"` or `"back"` type, so `<RouteCache>` slides the pages. A replace has no transition. An event for the page already shown is skipped.
 * - A move waits until the new page is ready (React holds a transition while the page suspends), so the old page stays until the new one slides in. While it waits, a thin progress bar shows at the top of the screen, below the notch. A move that is ready within a moment shows no bar.
 * - Each tab starts again at its root after a session change (`scope`). After the app is away longer than `expires`, each tab except the current one does too.
 * - Uses `history.state`, so the stacks work in every browser and come back after a reload. A browser with no view transitions shows each page with no slide.
 *
 * Exactly one `<Navigation>` per app. Nested routers share its sequence.
 *
 * @kind component
 * @see https://shelving.cc/ui/Navigation
 */
export function Navigation({ children, stacks = [], scope, expires, ...meta }: NavigationProps & _NavigationScope): ReactElement {
	const current = requireMeta(meta);
	const nav = useInstance(NavigationSequence, current.url, current.root, current.stack ?? null, scope, ...stacks);
	if (expires !== undefined) nav.expires = expires;

	// Keep the page shown in state, set inside a transition for each move. `pending` is true while the new page loads.
	const [pending, startTransition] = useTransition();
	const page = useSequenceTransition(nav, {
		current: () => nav.current(),
		transition: _getDirection,
		equal: (a, b) => {
			const same = _isSamePage(a, b);
			// A skipped event commits nothing, so nothing else tells a waiting preview.
			if (same) nav.committed();
			return same;
		},
		startTransition,
	});

	// Tell a waiting `NavigationPreview.cancel()` that its page is committed.
	useLayoutEffect(() => {
		if (page) nav.committed();
	}, [nav, page]);

	useEffect(() => {
		const stopListening = nav.listen();

		const onClick = (e: MouseEvent) => {
			if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !(e.target instanceof Element))
				return;
			const anchor =
				e.target.closest("a") ||
				(!e.target.closest("button, label") && e.target.closest(".targeted")?.querySelector<HTMLAnchorElement>("a.target[href]"));
			if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute("download")) return;
			if (anchor.origin !== window.location.origin) {
				// A link to another website opens in a new window, unless it sets its own `target` (or is `mailto:`, `tel:` etc).
				if (anchor.target || (anchor.protocol !== "https:" && anchor.protocol !== "http:")) return;
				e.preventDefault();
				window.open(anchor.href, "_blank", "noopener");
				return false;
			}
			if (anchor.target && anchor.target !== "_self") return;
			e.preventDefault();
			const { classList, href } = anchor;
			if (classList.contains("back")) nav.back(href);
			else if (classList.contains("replace")) nav.replace(href);
			else nav.forward(href);
			return false; // `return false` stops iOS web app opening every link in a new window.
		};
		document.addEventListener("click", onClick);

		return () => {
			document.removeEventListener("click", onClick);
			stopListening();
		};
	}, [nav]);

	const { url, stack, ordinal, redirects } = page;
	return (
		<NavigationContext value={nav}>
			<MetaContext value={mergeMeta(current, { url, stack, ordinal, redirects }, Navigation)}>{children}</MetaContext>
			{pending && <div className={NAVIGATION_PROGRESS_CLASS} role="progressbar" aria-label="Loading page" />}
		</NavigationContext>
	);
}

function _getDirection({ direction }: NavigationEvent): string | undefined {
	return direction;
}

function _isSamePage(a: NavigationEvent, b: NavigationEvent): boolean {
	return a.url.href === b.url.href && a.stack === b.stack && a.ordinal === b.ordinal;
}
