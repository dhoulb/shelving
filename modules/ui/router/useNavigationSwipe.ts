import { useRef } from "react";
import { requireMeta } from "../misc/MetaContext.js";
import { useSwipe } from "../transition/useSwipe.js";
import { requireNavigation } from "./NavigationContext.js";
import type { NavigationDirection, NavigationPreview } from "./NavigationSequence.js";

/** How far from the edge of the screen a swipe can start, in pixels. */
const _EDGE = 24;

/** Swipe from the edge of the screen to move one page in the current stack, by scrubbing its normal slide (`NavigationSequence.preview()`). */
export function useNavigationSwipe(direction: NavigationDirection): void {
	const nav = requireNavigation();
	const { url } = requireMeta();
	const previewRef = useRef<NavigationPreview | undefined>(undefined);

	useSwipe(document, {
		direction: direction === "back" ? "right" : "left",
		edge: _EDGE,
		ignore: "nav",
		start: () => {
			// While the next page still loads, the page on screen is not where the history is, so there is nothing to swipe yet.
			if (url?.href !== nav.url.href) return false;
			previewRef.current = nav.preview(direction);
			return !!previewRef.current;
		},
		cancel: () => previewRef.current?.cancel(),
		commit: () => previewRef.current?.commit(),
	});
}
