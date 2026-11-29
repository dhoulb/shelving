import { describe, expect, test } from "bun:test";
import type { MouseEvent, PointerEvent, ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Button, Card, CONTEXT_PRESS_DELAY, type ContextCallback, type ContextPressProps, useContextPress } from "shelving/ui";

/** Render `useContextPress()` once, and return the props it made. */
function getPressProps(onContext: ContextCallback | undefined): ContextPressProps {
	let props: ContextPressProps = {};
	function Probe(): ReactElement {
		props = useContextPress(onContext);
		return <span />;
	}
	renderToStaticMarkup(<Probe />);
	return props;
}

/** A fake pointer event, with a fresh native event unless one is given. */
function getPointer(x = 0, y = 0, nativeEvent: Event = new Event("pointerdown")): PointerEvent {
	return { pointerType: "touch", button: 0, clientX: x, clientY: y, nativeEvent } as unknown as PointerEvent;
}

/** A fake mouse event that records `preventDefault()` and `stopPropagation()`. */
function getMouse(nativeEvent: Event = new Event("contextmenu")): MouseEvent & { prevented: boolean; stopped: boolean } {
	const event = {
		nativeEvent,
		prevented: false,
		stopped: false,
		preventDefault: () => {
			event.prevented = true;
		},
		stopPropagation: () => {
			event.stopped = true;
		},
	};
	return event as unknown as MouseEvent & { prevented: boolean; stopped: boolean };
}

describe("useContextPress()", () => {
	test("returns no props with no handler", () => {
		expect(getPressProps(undefined)).toEqual({});
	});
	test("a right click calls the handler and stops the browser menu", () => {
		let calls = 0;
		const props = getPressProps(() => calls++);
		const event = getMouse();
		props.onContextMenu?.(event);
		expect(calls).toBe(1);
		expect(event.prevented).toBe(true);
	});
	test("a long press calls the handler, then stops the click that ends it", async () => {
		let calls = 0;
		const props = getPressProps(() => calls++);
		props.onPointerDown?.(getPointer());
		await Bun.sleep(CONTEXT_PRESS_DELAY + 50);
		expect(calls).toBe(1);
		// The native menu that some phones show during the long press does not call it again.
		props.onContextMenu?.(getMouse());
		expect(calls).toBe(1);
		props.onPointerUp?.();
		const click = getMouse(new Event("click"));
		props.onClickCapture?.(click);
		expect(click.prevented).toBe(true);
		expect(click.stopped).toBe(true);
	});
	test("a short tap does not call the handler or stop the click", async () => {
		let calls = 0;
		const props = getPressProps(() => calls++);
		props.onPointerDown?.(getPointer());
		props.onPointerUp?.();
		await Bun.sleep(CONTEXT_PRESS_DELAY + 50);
		expect(calls).toBe(0);
		const click = getMouse(new Event("click"));
		props.onClickCapture?.(click);
		expect(click.prevented).toBe(false);
	});
	test("a press that moves does not count", async () => {
		let calls = 0;
		const props = getPressProps(() => calls++);
		props.onPointerDown?.(getPointer(0, 0));
		props.onPointerMove?.(getPointer(0, 20));
		await Bun.sleep(CONTEXT_PRESS_DELAY + 50);
		expect(calls).toBe(0);
	});
	test("only the innermost element runs", () => {
		let inner = 0;
		let outer = 0;
		const innerProps = getPressProps(() => inner++);
		const outerProps = getPressProps(() => outer++);
		const native = new Event("contextmenu");
		innerProps.onContextMenu?.(getMouse(native));
		outerProps.onContextMenu?.(getMouse(native));
		expect(inner).toBe(1);
		expect(outer).toBe(0);
	});
});

describe("onContext", () => {
	test("stops text selection on a button", () => {
		const html = renderToStaticMarkup(
			<Button onClick={() => undefined} onContext={() => undefined}>
				Go
			</Button>,
		);
		expect(html).toMatch(/^<button[^>]*style="[^"]*user-select:none/);
	});
	test("goes on the whole card", () => {
		const html = renderToStaticMarkup(<Card onContext={() => undefined}>Content</Card>);
		expect(html).toMatch(/^<article[^>]*style="[^"]*user-select:none/);
	});
	test("adds nothing without a handler", () => {
		expect(renderToStaticMarkup(<Button onClick={() => undefined}>Go</Button>)).not.toContain("style=");
	});
});
