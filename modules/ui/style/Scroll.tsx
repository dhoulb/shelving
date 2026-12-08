import { type ReactElement, type RefObject, useEffect, useRef, useState } from "react";
import { CloseIcon } from "shelving/icon/CloseIcon";
import { DownIcon } from "shelving/icon/DownIcon";
import { LoadingIcon } from "shelving/icon/LoadingIcon";
import { RetryIcon } from "shelving/icon/RetryIcon";
import { TickIcon } from "shelving/icon/TickIcon";
import { getDelay } from "../../util/async.js";
import { getButtonClass } from "../button/Button.js";
import { Icon } from "../misc/Icon.js";
import { getClass, getModuleClass } from "../util/css.js";
import type { ChildProps } from "../util/index.js";
import { useScrollToEvents } from "../util/scroll.js";
import SCROLLABLE_CSS from "./Scroll.module.css";

const SCROLL_HORIZONTAL_CLASS = getModuleClass(SCROLLABLE_CSS, "horizontal");
const SCROLL_VERTICAL_CLASS = getModuleClass(SCROLLABLE_CSS, "vertical");
const SCROLL_COVER_CLASS = getModuleClass(SCROLLABLE_CSS, "cover");
const SCROLL_REVERSE_CLASS = getModuleClass(SCROLLABLE_CSS, "reverse");
const SCROLL_PULL_CLASS = getModuleClass(SCROLLABLE_CSS, "pull");
const SCROLL_PULLING_CLASS = getModuleClass(SCROLLABLE_CSS, "pulling");
const SCROLL_HIDE_CLASS = getModuleClass(SCROLLABLE_CSS, "hide");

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
	/** Mark the main scroll area of the page: the root (`<html>`) stops scrolling while it shows, and it scrolls to the top on `scrollToTop()`, or to the bottom on `scrollToBottom()` when `reverse` (defaults to `false`). */
	main?: boolean | undefined;
	/** Call this when a person pulls the box down from the top and lets go, for example to load the page again. A spinner shows until it settles, then a tick. */
	onPull?: (() => Promise<void> | void) | undefined;
}

/** How far a pull goes, in pixels, before letting go calls `onPull`. */
const _PULL_DISTANCE = 64;

/** How far a finger moves before the pull decides if it goes down, in pixels (the same as `useSwipe()`). */
const _PULL_SLOP = 8;

/** Elements whose own touch handling a pull never takes over. */
const _PULL_FIELDS = "input, textarea, select, [contenteditable]";

/** How long the tick (or the error) shows after `onPull` settles, before the button slides away, in milliseconds. */
const _PULL_RESULT = 600;

/** How long the button takes to slide away, in milliseconds (`--duration-normal`). */
const _PULL_HIDE = 300;

/**
 * The state of a pull.
 * - `pull`: the person pulls, but not far enough yet (a down arrow).
 * - `ready`: pulled far enough, so letting go calls `onPull` (a refresh arrow, and the `solid` look).
 * - `busy`: `onPull` runs (a spinner).
 * - `success`: `onPull` resolved (a green tick, `TickIcon`), and the button slides away.
 * - `error`: `onPull` rejected (a red cross, `CloseIcon`), and the button slides away.
 */
type PullState = "pull" | "ready" | "busy" | "success" | "error";

/**
 * Track a pull down from the top of the scroll box `ref`, and call `onPull` when the person lets go past `_PULL_DISTANCE`.
 * - Writes how far the box is pulled to `--scroll-pull-progress` on the box, from 0 to 1 (half the finger's move, divided by `_PULL_DISTANCE`).
 * - Returns the state of the pull. It changes only a few times in a pull, so the page renders again only then.
 * - A pull starts only at the top of the box, only with one finger that moves down (not sideways), not on a field, and not before the last pull has slid away.
 * - A rejection from `onPull` is reported on the console.
 */
function usePull(ref: RefObject<HTMLDivElement | null>, onPull: (() => Promise<void> | void) | undefined): PullState {
	const [state, setState] = useState<PullState>("pull");
	const pull = useRef(onPull);
	pull.current = onPull;
	const enabled = !!onPull;
	useEffect(() => {
		const element = ref.current;
		if (!element || !enabled) return;
		// Like `useSwipe()`, write the position straight to the scroll box, so a finger move never renders the page again.
		// The content moves down with the finger, and the button shows in the gap above it.
		// `hide` slides both back up with a transition. At 0 neither moves, and the button is hidden.
		const setProgress = (progress: number, hide = false) => {
			element.style.setProperty("--scroll-pull-progress", String(progress));
			if (SCROLL_PULLING_CLASS) element.classList.toggle(SCROLL_PULLING_CLASS, !!progress || hide);
			if (SCROLL_HIDE_CLASS) element.classList.toggle(SCROLL_HIDE_CLASS, hide);
		};
		let running = false;
		let start: { readonly x: number; readonly y: number } | undefined;
		let engaged = false;
		let moved = 0;
		const onStart = (e: TouchEvent) => {
			const touch = e.touches[0];
			const field = e.target instanceof Element && e.target.closest(_PULL_FIELDS);
			start =
				!running && !field && touch && e.touches.length === 1 && element.scrollTop <= 0
					? { x: touch.clientX, y: touch.clientY }
					: undefined;
			engaged = false;
			moved = 0;
		};
		const onMove = (e: TouchEvent) => {
			const touch = e.touches[0];
			if (!start || !touch) return;
			const dx = touch.clientX - start.x;
			const dy = touch.clientY - start.y;
			// Like `useSwipe()`, wait until the finger moves past the slop, then lock the direction: a pull only goes down.
			// A sideways move (a tab swipe, a back swipe) or a second finger never starts a pull.
			if (!engaged) {
				if (Math.hypot(dx, dy) < _PULL_SLOP) return;
				if (e.touches.length !== 1 || dy <= Math.abs(dx) || element.scrollTop > 0) {
					start = undefined;
					return;
				}
				engaged = true;
			}
			moved = Math.min(Math.max(0, dy / 2 / _PULL_DISTANCE), 1);
			setProgress(moved);
			setState(moved >= 1 ? "ready" : "pull"); // Renders only when the state changes.
		};
		const onEnd = async () => {
			if (!engaged) return;
			const pulled = moved >= 1;
			start = undefined;
			engaged = false;
			moved = 0;
			if (!pulled) return setProgress(0);
			running = true;
			setState("busy");
			try {
				await pull.current?.();
				setState("success");
			} catch (reason) {
				console.error(reason);
				setState("error");
			}
			await getDelay(_PULL_RESULT);
			setProgress(0, true);
			await getDelay(_PULL_HIDE);
			setProgress(0);
			setState("pull");
			running = false;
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
	return state;
}

/** How many `<Scroll main>` boxes show now. The root is locked while there is one or more. */
let _locks = 0;

/**
 * Lock the root (`<html>`) while `lock` is true, so only the main scroll box scrolls, and the root does not scroll or drag.
 * - Sets `data-scroll-lock` on `<html>`. The rules for it are in `Scroll.module.css`, and the layouts read it to turn into a fixed frame.
 * - It is an effect, so a page hidden in a `<RouteCache>` lets go of its lock until it shows again.
 * - It counts the boxes that hold a lock, so two pages in a transition do not unlock the root too early.
 * - It is on `<html>`, not `<body>`: iOS Safari ignores `overflow` on `<body>` for touch.
 */
function useScrollLock(lock: boolean): void {
	useEffect(() => {
		if (!lock) return;
		const root = document.documentElement;
		_locks++;
		root.toggleAttribute("data-scroll-lock", true);
		return () => {
			_locks--;
			if (!_locks) root.toggleAttribute("data-scroll-lock", false);
		};
	}, [lock]);
}

/** The icon in the pull button for each state. */
const _PULL_ICONS: { readonly [K in PullState]: ReactElement } = {
	pull: <Icon icon={DownIcon} />,
	ready: <Icon icon={RetryIcon} />,
	busy: <Icon icon={LoadingIcon} />,
	success: <Icon icon={TickIcon} />,
	error: <Icon icon={CloseIcon} />,
};

/**
 * Wrap children in a scrollable container with horizontal and/or vertical scrolling enabled.
 * - With `cover`, it fills a layout's content slot, so each page in a `<RouteCache>` scrolls in its own box.
 * - With `main`, it is the page's main scroll area: the root (`<html>`) stops scrolling while it shows, and `scrollToTop()` scrolls it to the top, or `scrollToBottom()` to the bottom when `reverse`.
 * - With `onPull`, a pull down from the top shows a round button, and letting go past 64px calls `onPull` (pull to refresh).
 *
 * @returns A `<div>` element with the computed scroll class.
 * @kind component
 * @see https://shelving.cc/ui/Scroll
 */
export function Scroll({ children, main = false, onPull, ...props }: ScrollComponentProps): ReactElement {
	const ref = useRef<HTMLDivElement>(null);
	useScrollToEvents(ref, main, props.reverse);
	useScrollLock(main);
	const state = usePull(ref, onPull);
	return (
		<div ref={ref} className={getScrollClass(props)}>
			{onPull && (
				<div className={SCROLL_PULL_CLASS} aria-hidden="true">
					<span
						className={getButtonClass({
							round: true,
							solid: state !== "pull",
							status: state === "success" ? "success" : state === "error" ? "error" : undefined,
						})}
					>
						{_PULL_ICONS[state]}
					</span>
				</div>
			)}
			{children}
		</div>
	);
}
