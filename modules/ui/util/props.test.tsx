import { describe, expect, test } from "bun:test";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
	Button,
	Card,
	Cell,
	createMeta,
	Field,
	Loading,
	MetaContext,
	Paragraph,
	Popover,
	PopoverButtonInput,
	Span,
	Tag,
	TextInput,
} from "shelving/ui";

/** Render `children` inside the meta context that link-rendering components need. */
function render(children: ReactNode): string {
	return renderToStaticMarkup(<MetaContext value={createMeta({ root: "http://x.com/", url: "./" })}>{children}</MetaContext>);
}

describe("ClassProps", () => {
	test("component renders a `className` string on its root element", () => {
		expect(render(<Paragraph className="spongy">Hi</Paragraph>)).toMatch(/^<p class="[^"]*\bspongy">/);
		expect(render(<Span className="spongy">Hi</Span>)).toMatch(/^<span class="[^"]*\bspongy">/);
		expect(render(<Cell className="spongy">Hi</Cell>)).toMatch(/^<td class="[^"]*\bspongy">/);
	});

	test("component accepts every `Classes` form, not just a string", () => {
		expect(render(<Paragraph className={["spongy", "sparkle"]}>Hi</Paragraph>)).toMatch(/^<p class="[^"]*\bspongy sparkle">/);
		expect(render(<Paragraph className={{ spongy: true, sparkle: false }}>Hi</Paragraph>)).toMatch(/^<p class="[^"]*\bspongy">/);
	});

	test("clickable component renders its `className` on the rendered element", () => {
		// `Button` renders through `Clickable`, which picks `<button>` for `onClick` and `<a>` for `href`.
		expect(render(<Button className="spongy" onClick={() => undefined} />)).toMatch(/^<button type="button" class="[^"]*\bspongy"/);
		expect(render(<Button className="spongy" href="/about" />)).toMatch(/class="[^"]*\bspongy"/);
		expect(render(<Tag className="spongy">New</Tag>)).toMatch(/class="[^"]*\bspongy"/);
	});

	test("clickable wrapper renders a working `<button>` when only `onClick` is set", () => {
		// `Card` spreads `href={href}` into `Clickable` even when unset — dispatch must pick `<button>` from the defined `onClick`, not a dead `<a>`.
		const html = render(<Card onClick={() => undefined}>Hi</Card>);
		expect(html).toContain("<button");
		expect(html).not.toContain("<a ");
	});

	test("clickable wrapper renders a disabled `<button>` when only `disabled` is set, and a `<span>` with nothing", () => {
		expect(render(<Button disabled>Locked</Button>)).toContain('<button type="button" disabled=""');
		expect(render(<Tag>New</Tag>)).toStartWith("<span");
	});

	test("`className` lands on the component's own root, not on its inner elements", () => {
		// `Card` renders the class on its `<article>`, not on the stretched overlay `<a>` it also renders.
		const html = render(
			<Card className="spongy" href="/about">
				Hi
			</Card>,
		);
		expect(html).toMatch(/<article class="[^"]*\bspongy">/);
		expect(html).not.toMatch(/<a [^>]*class="[^"]*\bspongy\b/);
	});

	test("`Popover` styles its floating panel rather than its wrapper", () => {
		const html = render(
			<Popover className="spongy">
				<button type="button">Open</button>
				<div>Panel</div>
			</Popover>,
		);
		expect(html).toMatch(/<section class="[^"]*\bspongy"/);
	});

	test("input component renders its `className` on the input element", () => {
		expect(render(<TextInput className="spongy" name="name" onValue={() => undefined} />)).toMatch(/<input [^>]*class="[^"]*\bspongy"/);
	});

	test("popover wrapper components render their `className` on the trigger, not the floating panel", () => {
		// `PopoverButtonInput` (and `PopoverButton`/`QueryRadiosInput`) style their always-visible trigger — only a bare `<Popover>` styles the panel.
		const html = render(
			<PopoverButtonInput name="pick" className="spongy">
				{["Pick", "Panel"]}
			</PopoverButtonInput>,
		);
		expect(html).toMatch(/<button [^>]*class="[^"]*\bspongy"/);
	});

	test("omitted `className` renders the same markup as `className={undefined}`", () => {
		expect(render(<Field title="Name">Hi</Field>)).toBe(
			render(
				<Field title="Name" className={undefined}>
					Hi
				</Field>,
			),
		);
		expect(render(<Paragraph>Hi</Paragraph>)).not.toContain("spongy");
		// No empty `class` attribute renders.
		expect(render(<Loading />)).not.toContain('class=""');
		expect(render(<Loading className="spongy" />)).toMatch(/class="[^"]*\bspongy"/);
	});
});
