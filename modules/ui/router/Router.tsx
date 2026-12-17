import { type ReactElement, useEffect, useRef } from "react";
import { NotFoundError } from "../../error/RequestError.js";
import { UnexpectedError } from "../../error/UnexpectedError.js";
import { getProps } from "../../util/index.js";
import { matchPathTemplate, renderPathTemplate } from "../../util/template.js";
import { MetaContext, type MetaURL, requireMetaURL } from "../misc/MetaContext.js";
import type { PossibleMeta } from "../util/meta.js";
import type { Routes } from "./Routes.js";

/**
 * Props for `<Router>` — the `routes` to match against plus an optional `fallback`.
 *
 * @see https://shelving.cc/ui/RouterProps
 */
export interface RouterProps extends PossibleMeta {
	/** List of routes for the router to match against. */
	readonly routes: Routes;

	/**
	 * Optional fallback element.
	 * - Explicit `null` means fallback to nothing (router will not throw `NotFoundError`).
	 */
	readonly fallback?: ReactElement | undefined | null;
}

/**
 * Match the current URL against `routes` and render the matched element.
 * - Reads `url` and `base` from the surrounding `<Meta>` context (override via props).
 * - When `base` is set, the effective path is the URL after stripping the base prefix.
 * - Nest by putting another `<Router>` inside a route's value; pass `base="/section"` (or wrap in `<Meta>`) to scope.
 * - Route `{placeholders}` are passed as props to function/component route values along with merged URL `?query` params. They are not published into context — descendants of a `ReactElement`-valued route can't see them automatically.
 * - Inside `<Navigation>` with the Navigation API, each page in a stack is a new page: a link mounts a new page, and `NavigationSequence.replace()` keeps the same page mounted (it re-renders with the new URL).
 * - A replace that matches a route with another component mounts that component fresh, and throws the old page away. It logs a `console.error()`, because the URLs of one page (for example `/squad/{squad}` and `/{username}`) must use the same component. To go to another page in place of this one, use `NavigationSequence.redirect()`.
 * - Elsewhere, each path is a new page, so a component route remounts when the path changes.
 * - Returns `null` when there's no URL in context or the URL is outside the base.
 *
 * @kind component
 * @throws NotFoundError If no route matches and `fallback` is `undefined`.
 * @see https://shelving.cc/ui/Router
 */
export function Router({ routes, fallback, ...meta }: RouterProps): ReactElement | null {
	const combined = requireMetaURL(meta);
	const path = combined;

	// Key the page by its place in the stack when there is one, else by its path.
	const { stack, ordinal } = combined;
	const key = ordinal !== undefined ? `${stack ?? null} ${ordinal}` : combined.path;

	const route = _matchRoute(routes, fallback, combined, key);

	// The same page (same key) with another component is a replace that throws the page away.
	const type = route?.type;
	const last = useRef<{ key: string; type: unknown; path: string }>(undefined);
	useEffect(() => {
		const prev = last.current;
		if (prev && prev.key === key && prev.type !== type)
			console.error(
				`Router: the URL of one page changed from ${prev.path} to ${path.path}, and its route changed from ${_getName(prev.type)} to ${_getName(type)}, so the page mounts again. Use the same component for both routes.`,
			);
		last.current = { key, type, path: path.path };
	}, [key, type, path.path]);

	if (route) return <MetaContext value={combined}>{route}</MetaContext>;
	throw new NotFoundError("Tree route not found", { received: path });
}

function _matchRoute(
	routes: Routes,
	fallback: ReactElement | null | undefined,
	meta: MetaURL,
	key: string,
	path = meta.path,
	depth = 0,
): ReactElement | null | undefined {
	for (const [route, Route] of getProps(routes)) {
		// Try to match this path.
		const placeholders = matchPathTemplate(route, path);
		if (!placeholders) continue;

		// Skip falsy. Allows a route to be conditionally disabled by setting its value to `null` or `false`.
		if (!Route) continue;

		// String value is a redirect; re-run matching with the new path. Guard against infinite redirect loops by limiting depth.
		if (typeof Route === "string") {
			if (depth > 10) throw new UnexpectedError("Infinite redirect loop", { received: route, expected: path, caller: _matchRoute });
			// `placeholders` are already decoded by `matchPathTemplate`, so re-encode them into the redirect path with `renderPathTemplate` — the symmetric partner of the match above.
			return _matchRoute(routes, fallback, meta, key, renderPathTemplate(Route, placeholders), depth + 1);
		}

		// React element — render as-is.
		if (typeof Route !== "function") return Route;

		// Component — render with merged URL query params and route placeholders as props (placeholders win on conflict).
		return <Route key={key} {...meta.params} {...placeholders} />;
	}

	// No match, try the fallback.
	if (fallback !== undefined) return fallback;

	// Fallback is undefined, throw a `NotFoundError`
	throw new NotFoundError("No matching route found", { received: path, caller: _matchRoute });
}

/** The name of a route component, for a log message. */
function _getName(type: unknown): string {
	return typeof type === "function" ? type.name || "an anonymous component" : String(type);
}
