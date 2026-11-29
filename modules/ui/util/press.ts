import { type CSSProperties, type MouseEvent, type PointerEvent, useRef } from "react";

/**
 * How long a press must last to count as a long press, in milliseconds.
 *
 * @see https://shelving.cc/ui/CONTEXT_PRESS_DELAY
 */
export const CONTEXT_PRESS_DELAY = 500;

/** How far a pointer can move (in px) before a press becomes a scroll or a drag, and stops counting. */
const CONTEXT_PRESS_MOVE = 10;

/** The native events that an inner element already took, so an outer element with its own `onContext` does not run as well. */
const CLAIMED = new WeakSet<Event>();

/**
 * Handler for an `onContext` event: a right click, a long press, or the keyboard's menu key.
 * - Use it to open a menu for the element, in place of a "More" button.
 *
 * @see https://shelving.cc/ui/ContextCallback
 */
export type ContextCallback = () => void;

/**
 * Props that `useContextPress()` returns, to spread on an element.
 *
 * @see https://shelving.cc/ui/ContextPressProps
 */
export interface ContextPressProps {
	readonly onPointerDown?: ((event: PointerEvent) => void) | undefined;
	readonly onPointerMove?: ((event: PointerEvent) => void) | undefined;
	readonly onPointerUp?: (() => void) | undefined;
	readonly onPointerCancel?: (() => void) | undefined;
	readonly onPointerLeave?: (() => void) | undefined;
	readonly onContextMenu?: ((event: MouseEvent) => void) | undefined;
	readonly onClickCapture?: ((event: MouseEvent) => void) | undefined;
	readonly style?: CSSProperties | undefined;
}

/** The style for an element with an `onContext`: a long press must not select text or show the iOS link callout. */
const CONTEXT_PRESS_STYLE: CSSProperties = { WebkitTouchCallout: "none", WebkitUserSelect: "none", userSelect: "none" };

/**
 * Call `onContext` when a person right-clicks an element, or presses and holds it, so every element opens its menu the same way.
 * - Spread the result on the element: `<div {...useContextPress(open)}>`. `<Button>`, `<Card>` and `<Clickable>` do this for their `onContext` prop.
 * - A right click (or the keyboard's menu key) runs `onContext` at once, and the browser's own menu does not show.
 * - A press that lasts `CONTEXT_PRESS_DELAY` (500ms) runs `onContext`. A press that moves (a scroll or a drag) does not count.
 * - The click that ends a long press is stopped, so the element's `onClick` (a short tap) does not run as well.
 * - Nested elements: only the innermost element with an `onContext` runs.
 * - The returned `style` stops text selection and the iOS link callout. Merge it if the element has a `style` of its own.
 * - With no `onContext`, it returns no props, and the browser's menu shows as normal.
 *
 * @param onContext The handler to call, or `undefined` for none.
 * @returns The props to spread on the element.
 * @see https://shelving.cc/ui/useContextPress
 */
export function useContextPress(onContext: ContextCallback | undefined): ContextPressProps {
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
	const start = useRef<{ x: number; y: number }>(undefined);
	const fired = useRef(false);

	if (!onContext) return {};

	function cancel(): void {
		clearTimeout(timer.current);
		timer.current = undefined;
		start.current = undefined;
	}
	function fire(): void {
		cancel();
		fired.current = true;
		onContext?.();
	}

	return {
		onPointerDown: event => {
			fired.current = false;
			if (CLAIMED.has(event.nativeEvent) || (event.pointerType === "mouse" && event.button !== 0)) return;
			CLAIMED.add(event.nativeEvent);
			start.current = { x: event.clientX, y: event.clientY };
			timer.current = setTimeout(fire, CONTEXT_PRESS_DELAY);
		},
		onPointerMove: event => {
			if (!start.current) return;
			if (Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y) > CONTEXT_PRESS_MOVE) cancel();
		},
		onPointerUp: cancel,
		onPointerCancel: cancel,
		onPointerLeave: cancel,
		// A right click, the keyboard's menu key, and on some phones the long press itself.
		onContextMenu: event => {
			event.preventDefault();
			if (CLAIMED.has(event.nativeEvent)) return;
			CLAIMED.add(event.nativeEvent);
			if (!fired.current) fire();
		},
		onClickCapture: event => {
			if (!fired.current) return;
			fired.current = false;
			event.preventDefault();
			event.stopPropagation();
		},
		style: CONTEXT_PRESS_STYLE,
	};
}
