import { describe, expect, test } from "bun:test";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createMeta, MetaContext, RouteCache, requireMetaURL } from "shelving/ui";

/** Render `requireMetaURL().path` from inside a component so its `use(MetaContext)` call is valid. */
function Probe(): ReactNode {
	return <p>{requireMetaURL().path}</p>;
}

describe("RouteCache", () => {
	test("renders the current page with no wrapper element", () => {
		const html = renderToStaticMarkup(
			<MetaContext value={createMeta({ root: "http://x.com/", url: "./a", stack: null, ordinal: 1 })}>
				<RouteCache>
					<Probe />
				</RouteCache>
			</MetaContext>,
		);
		expect(html).toBe("<p>/a</p>");
	});

	test("renders the current page with no wrapper element when caching is off", () => {
		const html = renderToStaticMarkup(
			<MetaContext value={createMeta({ root: "http://x.com/", url: "./a", stack: null, ordinal: 1 })}>
				<RouteCache maxCached={0}>
					<Probe />
				</RouteCache>
			</MetaContext>,
		);
		expect(html).toBe("<p>/a</p>");
	});
});
