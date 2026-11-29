import { describe, expect, test } from "bun:test";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SECONDARY_DELAY, type SecondaryCallback, useSecondary } from "shelving/ui";

/** A fake element: an `EventTarget` with a `style`. */
type FakeElement = EventTarget & { style: CSSStyleDeclaration & Record<string, string> };

/** Render `useSecondary()` once, attach its ref to a fake element, and return the element and the detach function. */
function attach(onSecondary: SecondaryCallback | undefined): { element: FakeElement; detach: (() => void) | undefined } {
	let ref: ((element: HTMLElement | null) => (() => void) | undefined) | undefined;
	function Probe(): ReactElement {
		ref = useSecondary(onSecondary);
		return <span />;
	}
	renderToStaticMarkup(<Probe />);
	const props: Record<string, string> = {};
	const style = {
		userSelect: "",
		getPropertyValue: (name: string) => props[name] ?? "",
		setProperty: (name: string, value: string) => {
			props[name] = value;
		},
		props,
	};
	const element = Object.assign(new EventTarget(), { style }) as unknown as FakeElement;
	const detach = ref?.(element as unknown as HTMLElement);
	return { element, detach };
}

/** A fake pointer event. */
function pointer(type: string, x = 0, y = 0): Event {
	return Object.assign(new Event(type, { cancelable: true }), { pointerType: "touch", button: 0, clientX: x, clientY: y });
}

describe("useSecondary()", () => {
	test("does nothing with no handler", () => {
		const { element, detach } = attach(undefined);
		expect(detach).toBeUndefined();
		const event = new Event("contextmenu", { cancelable: true });
		element.dispatchEvent(event);
		expect(event.defaultPrevented).toBe(false);
	});
	test("stops text selection while set, and puts it back after", () => {
		const { element, detach } = attach(() => undefined);
		expect(element.style.userSelect).toBe("none");
		expect(element.style.getPropertyValue("-webkit-touch-callout")).toBe("none");
		detach?.();
		expect(element.style.userSelect).toBe("");
		expect(element.style.getPropertyValue("-webkit-touch-callout")).toBe("");
	});
	test("a right click calls the handler and stops the browser menu", () => {
		let calls = 0;
		const { element } = attach(() => calls++);
		const event = new Event("contextmenu", { cancelable: true });
		element.dispatchEvent(event);
		expect(calls).toBe(1);
		expect(event.defaultPrevented).toBe(true);
	});
	test("a long press calls the handler once, then stops the click that ends it", async () => {
		let calls = 0;
		const { element } = attach(() => calls++);
		element.dispatchEvent(pointer("pointerdown"));
		await Bun.sleep(SECONDARY_DELAY + 50);
		expect(calls).toBe(1);
		// The native menu that some phones show during the long press does not call it again.
		element.dispatchEvent(new Event("contextmenu", { cancelable: true }));
		expect(calls).toBe(1);
		element.dispatchEvent(pointer("pointerup"));
		const click = new Event("click", { cancelable: true });
		element.dispatchEvent(click);
		expect(click.defaultPrevented).toBe(true);
	});
	test("a short tap does not call the handler or stop the click", async () => {
		let calls = 0;
		const { element } = attach(() => calls++);
		element.dispatchEvent(pointer("pointerdown"));
		element.dispatchEvent(pointer("pointerup"));
		await Bun.sleep(SECONDARY_DELAY + 50);
		expect(calls).toBe(0);
		const click = new Event("click", { cancelable: true });
		element.dispatchEvent(click);
		expect(click.defaultPrevented).toBe(false);
	});
	test("a press that moves does not count", async () => {
		let calls = 0;
		const { element } = attach(() => calls++);
		element.dispatchEvent(pointer("pointerdown", 0, 0));
		element.dispatchEvent(pointer("pointermove", 0, 20));
		await Bun.sleep(SECONDARY_DELAY + 50);
		expect(calls).toBe(0);
	});
	test("only the innermost element runs", () => {
		let inner = 0;
		let outer = 0;
		const a = attach(() => inner++);
		const b = attach(() => outer++);
		const event = new Event("contextmenu", { cancelable: true });
		a.element.dispatchEvent(event);
		b.element.dispatchEvent(event);
		expect(inner).toBe(1);
		expect(outer).toBe(0);
	});
	test("detach removes the listeners", () => {
		let calls = 0;
		const { element, detach } = attach(() => calls++);
		detach?.();
		element.dispatchEvent(new Event("contextmenu", { cancelable: true }));
		expect(calls).toBe(0);
	});
});
