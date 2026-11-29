import { useCallback, useRef } from "react";

/**
 * How long a press must last to count as a long press, in milliseconds.
 *
 * @see https://shelving.cc/ui/SECONDARY_DELAY
 */
export const SECONDARY_DELAY = 500;

/** How far a pointer can move (in px) before a press becomes a scroll or a drag, and stops counting. */
const SECONDARY_MOVE = 10;

/** The native events that an inner element already took, so an outer element with its own `onSecondary` does not run as well. */
const CLAIMED = new WeakSet<Event>();

/**
 * Handler for an `onSecondary` action: a right click, a long press, or the keyboard's menu key.
 * - Use it for the element's second action, for example to open its menu or to edit its title.
 *
 * @see https://shelving.cc/ui/SecondaryCallback
 */
export type SecondaryCallback = () => void;

/**
 * Get a ref that calls `onSecondary` when a person right-clicks the element, or presses and holds it, so every element does its second action the same way.
 * - Put the ref on the element: `<div ref={useSecondary(openMenu)} onClick={open}>`. `<Button>`, `<Card>` and `<Clickable>` do this for their `onSecondary` prop.
 * - A right click (or the keyboard's menu key) calls it at once, and the browser's own menu does not show.
 * - A press that lasts `SECONDARY_DELAY` (500ms) calls it. A press that moves (a scroll or a drag) does not count.
 * - The click that ends a long press is stopped, so the element's `onClick` (a short tap) does not run as well.
 * - Nested elements: only the innermost element with an `onSecondary` runs.
 * - While set, the element's text cannot be selected and iOS shows no link callout, so a long press does not select or preview.
 * - With no `onSecondary`, it does nothing, and the browser's menu shows as normal.
 *
 * @param onSecondary The handler to call, or `undefined` for none.
 * @returns A callback ref to put on the element.
 * @see https://shelving.cc/ui/useSecondary
 */
export function useSecondary(onSecondary: SecondaryCallback | undefined): (element: HTMLElement | null) => (() => void) | undefined {
	// Keep the latest handler, so the ref (and its listeners) only change when the handler is set or unset.
	const handler = useRef(onSecondary);
	handler.current = onSecondary;
	const enabled = !!onSecondary;
	return useCallback(
		(element: HTMLElement | null) => (element && enabled ? _listen(element, () => handler.current?.()) : undefined),
		[enabled],
	);
}

/** Add the listeners and the style to an element, and return a function that removes them. */
function _listen(element: HTMLElement, call: () => void): () => void {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let start: { x: number; y: number } | undefined;
	let fired = false;

	function cancel(): void {
		clearTimeout(timer);
		timer = undefined;
		start = undefined;
	}
	function fire(): void {
		cancel();
		fired = true;
		call();
	}
	function down(event: PointerEvent): void {
		fired = false;
		if (CLAIMED.has(event) || (event.pointerType === "mouse" && event.button !== 0)) return;
		CLAIMED.add(event);
		start = { x: event.clientX, y: event.clientY };
		timer = setTimeout(fire, SECONDARY_DELAY);
	}
	function move(event: PointerEvent): void {
		if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > SECONDARY_MOVE) cancel();
	}
	// A right click, the keyboard's menu key, and on some phones the long press itself.
	function menu(event: MouseEvent): void {
		event.preventDefault();
		if (CLAIMED.has(event)) return;
		CLAIMED.add(event);
		if (!fired) fire();
	}
	// Stop the click that ends a long press, before it reaches the element's own `onClick`.
	function click(event: MouseEvent): void {
		if (!fired) return;
		fired = false;
		event.preventDefault();
		event.stopPropagation();
	}

	const { style } = element;
	const old = [style.getPropertyValue("-webkit-touch-callout"), style.getPropertyValue("-webkit-user-select"), style.userSelect];
	style.setProperty("-webkit-touch-callout", "none");
	style.setProperty("-webkit-user-select", "none");
	style.userSelect = "none";
	element.addEventListener("pointerdown", down);
	element.addEventListener("pointermove", move);
	element.addEventListener("pointerup", cancel);
	element.addEventListener("pointercancel", cancel);
	element.addEventListener("pointerleave", cancel);
	element.addEventListener("contextmenu", menu);
	element.addEventListener("click", click, true);

	return () => {
		cancel();
		style.setProperty("-webkit-touch-callout", old[0] ?? "");
		style.setProperty("-webkit-user-select", old[1] ?? "");
		style.userSelect = old[2] ?? "";
		element.removeEventListener("pointerdown", down);
		element.removeEventListener("pointermove", move);
		element.removeEventListener("pointerup", cancel);
		element.removeEventListener("pointercancel", cancel);
		element.removeEventListener("pointerleave", cancel);
		element.removeEventListener("contextmenu", menu);
		element.removeEventListener("click", click, true);
	};
}
