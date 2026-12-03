import { type CSSProperties, type ReactElement, type RefObject, useEffect, useRef, useState } from "react";
import { LOADING } from "../misc/Icon.js";
import { getClass, getModuleClass } from "../util/css.js";
import type { ChildProps } from "../util/index.js";
import { useScrollToEvents } from "../util/scroll.js";
import SCROLLABLE_CSS from "./Scroll.module.css";

const SCROLL_HORIZONTAL_CLASS = getModuleClass(SCROLLABLE_CSS, "horizontal");
const SCROLL_VERTICAL_CLASS = getModuleClass(SCROLLABLE_CSS, "vertical");
const SCROLL_COVER_CLASS = getModuleClass(SCROLLABLE_CSS, "cover");
const SCROLL_REVERSE_CLASS = getModuleClass(SCROLLABLE_CSS, "reverse");
const SCROLL_PULL_CLASS = getModuleClass(SCROLLABLE_CSS, "pull");

/**
 * Variant props for a scroll region: which axes scroll, plus `cover` and `reverse`.
 *
 * @see https://shelving.cc/ui/ScrollVariants
 */
export interface ScrollVariants {
	/** Vertical scrolling (defaults to `false`). */
	vertical?: boolean | undefined;
	/** Horizontal scrolling (defaults to `false`). */
	horizontal?: boolean | undefined;
	/** Cover the nearest positioned ancestor (`position: absolute; inset: 0`), for example a layout's content slot (defaults to `false`). */
	cover?: boolean | undefined;
	/** Start at the end and stay there as the content grows, for example a chat (defaults to `false`). Put the content in one child. */
	reverse?: boolean | undefined;
}

/**
 * Get the scroll class for a component from its `horizontal`, `vertical`, `cover` and `reverse` variant props.
 *
 * @returns The combined scroll class string (empty when neither axis is enabled).
 * @example getScrollClass({ horizontal: true }) // "horizontal"
 * @see https://shelving.cc/ui/getScrollClass
 */
export function getScrollClass({ horizontal, vertical, cover, reverse }: ScrollVariants): string {
	return getClass(
		horizontal && SCROLL_HORIZONTAL_CLASS, //
		vertical && SCROLL_VERTICAL_CLASS,
		cover && SCROLL_COVER_CLASS,
		reverse && SCROLL_REVERSE_CLASS,
	);
}

/**
 * Props for the `Scroll` component — children plus scroll-axis variants.
 *
 * @see https://shelving.cc/ui/ScrollComponentProps
 */
export interface ScrollComponentProps extends ChildProps, ScrollVariants {
	/** Mark the main scroll area of the page: it scrolls to the top on `scrollToTop()`, or to the bottom on `scrollToBottom()` when `reverse` (defaults to `false`). */
	main?: boolean | undefined;
	/** Call this when a person pulls the box down from the top and lets go, for example to load the page again. The spinner stays until it resolves. */
	onPull?: (() => Promise<void> | void) | undefined;
}

/** How far a pull goes, in pixels, before letting go calls `onPull`. */
const _PULL_DISTANCE = 64;

/**
 * Track a pull down from the top of the scroll box `ref`, and call `onPull` when the person lets go past `_PULL_DISTANCE`.
 * - Returns how far the box is pulled, from 0 to 1 (half the finger's move, divided by `_PULL_DISTANCE`). It stays at 1 while `onPull` runs.
 * - A pull starts only at the top of the box, only with a touch, and not while `onPull` runs.
 * - A rejection from `onPull` is reported on the console, and the spinner goes away.
 */
function usePull(ref: RefObject<HTMLDivElement | null>, onPull: (() => Promise<void> | void) | undefined): number {
	const [progress, setProgress] = useState(0);
	const pull = useRef(onPull);
	pull.current = onPull;
	const enabled = !!onPull;
	useEffect(() => {
		const element = ref.current;
		if (!element || !enabled) return;
		let running = false;
		let start: number | undefined;
		let moved = 0;
		const onStart = (e: TouchEvent) => {
			start = !running && element.scrollTop <= 0 ? e.touches[0]?.clientY : undefined;
			moved = 0;
		};
		const onMove = (e: TouchEvent) => {
			const y = e.touches[0]?.clientY;
			if (start === undefined || y === undefined) return;
			if (element.scrollTop > 0) start = undefined;
			moved = start === undefined ? 0 : Math.min(Math.max(0, (y - start) / 2 / _PULL_DISTANCE), 1);
			setProgress(moved);
		};
		const onEnd = async () => {
			if (start === undefined && !moved) return;
			const pulled = moved >= 1;
			start = undefined;
			moved = 0;
			if (!pulled) return setProgress(0);
			running = true;
			try {
				await pull.current?.();
			} catch (reason) {
				console.error(reason);
			} finally {
				running = false;
				setProgress(0);
			}
		};
		element.addEventListener("touchstart", onStart, { passive: true });
		element.addEventListener("touchmove", onMove, { passive: true });
		element.addEventListener("touchend", onEnd);
		element.addEventListener("touchcancel", onEnd);
		return () => {
			element.removeEventListener("touchstart", onStart);
			element.removeEventListener("touchmove", onMove);
			element.removeEventListener("touchend", onEnd);
			element.removeEventListener("touchcancel", onEnd);
		};
	}, [ref, enabled]);
	return progress;
}

/**
 * Wrap children in a scrollable container with horizontal and/or vertical scrolling enabled.
 * - With `cover`, it fills a layout's content slot, so each page in a `<RouteCache>` scrolls in its own box.
 * - With `main`, it is the page's main scroll area: `scrollToTop()` scrolls it to the top, or `scrollToBottom()` to the bottom when `reverse`.
 * - With `onPull`, a pull down from the top shows a spinner, and letting go past 64px calls `onPull` (pull to refresh).
 *
 * @returns A `<div>` element with the computed scroll class.
 * @kind component
 * @see https://shelving.cc/ui/Scroll
 */
export function Scroll({ children, main = false, onPull, ...props }: ScrollComponentProps): ReactElement {
	const ref = useRef<HTMLDivElement>(null);
	useScrollToEvents(ref, main, props.reverse);
	const progress = usePull(ref, onPull);
	return (
		<div ref={ref} className={getScrollClass(props)}>
			{!!progress && (
				<div className={SCROLL_PULL_CLASS} style={{ "--scroll-pull-progress": progress } as CSSProperties}>
					<div>{LOADING}</div>
				</div>
			)}
			{children}
		</div>
	);
}
