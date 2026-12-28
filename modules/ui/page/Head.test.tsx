import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { createMeta, Head, MetaContext, Page } from "shelving/ui";

describe("Head", () => {
	test("emits a <link> element when links are set in context", () => {
		const html = renderToStaticMarkup(
			<MetaContext value={createMeta({ root: "http://x.com/", url: "./", links: { icon: "/img/favicon.png" } })}>
				<Head />
			</MetaContext>,
		);
		expect(html).toContain('rel="icon"');
		expect(html).toContain('href="http://x.com/img/favicon.png"');
	});
	test("on the server, emits the canonical link and og:url from the meta url, without query and hash", () => {
		const html = renderToStaticMarkup(
			<MetaContext value={createMeta({ url: "http://x.com/a/b?r=abc#top" })}>
				<Head />
			</MetaContext>,
		);
		expect(html).toContain('<link rel="canonical" href="http://x.com/a/b"/>');
		expect(html).toContain('<meta property="og:url" content="http://x.com/a/b"/>');
	});
	test("a canonical link or og:url set in meta wins", () => {
		const html = renderToStaticMarkup(
			<MetaContext
				value={createMeta({ url: "http://x.com/a", links: { canonical: "http://x.com/b" }, tags: { "og:url": "http://x.com/b" } })}
			>
				<Head />
			</MetaContext>,
		);
		expect(html).not.toContain("http://x.com/a");
		expect(html).toContain('<link rel="canonical" href="http://x.com/b"/>');
		expect(html).toContain('<meta property="og:url" content="http://x.com/b"/>');
	});
	test("emits no canonical link without a meta url", () => {
		const html = renderToStaticMarkup(
			<MetaContext value={createMeta({ title: "A" })}>
				<Head />
			</MetaContext>,
		);
		expect(html).not.toContain("canonical");
		expect(html).not.toContain("og:url");
	});
	test("gives icon and stylesheet links a type, and other links none", () => {
		const html = renderToStaticMarkup(
			<MetaContext
				value={createMeta({
					root: "http://x.com/",
					url: "./",
					links: { icon: "/favicon.ico", stylesheet: "/a.css", manifest: "/app.webmanifest", canonical: "/page" },
				})}
			>
				<Head />
			</MetaContext>,
		);
		expect(html).toContain('<link rel="icon" href="http://x.com/favicon.ico" type="image/x-icon"/>');
		expect(html).toContain('<link rel="stylesheet" href="http://x.com/a.css" type="text/css"/>');
		expect(html).toContain('<link rel="manifest" href="http://x.com/app.webmanifest"/>');
		expect(html).toContain('<link rel="canonical" href="http://x.com/page"/>');
	});
});

describe("Page", () => {
	test("on the server, a nested page emits its own title and tags", () => {
		const html = renderToStaticMarkup(
			<Page app="App" title="Outer">
				<Page title="Inner" description="About" tags={{ "og:title": "Inner" }}>
					<p>Hi</p>
				</Page>
			</Page>,
		);
		expect(html).toContain("<title>Inner - Outer - App</title>");
		expect(html).toContain('<meta name="description" content="About"/>');
		expect(html).toContain('<meta property="og:title" content="Inner"/>');
	});
});
