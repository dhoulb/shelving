import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { DATA, STRING } from "shelving/schema";
import { Button, FormContext, FormStore, PopoverButton, PopoverButtonInput, SubmitButton } from "shelving/ui";
import type { Data } from "shelving/util/data";
import { BLACKHOLE } from "shelving/util/function";

describe("Button", () => {
	test("sets aria-expanded from expanded", () => {
		expect(renderToStaticMarkup(<Button onClick={BLACKHOLE} expanded={true} />)).toContain('aria-expanded="true"');
		expect(renderToStaticMarkup(<Button onClick={BLACKHOLE} expanded={false} />)).toContain('aria-expanded="false"');
		expect(renderToStaticMarkup(<Button onClick={BLACKHOLE} />)).not.toContain("aria-expanded");
	});
});

describe("PopoverButton", () => {
	test("tells assistive tech the popover is closed", () => {
		const html = renderToStaticMarkup(<PopoverButton>{["Open", "Contents"]}</PopoverButton>);
		expect(html).toContain('aria-expanded="false"');
		expect(html).not.toContain("Contents");
	});
});

describe("PopoverButtonInput", () => {
	test("tells assistive tech the popover is closed", () => {
		const html = renderToStaticMarkup(<PopoverButtonInput name="x">{["Open", "Contents"]}</PopoverButtonInput>);
		expect(html).toContain('aria-expanded="false"');
		expect(html).not.toContain("Contents");
	});
});

describe("SubmitButton", () => {
	test("shows its label when not busy", () => {
		const form = new FormStore<Data>(DATA({ name: STRING }));
		const html = renderToStaticMarkup(
			<FormContext value={form}>
				<SubmitButton>Send</SubmitButton>
			</FormContext>,
		);
		expect(html).toContain(">Send</button>");
		expect(html).not.toContain("<svg");
	});
	test("keeps its label in the accessibility tree while busy", () => {
		const form = new FormStore<Data>(DATA({ name: STRING }));
		form.busy.value = true;
		const html = renderToStaticMarkup(
			<FormContext value={form}>
				<SubmitButton>Send</SubmitButton>
			</FormContext>,
		);
		expect(html).toContain("disabled");
		expect(html).toContain('<svg aria-hidden="true"');
		expect(html).toMatch(/<span[^>]*>Send<\/span><\/button>/);
	});
});
