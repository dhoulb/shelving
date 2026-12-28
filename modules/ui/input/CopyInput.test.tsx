import { afterEach, describe, expect, spyOn, test } from "bun:test";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { type ButtonProps, CopyInput, type CopyInputProps } from "shelving/ui";

/** Get the props of the rendered copy button, so the tests can call its `onClick`. */
function _getButtonProps(props: CopyInputProps): ButtonProps {
	const row = CopyInput(props) as ReactElement<{ children: [ReactElement, ReactElement<ButtonProps>] }>;
	return row.props.children[1].props;
}

describe("CopyInput", () => {
	const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
	afterEach(() => {
		if (original) Object.defineProperty(navigator, "clipboard", original);
		else Reflect.deleteProperty(navigator, "clipboard");
	});

	test("renders a read-only input and a copy button", () => {
		const html = renderToStaticMarkup(<CopyInput name="link" title="invite link" value="https://x.com/a" />);
		expect(html).toContain('readOnly=""');
		expect(html).toContain('value="https://x.com/a"');
		expect(html).toContain('aria-label="invite link"');
		expect(html).toContain('title="Copy invite link"');
		expect(renderToStaticMarkup(<CopyInput name="link" value="https://x.com/a" />)).toContain('title="Copy"');
	});

	test("copies the value and returns the notice", async () => {
		const clipboard = { writeText: async (_text: string) => {} };
		Object.defineProperty(navigator, "clipboard", { value: clipboard, configurable: true });
		const writeText = spyOn(clipboard, "writeText");
		const { onClick } = _getButtonProps({ name: "link", value: "https://x.com/a" });
		expect(await (onClick as () => Promise<string>)()).toBe("Copied");
		expect(writeText).toHaveBeenCalledWith("https://x.com/a");
		const { onClick: onTitledClick } = _getButtonProps({ name: "link", title: "invite link", value: "https://x.com/a" });
		expect(await (onTitledClick as () => Promise<string>)()).toBe("Invite link copied");
	});
});
