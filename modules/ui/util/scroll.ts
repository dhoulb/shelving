import { type RefObject, useEffect, useRef } from "react";
import type { Callback } from "../../util/function.js";
import type { Nullish } from "../../util/null.js";

/**
 * Fire callbacks when a referenced element enters or leaves the visible scrolling area.
 *
 * - Returns a `ref` to attach to the element you want to observe — typically the last item in a scrolling list, for infinite-scroll loading.
 * - Uses an `IntersectionObserver` with a full-visibility threshold and disconnects it on unmount or when callbacks change.
 *
 * @param onEnter Called when the element becomes fully visible.
 * @param onLeave Called when the element stops being fully visible.
 * @returns A React `ref` to attach to the element to observe.
 * @example const ref = useScrollIntersect(loadMore); return <div ref={ref} />;
 * @see https://shelving.cc/ui/useScrollIntersect
 */
export function useScrollIntersect<T extends HTMLElement>(onEnter?: Nullish<Callback>, onLeave?: Nullish<Callback>): RefObject<T | null> {
	const ref = useRef<T | null>(null);
	useEffect(() => {
		const el = ref.current;
		if (el) {
			const observer = new IntersectionObserver(
				([entry]) => {
					if (entry) {
						if (entry.isIntersecting) onEnter?.();
						if (!entry.isIntersecting) onLeave?.();
					}
				},
				{ threshold: [1] },
			);
			observer.observe(el);
			return () => observer.disconnect();
		}
	}, [onEnter, onLeave]);
	return ref;
}

/**
 * Find the most-visible entry in a list of `IntersectionObserverEntry` objects.
 *
 * - Returns the entry with the highest `intersectionRatio`, or `undefined` for an empty list.
 *
 * @param entries The observer entries to compare (e.g. from an `IntersectionObserver` callback).
 * @returns The entry with the largest visible ratio, or `undefined` when `entries` is empty.
 * @example getMostVisibleObserverEntry(entries)?.target;
 * @see https://shelving.cc/ui/getMostVisibleObserverEntry
 */
export function getMostVisibleObserverEntry(entries: IntersectionObserverEntry[]): IntersectionObserverEntry | undefined {
	return entries.reduce<IntersectionObserverEntry | undefined>(_reduceMostVisibleObserverEntry, undefined);
}
function _reduceMostVisibleObserverEntry(
	mostVisible: IntersectionObserverEntry | undefined,
	current: IntersectionObserverEntry,
): IntersectionObserverEntry | undefined {
	return mostVisible && mostVisible.intersectionRatio > current.intersectionRatio ? mostVisible : current;
}

/** Window event that `scrollToTop()` sends to the main scroll area. */
const SCROLL_TOP_EVENT = "shelving:scroll-top";

/** Window event that `scrollToBottom()` sends to the main scroll area. */
const SCROLL_BOTTOM_EVENT = "shelving:scroll-bottom";

/**
 * Scroll the page to the top.
 * - Scrolls the window, and sends an event that the visible `<Scroll main>` box listens for.
 * - A `<Scroll main reverse>` box (for example a chat) ignores it, and listens for `scrollToBottom()` instead.
 * - Use it for a tap on the status bar, or a tap on the current tab.
 *
 * @example window.addEventListener("statusTap", scrollToTop);
 * @see https://shelving.cc/ui/scrollToTop
 */
export function scrollToTop(): void {
	if (typeof window === "undefined") return;
	window.scrollTo({ top: 0, behavior: "smooth" });
	window.dispatchEvent(new Event(SCROLL_TOP_EVENT));
}

/**
 * Scroll the page to the bottom.
 * - Sends an event that the visible `<Scroll main reverse>` box (for example a chat) listens for.
 * - Use it for a "go to the end" button in a chat.
 *
 * @example <Button onClick={scrollToBottom}>Newest</Button>
 * @see https://shelving.cc/ui/scrollToBottom
 */
export function scrollToBottom(): void {
	if (typeof window === "undefined") return;
	window.dispatchEvent(new Event(SCROLL_BOTTOM_EVENT));
}

/**
 * Scroll a box to its top (or its bottom, when `reverse`) each time `scrollToTop()` (or `scrollToBottom()`) is called.
 * - The listener is an effect, so a page hidden in a `<RouteCache>` stops listening until it shows again.
 *
 * @param ref The box to scroll.
 * @param listen Listen for the event (for example only for the main scroll area).
 * @param reverse Listen for `scrollToBottom()` and scroll to the bottom, instead of `scrollToTop()` and the top.
 * @see https://shelving.cc/ui/useScrollToEvents
 */
export function useScrollToEvents(ref: RefObject<HTMLElement | null>, listen = true, reverse = false): void {
	useEffect(() => {
		if (!listen) return;
		const onScroll = () => {
			// `scrollHeight` is past the end, so the browser stops at the bottom. In a reverse box (`column-reverse`) the bottom is 0.
			ref.current?.scrollTo({ top: reverse ? ref.current.scrollHeight : 0, behavior: "smooth" });
		};
		const event = reverse ? SCROLL_BOTTOM_EVENT : SCROLL_TOP_EVENT;
		window.addEventListener(event, onScroll);
		return () => window.removeEventListener(event, onScroll);
	}, [ref, listen, reverse]);
}
