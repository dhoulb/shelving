import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { App, Card, Clickable, TreeCard } from "shelving/ui";
import { BLACKHOLE } from "shelving/util/function";

describe("Card", () => {
	test("names the overlay link from its title", () => {
		const html = renderToStaticMarkup(
			<App url="https://x.com/">
				<Card href="/a" title="Shelving">
					Content
				</Card>
			</App>,
		);
		expect(html).toMatch(/<a [^>]*title="Shelving"[^>]*>Shelving<\/a>/);
	});
	test("names the overlay link Open by default", () => {
		const html = renderToStaticMarkup(
			<App url="https://x.com/">
				<Card href="/a">Content</Card>
			</App>,
		);
		expect(html).toMatch(/<a [^>]*>Open<\/a>/);
		expect(html).not.toContain(">Go<");
	});
	test("names the overlay button from its title", () => {
		const html = renderToStaticMarkup(
			<Card onClick={BLACKHOLE} title="Shelving">
				Content
			</Card>,
		);
		expect(html).toMatch(/<button [^>]*>Shelving<\/button>/);
	});
	test("renders no overlay without href or onClick", () => {
		const html = renderToStaticMarkup(<Card title="Shelving">Content</Card>);
		expect(html).not.toContain("<a ");
		expect(html).not.toContain("<button");
	});
});

describe("TreeCard", () => {
	test("names its link from the element title, then the name", () => {
		const titled = renderToStaticMarkup(
			<App url="https://x.com/">
				<TreeCard path="/a" name="a" title="Alpha" />
			</App>,
		);
		expect(titled).toMatch(/<a [^>]*>Alpha<\/a>/);
		const named = renderToStaticMarkup(
			<App url="https://x.com/">
				<TreeCard path="/a" name="a" />
			</App>,
		);
		expect(named).toMatch(/<a [^>]*>a<\/a>/);
	});
});

describe("Clickable", () => {
	test("keeps its default children", () => {
		const link = renderToStaticMarkup(
			<App url="https://x.com/">
				<Clickable href="/a" />
			</App>,
		);
		expect(link).toMatch(/<a [^>]*>Go<\/a>/);
		expect(renderToStaticMarkup(<Clickable onClick={BLACKHOLE} />)).toMatch(/<button [^>]*>Click<\/button>/);
	});
});
