/**
 * Render side of the docs build pipeline.
 *
 * This file is bundled by `Bun.build` (orchestrated from `docs/build.tsx`) so that `.module.css` imports
 * resolve to hashed class-name objects. It renders every page to static HTML and embeds the data the
 * browser needs to hydrate: the per-page meta as JSON (`#docs-data`), plus the client bundle `<script>`.
 * Each tree page also links its Markdown copy (written by `docs/markdown.ts`) so agents can find it.
 */

import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { renderToString } from "react-dom/server";
import { createMeta, DocumentationApp, HTML } from "../modules/ui/index.js";
import { type AbsolutePath, flattenTree, isAbsolutePath, requireURL, type TreeElement } from "../modules/util/index.js";
import { APP_DESCRIPTION, APP_LANGUAGE, APP_TITLE, APP_URL } from "./env.js";

/**
 * Render every page in `root` to static HTML and write it under `outdir`.
 * - `/` writes to `outdir/index.html`; `/foo/bar` writes to `outdir/foo/bar/index.html`.
 *
 * @param script Site-root-relative URL of the client bundle (e.g. `/client-abc123.js`).
 * @param stylesheet Site-root-relative URL of the stylesheet (e.g. `/client-abc123.css`).
 * @returns The number of pages written.
 */
export async function renderApp(tree: TreeElement, outdir: AbsolutePath, script: AbsolutePath, stylesheet: AbsolutePath): Promise<number> {
	// Flattening stamps a canonical `path` on every element and keys the map by it; the path-shaped keys are exactly the set of pages to render (one per element).
	// The search and playground pages are `<DocumentationApp>` fallback routes, not tree nodes, so add them explicitly.
	const pages = Array.from(flattenTree(tree).keys()).filter(isAbsolutePath);
	const paths: AbsolutePath[] = [...pages, "/search", "/playground"];
	const markdown = new Set(pages);
	// The same URL that `client.tsx` fetches.
	const treeURL = requireURL("tree.json", APP_URL).href;

	// Rendering is synchronous, so start each file write and keep rendering; wait for every write at the end.
	const writes: Promise<unknown>[] = [];
	for (const path of paths) {
		// Raw meta for this page — embedded in the HTML so the browser can rebuild the identical app while hydrating.
		// `path` is site-absolute (`/util`); the `.` prefix resolves it *under* `APP_URL`'s subfolder, not its origin.
		const meta = createMeta({
			url: `.${path}`,
			root: APP_URL,
			app: APP_TITLE,
			description: APP_DESCRIPTION,
			language: APP_LANGUAGE,
			stylesheets: [stylesheet],
			modules: [script],
			// The docs CSS sizes text in `rem` and never sets a root font size, so it can follow the OS text scale. Browsers that do not know `text-scale` ignore it.
			tags: { viewport: "width=device-width, initial-scale=1", "text-scale": "scale" },
		});
		// The app renders straight into `<body>`, which `client.tsx` hydrates directly.
		const html = `<!DOCTYPE html>${renderToString(
			<HTML {...meta}>
				<DocumentationApp tree={tree} />
				<script type="application/json" id="docs-data">
					{JSON.stringify(meta)}
				</script>
				{/* Start the `tree.json` download with the HTML, not after `client.tsx` runs. The URL and the credentials mode (`crossOrigin="anonymous"` is the `fetch()` default of `same-origin` credentials) must match the `fetch()` in `client.tsx`, or the browser downloads it twice. The `href` is absolute because React puts `<base>` after the hoisted links. */}
				<link rel="preload" href={treeURL} as="fetch" crossOrigin="anonymous" />
				{/* React hoists this into `<head>`, so it does not affect hydration. The `href` is relative to `<base>`, like every other link. */}
				{markdown.has(path) && <link rel="alternate" type="text/markdown" href={path === "/" ? "index.md" : `${path.slice(1)}.md`} />}
			</HTML>,
		)}`;
		const filePath = path === "/" ? join(outdir, "index.html") : join(outdir, path.slice(1), "index.html");
		writes.push(_writeFile(filePath, html));
	}
	await Promise.all(writes);

	return paths.length;
}

/** Write `content` to `filePath`, making its directory first. */
async function _writeFile(filePath: string, content: string): Promise<void> {
	await mkdir(dirname(filePath), { recursive: true });
	await Bun.write(filePath, content);
}
