import { describe, expect, test } from "bun:test";
import type { ReactElement } from "react";
import { DateInput, FileInput, ImageInput, NumberInput, Popover, SelectInput, TextareaInput, TextInput } from "shelving/ui";
import { PASSTHROUGH } from "shelving/util/function";

/** The props of the rendered element that the tests read. */
interface _ElementProps {
	readonly onInput?: unknown;
	readonly onChange?: unknown;
}

describe("value inputs", () => {
	// React's `onChange` already fires for each native `input` event, so a second `onInput` handler would call `onValue()` twice.
	const elements: [string, ReactElement][] = [
		["TextInput", TextInput({ name: "x", onValue: PASSTHROUGH })],
		["TextareaInput", TextareaInput({ name: "x", rows: 3, onValue: PASSTHROUGH })],
		["NumberInput", NumberInput({ name: "x", onValue: PASSTHROUGH })],
		["DateInput", DateInput({ name: "x", onValue: PASSTHROUGH })],
		["FileInput", FileInput({ name: "x", onValue: PASSTHROUGH })],
	];
	for (const [label, element] of elements) {
		test(`${label} listens to change only, so it calls onValue once per edit`, () => {
			const props = element.props as _ElementProps;
			expect(props.onChange).toBeFunction();
			expect(props.onInput).toBeUndefined();
		});
	}
});

describe("FileInput", () => {
	test("calls onValue once for the picked file", () => {
		const values: (string | File | undefined)[] = [];
		const file = new File(["abc"], "a.txt");
		const element = FileInput({ name: "x", onValue: v => void values.push(v) });
		(element.props as { onChange(e: { currentTarget: { files: File[] } }): void }).onChange({ currentTarget: { files: [file] } });
		expect(values).toEqual([file]);
	});
});

describe("ImageInput", () => {
	type _Element = ReactElement<{ children: ReactElement<{ children: ReactElement[] }>[] }>;
	function _parts(element: ReactElement) {
		const [label, clear] = (element as _Element).props.children;
		const [shown, input] = (label as ReactElement<{ children: ReactElement[] }>).props.children;
		return {
			shown: shown as ReactElement<Record<string, unknown>>,
			input: input as ReactElement<Record<string, unknown>>,
			clear: clear as unknown as ReactElement<Record<string, unknown>> | false | undefined,
		};
	}
	test("shows the Choose… button and no clear button when empty", () => {
		const { shown, clear } = _parts(ImageInput({ name: "x", onValue: PASSTHROUGH }));
		expect(shown.type).toBe("span");
		expect(shown.props.children).toBe("Choose…");
		expect(clear).toBeFalsy();
	});
	test("shows the image and a clear button for a URL value", () => {
		const { shown, clear } = _parts(ImageInput({ name: "x", value: "https://x.com/a.jpg", onValue: PASSTHROUGH }));
		expect(shown.props.value).toBe("https://x.com/a.jpg");
		expect(clear).toBeTruthy();
	});
	test("calls onValue with the picked file, and with undefined on clear", () => {
		const values: (File | undefined)[] = [];
		const file = new File(["abc"], "a.jpg");
		const { input, clear } = _parts(ImageInput({ name: "x", value: "https://x.com/a.jpg", onValue: v => void values.push(v) }));
		(input.props.onChange as (e: { currentTarget: { files: File[] } }) => void)({ currentTarget: { files: [file] } });
		((clear as ReactElement<Record<string, unknown>>).props.onClick as (e: unknown) => void)({ currentTarget: { parentElement: null } });
		expect(values).toEqual([file, undefined]);
	});
});

describe("SelectInput", () => {
	/** The `[type, key or label]` of each child of a rendered select, with an optgroup's options after it. */
	function _getChildren(element: ReactElement): string[] {
		const out: string[] = [];
		const children = (element.props as { children: unknown[] }).children.flat();
		for (const c of children) {
			if (!c || typeof c !== "object") continue;
			const el = c as ReactElement<{ value?: string; label?: string; children?: unknown }>;
			if (el.type === "optgroup") {
				out.push(`group:${el.props.label}`);
				for (const o of [el.props.children].flat()) if (o) out.push(`option:${(o as ReactElement<{ value: string }>).props.value}`);
			} else out.push(`option:${el.props.value}`);
		}
		return out;
	}
	test("shows options in no group first, then each group as an optgroup", () => {
		const element = SelectInput<string>({
			name: "x",
			required: true,
			value: "a",
			options: { a: "A", b: "B", c: "C", d: "D" },
			groups: { Second: ["d", "b"], Missing: ["z"] },
			onValue: PASSTHROUGH,
		});
		expect(_getChildren(element)).toEqual(["option:a", "option:c", "group:Second", "option:d", "option:b", "group:Missing"]);
	});
	test("shows a flat list with no groups", () => {
		const element = SelectInput<string>({ name: "x", required: true, value: "a", options: { a: "A", b: "B" }, onValue: PASSTHROUGH });
		expect(_getChildren(element)).toEqual(["option:a", "option:b"]);
	});
});

describe("Popover", () => {
	/** Call the popover's `onBlur` as if focus moved from inside it to `next`. */
	function _blur(open: boolean, next: "inside" | "outside" | "nothing"): number {
		let closes = 0;
		const element = Popover({ open, onClose: () => void closes++, children: ["Trigger", "Panel"] });
		const inside = {};
		const currentTarget = { contains: (el: unknown) => el === inside };
		const relatedTarget = next === "inside" ? inside : next === "outside" ? {} : null;
		(element.props as { onBlur(e: unknown): void }).onBlur({ currentTarget, relatedTarget });
		return closes;
	}
	test("closes when focus leaves it while open", () => {
		expect(_blur(true, "outside")).toBe(1);
		expect(_blur(true, "nothing")).toBe(1);
	});
	test("stays open when focus moves inside it", () => {
		expect(_blur(true, "inside")).toBe(0);
	});
	test("does nothing when closed, so Tab can move past it", () => {
		expect(_blur(false, "outside")).toBe(0);
		expect(_blur(false, "nothing")).toBe(0);
	});

	/** Call the popover's `onKeyDown` with `key`, and say what it did to the event. */
	function _key(open: boolean, key: string, withClose = true) {
		let closes = 0;
		let prevented = false;
		let stopped = false;
		const onClose = withClose ? () => void closes++ : undefined;
		const element = Popover({ open, ...(onClose && { onClose }), children: ["Trigger", "Panel"] });
		const e = { key, preventDefault: () => void (prevented = true), stopPropagation: () => void (stopped = true) };
		(element.props as { onKeyDown(e: unknown): void }).onKeyDown(e);
		return { closes, prevented, stopped };
	}
	test("Escape while open closes only the popover, so a dialog around it stays open", () => {
		expect(_key(true, "Escape")).toEqual({ closes: 1, prevented: true, stopped: true });
	});
	test("Escape while closed leaves the event alone, so it can close a dialog around it", () => {
		expect(_key(false, "Escape")).toMatchObject({ prevented: false, stopped: false });
	});
	test("Escape while open with no onClose leaves the event alone, so it can close a dialog around it", () => {
		expect(_key(true, "Escape", false)).toEqual({ closes: 0, prevented: false, stopped: false });
	});
	test("other keys do nothing", () => {
		expect(_key(true, "Enter")).toEqual({ closes: 0, prevented: false, stopped: false });
	});
});
