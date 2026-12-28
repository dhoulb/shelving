import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { App, SidebarLayout } from "shelving/ui";

function render(): string {
	return renderToStaticMarkup(
		<App url="https://x.com/abc">
			<SidebarLayout sidebar={<a href="/a">A</a>}>Content</SidebarLayout>
		</App>,
	);
}

describe("SidebarLayout", () => {
	test("the menu button says the closed drawer is not expanded", () => {
		expect(render()).toContain('aria-expanded="false"');
	});
	test("the menu button controls the sidebar", () => {
		const html = render();
		const id = html.match(/<nav[^>]* id="([^"]+)"/)?.[1];
		expect(id).toBeString();
		expect(html).toContain(`aria-controls="${id}"`);
	});
	test("the sidebar can take focus but is not in the tab order", () => {
		expect(render()).toMatch(/<nav[^>]* tabindex="-1"/);
	});
});
