import { describe, expect, test } from "bun:test";
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BackButton, Navigation, requireMetaURL, StackButton } from "shelving/ui";

/** Render `requireMetaURL().path` from inside a component so its `use(MetaContext)` call is valid. */
function Probe(): ReactNode {
	return requireMetaURL().path;
}

/** Render markup without CSS module classes. */
function render(element: ReactElement): string {
	return withoutModuleClasses(renderToStaticMarkup(element));
}

/** Remove CSS module classes (`name_hash`) from rendered markup, so tests check only the classes they pass in. Bun 1.5 loads CSS modules in tests. */
function withoutModuleClasses(html: string): string {
	return html.replaceAll(/ class="([^"]*)"/g, (_, value: string) => {
		const classes = value.split(" ").filter(c => c && !/^[A-Za-z][\w-]*_[\w-]{6}$/.test(c));
		return classes.length ? ` class="${classes.join(" ")}"` : "";
	});
}

describe("Navigation", () => {
	test("publishes merged meta with a root derived from the url", () => {
		const html = render(
			<Navigation url="http://x.com/a/b">
				<Probe />
			</Navigation>,
		);
		expect(html).toBe("/a/b");
	});

	test("resolves a relative url against an explicit root", () => {
		const html = render(
			<Navigation root="http://x.com/app/" url="./sub">
				<Probe />
			</Navigation>,
		);
		expect(html).toBe("/sub");
	});

	test("renders a back button as a link to its href with a back class", () => {
		const html = render(
			<Navigation url="http://x.com/home/post/1" stacks={["/home", "/profile"]} scope={undefined}>
				<BackButton href="/home">Back</BackButton>
			</Navigation>,
		);
		expect(html).toContain('href="http://x.com/home"');
		expect(html).toContain('class="back"');
	});

	test("renders no back button without an href when the stack has no page before this one", () => {
		const html = render(
			<Navigation url="http://x.com/home" stacks={["/home", "/profile"]} scope={undefined}>
				<BackButton>Back</BackButton>
			</Navigation>,
		);
		expect(html).toBe("");
	});

	test("renders a stack button as a link to its root, selected in the starting stack", () => {
		const html = render(
			<Navigation url="http://x.com/profile/settings" stacks={["/home", "/profile"]} scope={undefined} stack="/profile">
				<StackButton stack="/home">Home</StackButton>
				<StackButton stack="/profile">Profile</StackButton>
			</Navigation>,
		);
		expect(html).toContain('<a href="http://x.com/home">Home</a>');
		expect(html).toContain('<a href="http://x.com/profile" aria-current="true">Profile</a>');
	});

	test("selects no stack button on a floating page", () => {
		const html = render(
			<Navigation url="http://x.com/settings" stacks={["/home", "/profile"]} scope={undefined}>
				<StackButton stack="/home">Home</StackButton>
				<StackButton stack="/profile">Profile</StackButton>
			</Navigation>,
		);
		expect(html).not.toContain("aria-current");
	});

	test("selects no stack button on a floating page when / is a stack", () => {
		const html = render(
			<Navigation url="http://x.com/post/1" stacks={["/", "/profile"]} scope={undefined}>
				<StackButton stack="/">Home</StackButton>
				<StackButton stack="/profile">Profile</StackButton>
			</Navigation>,
		);
		expect(html).not.toContain("aria-current");
	});
});

// An app with tabs that forgets `scope` does not compile. An app with no tabs needs none.
function _scopeTypes(): void {
	// @ts-expect-error `scope` is required with `stacks`.
	void (<Navigation stacks={["/home"]} />);
	void (<Navigation stacks={["/home"]} scope="ada" />);
	void (<Navigation />);
}
void _scopeTypes;
