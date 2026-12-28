# shelving

TypeScript data toolkit with modules for schema validation, database providers, state stores, React integration, and more.

## Hard rules

- Write in **Simplified Technical English**; follow Zinsser's four principles of quality writing — **simplicity, brevity, clarity, humanity** — in every piece of prose (docblocks, READMEs, `.md` pages, commit messages, PR descriptions, issue bodies).
- **`.md`-only changes commit directly to `main` — no PR needed.**

## Code style

All code-style conventions — naming, function prefixes, imports/exports, types, functions, classes, variables, control flow, async patterns, error handling, React component patterns, testing style, and docblock standards — live in [`guides/styleguide.md`](./guides/styleguide.md).

**Before writing any code, read `guides/styleguide.md` and follow it exactly.** The sections below cover only what is specific to this repository.

## Modules

Source lives under `modules/`:

- `api` — API request/response handling
- `bun` — Bun PostgreSQL provider
- `cloudflare` — Cloudflare Workers providers (KV, D1)
- `db` — Database abstraction (providers, collections, stores, migrations)
- `error` — Error classes
- `extract` — Docs extractors that build the docs tree from source and `.md` files
- `firebase` — Firebase providers (Firestore via the REST API)
- `icon` — Default icons for `ui` components; apps can swap each one
- `markup` — Markdown renderer for user-facing content
- `react` — React hooks and context
- `schema` — Schema validation
- `sequence` — Async-iterable utilities
- `store` — State stores
- `test` — Test utilities
- `ui` — React UI components, styling system, and docs-site pages
- `util` — General utilities (arrays, objects, strings, functions, etc.)

## Repository Structure

- `modules/` is the TypeScript source root and `dist/` is generated output from `tsc`; do not edit `dist/` by hand
- Tests are colocated with source files as `*.test.ts`
- Utility files are typically lowercase (`modules/util/object.ts`), while class and schema files are typically PascalCase (`modules/schema/StringSchema.ts`, `modules/db/provider/CacheDBProvider.ts`)
- React files only use `.tsx` when they contain JSX; typed React helpers without JSX stay in `.ts`
- When public docs and code conflict, trust source, tests, `package.json`, and this file

## Project Tasks

Todos, gaps, and deferred decisions live as **GitHub issues** on the [`dhoulb/shelving`](https://github.com/dhoulb/shelving/issues) repository. There is no in-repo task list.

- Each issue is labelled with the module folder name(s) it relates to — `util`, `markup`, `ui`, `db`, `api`, `extract`, `bun`, `test`, etc.
- When a PR resolves an issue, link it with a `Closes #123` / `Fixes #123` keyword so it closes automatically on merge — see the [Pull Requests](#pull-requests) section.
- When a new gap or deferred decision is found, open a new issue and apply the relevant module label(s).

## Commands

**After making any code changes, always run:**

```sh
bun run fix
```

This runs `bun lint --fix`, `bun fmt` and Stylelint (CSS fix).

**To check for errors:**

```sh
bun run test          # run all checks in parallel
bun run test:lint     # Lint check only (bun lint)
bun run test:format   # Format check only (bun fmt)
bun run test:style    # Stylelint CSS check only
bun run test:type     # Type check only (bun check)
bun run test:unit     # Bun unit tests only
```

**To run the backend service suites** (deliberately excluded from `bun run test` because they need a real backend; each provisions its own):

```sh
bun run firebase      # DBProvider contract suite against the Firestore emulator
bun run postgres      # DBProvider contract suite against a real PostgreSQL
bun run cloudflare    # DBProvider contract suite against a real D1 database in Miniflare
```

`bun run postgres` (`scripts/postgres.ts`) connects to the server at `POSTGRES_URL` (default `postgres://postgres:postgres@127.0.0.1:5432/postgres`), creates a fresh `shelving-test` database with fixture tables, runs the suite, then drops the database. `bun run cloudflare` needs no server: the `miniflare` dev dependency runs Cloudflare's own `workerd` runtime and D1 engine locally. All three service suites run in CI (`fix.yaml`) on every PR and every push to `main`, in parallel with `bun run test`. A passing `fix.yaml` run on `main` starts the release (`release.yaml`), so the checks run once per push. In CI the Firebase job starts the Firestore emulator JAR directly from `.github/actions/firestore-emulator` (change the emulator version there), and the PostgreSQL job installs pgvector and starts the PostgreSQL server that the runner image already has. A local `bun run postgres` also needs pgvector on the server.

**To build the dist:**

```sh
bun run build
```

## Tooling

- **Bun** — `bun lint` (linting), `bun fmt` (formatting) and `bun check` (type checking). Lint and format settings live in `bunfig.toml`. `bun lint` reads `eslint-disable` comments. `bun lint --fix` does not remove unused imports, but `bun run test` fails on them
- **Modern Web Guidance** — Google's web best-practice skill. `npx modern-web-guidance@latest install` put it in `.agents/skills/modern-web-guidance`, with a symlink from `.claude/skills` and the source commit in `skills-lock.json`. Update it with `npx modern-web-guidance@latest update`. Do not edit these files by hand; `bun lint` and `bun fmt` skip them
- **TypeScript** — `tsc` builds `dist/`, and `shelving/extract` reads source with it. Strict mode with `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, etc. (`tsconfig.json`)
- **Bun** — runtime, package manager and test runner (`bun test`). The project needs **Bun 1.5.0 or later**.
  From 1.5, a `.module.css` import gives its real class names at runtime and in `bun test` (earlier versions gave `{}`), and the unit tests expect them. Async assertions (`.resolves`, `.rejects`) need an `await`.
  The floor lives in one place — `engines.bun` in `package.json`:
  - GitHub Actions reads it through `bun-version-file: package.json` on every `oven-sh/setup-bun` step
  - Remote Claude Code containers ship an older Bun; the cloud environment's setup script (configured on claude.ai, not in this repo) runs `curl -fsSL https://bun.sh/install | bash` so sessions start on the newest release. `bun upgrade` does not work there — the GitHub proxy blocks its release lookup
  - Bun itself does **not** enforce `engines`, so check `bun --version` if a local run behaves oddly

## Public API

- When adding or removing a public export, update the nearest barrel file in `modules/**/index.ts`
- If you add or remove a public package subpath, also update `package.json` `exports`
- `modules/index.ts` intentionally excludes peer-dependency and backend modules like `react` and `firebase`, plus internal `test` helpers, from the root package export. Preserve that split unless you are intentionally changing the public package surface

## Reuse and Composition

Before writing new code, find what already exists. The codebase exposes shared primitives — components, utility functions, types, classes — and most new work should compose them, not reinvent.

- **Scan first.** Before writing a new component, utility, or type, check the relevant module(s) for something that already does the job — exactly, or close enough that a parameter or variant would cover the difference.
- **Prefer existing helpers** like `withProp`, `withProps`, `omitProps`, `updateData`, `getQueryFilters`, `getQueryOrders`, `getUpdates`, and `validateData` over open-coded object/query/update logic
- **Compose, don't restyle.** A "complex" component bound to a content type (a `*Page` or `*Card` for one kind of content) should rarely ship its own CSS module — it picks up its visual identity from existing library components (`Card`, `Page`, `Button`, `Tag`, `Notice`, etc.). A handful of genuinely custom components per app may need their own styling; everything else reuses
- **Propose, don't silently modify.** If an existing shared component, utility, or type is missing a needed capability — a prop, a variant, a parameter, a return-shape tweak — propose the targeted change and wait for agreement on the design before you extend it
- **Propose, don't invent.** If nothing in the library covers a need, propose the new component/utility/type and how it would slot in. Wait for input before building it. Don't add new shared primitives unannounced

## Commits

- Use [Conventional Commits](https://www.conventionalcommits.org/) format for all commit messages, for example: `feat: add cache provider` or `fix: handle undefined schema value`
- Commit types feed semantic-release versioning
- `feat:` triggers a minor release
- `fix:` triggers a patch release
- While the project is still on `v0`, do not use `BREAKING CHANGE:` footers or `!` commit markers to trigger a major release
- If a change is breaking in practice, describe it clearly in the commit body or PR, but keep the commit type within the non-major release flow for now

## Pull Requests

- PRs merge by squash only. The PR title becomes the commit message on `main`, so write every PR title as a Conventional Commit (for example `fix: handle undefined schema value`). semantic-release reads it.
- Every PR that resolves a tracked issue links it in the PR description with a [closing keyword](https://docs.github.com/articles/closing-issues-using-keywords) — `Closes #123` / `Fixes #123` — one per issue, so GitHub closes each issue when the PR merges.
- **Open a PR proactively** once a change is in a reviewable state — don't wait to be asked. This especially matters for **documentation-site changes**: the `docs.yaml` workflow builds a live preview for every PR at `https://shelving.cc/pr-<number>/` (and comments the link on the PR), which is the only way to eyeball the rendered docs. Any change touching `modules/ui/**`, `modules/extract/**`, `modules/markup/**`, the per-symbol `.md` pages, or docblocks should go up as a PR so the preview is built.

## Schemas, Queries, and Updates

- Schema classes usually export both the class and ready-made constants or factories, for example `StringSchema` plus `STRING`, or `DataSchema` plus `DATA` / `PARTIAL` / `ITEM`
- Schema defaults and coercions are part of the intended behaviour. Before changing them, check the colocated tests for the current contract
- `validateData()` strips excess keys and removes `undefined` outputs. Keep that behaviour unless intentionally changing the validation contract
- Query and update APIs use encoded key syntax like `$order`, `$limit`, `!key`, `key[]`, `key>`, `=key`, `+=key`, and `+[]key`. Extend these via shared helpers rather than bespoke parsing in each provider
- Collections are defined with `Collection` / `COLLECTION` from a collection name, an id schema, and a data schema. Provider code should operate in terms of `Collection`, not loose strings plus ad-hoc validators
- Error-handling style (string throws for user-input validation, typed error classes for system/transport problems) is in the styleguide. One worked example: a bad API response body is a server error (`ResponseError` code 422), not a user error

## Providers, Stores, and React

- DB and API providers are layered wrappers. Prefer extending existing provider chains such as `Through*Provider`, `Validation*Provider`, and `Cache*Provider` patterns instead of duplicating logic
- Wrapped providers are discovered through `source` and helpers like `getSource()` / `requireSource()`, not by reaching into private internals
- `Store.value` intentionally supports suspense-like reads: it can throw a `Promise` while loading or throw `reason` on failure. Do not simplify this into nullable return values
- Store implementations suppress duplicate emissions when values are equal and use the `NONE` sentinel for loading state. Preserve those semantics in new store types
- React context helpers return both a provider component and typed hooks, for example `createAPIContext()` and `createDBContext()`. Follow that pattern for new React integrations

## UI Components

General component and CSS-module patterns (function-declaration components, `ReactElement`, variants, `getModuleClass`, the `--file-name-*` CSS custom property ownership rule, sentence-case copy) are in the styleguide. What follows is specific to this repo's `modules/ui` layer.

- Every reusable component carries a `@kind component` tag in its docblock so the docs extractor labels it as a `component` rather than a `function` — components are grouped and colour-coded separately on the docs site (see [Documentation](#documentation)). Helper functions that live alongside a component (`getButtonClass` etc.) stay plain functions with no `@kind`
- Styling-scale props (`color`, `size`, `space`, `padding`, `gap`, `tint`, `status`) are defined in `modules/ui/style/` and map to class names via the `getXxxClass(props)` helpers
- **Padding and indent are separate hooks.** `--x-padding` sets `padding-block` (top and bottom) and `--x-indent` sets `padding-inline` (left and right), the same split as the `padding` and `indent` variants. Never feed a hook into the `padding` shorthand. Each hook takes one length, so other rules can use it in `calc()` (for example the button's minimum height). State "one length" in the Styling table — do not enforce it with `@property`, because a registered property always has a value and the `var()` fallback never applies
- **Declare hooks at root.** A `.module.css` declares every `--x-*` hook it reads in `@layer defaults`, then reads them with no fallback. Plain hooks go in a `:root` block. Tint hooks (a default that reads the ladder, directly or through another tint hook) go in a `:root, :global(.tint)` block below it, so they resolve again in every tint scope. A value calculated from other hooks (such as the button's minimum height) gets no hook: write the `calc()` in the rule, so it reads the hooks in the element's own scope. Each hook holds one value: a `--x-border` hook is a colour (like `--x-background` and `--x-text`), and `--x-stroke` is the width, so the rule writes `border: var(--x-stroke) solid var(--x-border)`. `Button.module.css` is the precedent. The `.md` Styling section says which hooks are tint hooks: an app overrides those at `:root, .tint`. `modules/ui/style/hooks.test.ts` checks every module against this rule, so `bun run test` fails when a module breaks it
- **CSS custom property naming exemptions.** The styleguide's rule that a `.module.css` file owns every `--file-name-*` variable it reads has two repo-level exemptions: design-token constants declared at `:root` in the themed token modules under `style/` (`Color.module.css`, `Space.module.css`, etc.) and the tint ladder (`--tint-00` … `--tint-100`, plus `--tint-contrast`) computed in `style/Tint.module.css`
- **Paint from the ladder; don't rebind the anchor.**
  - Paint every property from a ladder step, with a per-property hook in front — `--card-background: var(--tint-90)` in the tint block, and `background: var(--card-background)` in the rule. The component reads whatever tint is ambient in its scope.
  - **Never** set `--tint-50` on a component. The anchor moves only via `color=` / `status=` (which apply `TINT_CLASS` and rebuild the ladder) or at `:root` — so a component never carries a stale ladder, and a raw element in `.prose` behaves identically to its component.
  - Fixed semantic colours (`<Deleted>`, `<Inserted>`, `<Link>`) read their palette token directly (`--deleted-color: var(--color-red)` in the `:root` block) instead of the ladder.
  - Do **not** reintroduce a per-component `--x-tint` anchor hook, or the older five-step colour scheme (`--card-color-black` / `-dark` / `-vivid` / `-light` / `-white` and matching `*-color-bg` / `*-color-border` / `*-color-text` hooks). Both were tried and removed; older issue comments describing them are stale.
  - The tint ladder is documented on the `TINT_CLASS` page (`modules/ui/style/TINT_CLASS.md`) — keep that the source of truth.

### Writing a new component

A simple block-level component (`modules/ui/block/Paragraph.tsx`) looks like:

```tsx
import type { ReactElement } from "react";
import { type BlockVariants, getBlockClass } from "../style/Block.js";
import { getClass, getModuleClass } from "../util/css.js";
import type { ClassProps, OptionalChildProps } from "../util/props.js";
import PARAGRAPH_CSS from "./Paragraph.module.css";

const PARAGRAPH_CLASS = getModuleClass(PARAGRAPH_CSS, "paragraph");

export interface ParagraphProps extends BlockVariants, OptionalChildProps, ClassProps {}

export function Paragraph({ children, className, ...props }: ParagraphProps): ReactElement {
	return (
		<p
			className={getClass(
				PARAGRAPH_CLASS, //
				getBlockClass(props),
				className,
			)}
		>
			{children}
		</p>
	);
}
```

`getBlockClass()` adds the shared `.block` class, which resets display and margins (see `style/Block.module.css`). Blocks keep their outer margins as the first or last child: margins merge with the parent's margin in normal flow, and `<Row>`, `<Column>` and `<Grid>` set every child's margin to 0. Never add `:first-child` / `:last-child` margin rules. A component with padding passes `trim` (`getTrimClass()`) to trim the outer margins of its first and last children. `modules/ui/block/Address.module.css` shows the CSS module shape.

Checklist:

- [ ] `@import url("../style/layers.css");` first in the `.module.css`, then each token module the file reads (`Color.module.css`, `Space.module.css`, …).
- [ ] Every hook declared in `@layer defaults` (`:root` for plain hooks, `:root, :global(.tint)` for tint hooks), and read with no fallback.
- [ ] All component rules inside `@layer components { … }`.
- [ ] All custom properties owned by this file start with the file name (`--address-*`, etc.) — see the CSS custom property naming rule in the styleguide.
- [ ] If the component paints colour, paint from ladder steps with a per-property hook in front (`--address-background: var(--tint-90)` in the tint block, `background: var(--address-background)` in the rule) — don't set `--tint-50`; the tint flows in from `color=` / `status=` or an ancestor scope. Read a palette token directly (`var(--color-red)`) only for a fixed semantic colour.
- [ ] TSX extends `BlockVariants` (or the narrower `*Variants` interfaces you want to expose) and composes `getBlockClass(props)` or the matching `getXxxClass(props)` calls.
- [ ] `@kind component` in the docblock, and a sibling `Address.md` with usage examples and a Styling section (see the Documentation section).

## Testing

Test style (lowercase sentence-fragment descriptions, compile-time type checks, `expect.unreachable()`, colocated `*.test.ts`) is in the styleguide. Repo specifics:

- When changing runtime behaviour, update or add the closest colocated `*.test.ts`
- Reuse fixtures and helpers from `modules/test/` when they fit, especially for collection, provider, and query tests
- Test files import from the public `shelving/*` barrel, never a relative source path (`shelving/schema` not `../StringSchema.js`; `shelving/util/array` not `../../util/array.js`) — this verifies the barrel actually re-exports the token. Enforced by a `no-restricted-imports` rule in `bunfig.toml`; fixtures under `modules/test` are exempt. `shelving/*` resolves to source in dev via `tsconfig.json` `paths`

## Documentation

General docblock standards (strong first line, `@example` / `@param` / `@returns` / `@throws` usage, when to write less) are in the styleguide. This section covers the docs site and its repo-specific conventions.

- Every public class, function, and type must have a JSDoc comment. Keep comments updated when behaviour changes — a stale comment is worse than none
- When you add, remove, or meaningfully change a class or function, check and update its docblock in the same commit
- Each module has a `README.md` that acts as the module's guide page. It covers **purpose, key concepts, and integration examples** — how to combine the module's classes and functions to accomplish real tasks (and, for families like `error`, shared traits). When module behaviour changes, check whether the README needs updating
- **Per-class / per-function usage examples** live in a sibling `MyClass.md` / `myFunction.md` next to the source file. `DirectoryExtractor` merges that markdown onto the symbol's own page (`MarkupExtractor` outranks `TypescriptExtractor`), so detailed usage belongs there rather than in the module README. `modules/util/template.md` is the precedent. This applies to UI components too — each reusable component gets a sibling `.md` (`Card.md` next to `Card.tsx`) with usage examples and a **Styling** section (see below)
- Trust source and tests over README if they conflict — but fix the README rather than leaving it wrong
- **Guides** live in `guides/*.md` (`guides/README.md` is the section's own page). The docs build publishes each one under `/guides/<name>` as HTML and Markdown, and lists them first in the sidebar, `llms.txt`, and the npm package's `docs/` folder

### Docs site

The public docs live at **`https://shelving.cc/`** — every public token ships as a page, and each module / per-symbol `.md` is merged onto it (see below).

- The site is built by the `docs.yaml` workflow (`bun run docs:build`) and published to the `docs` branch, which GitHub Pages serves from the `shelving.cc` custom domain. The workflow writes the `CNAME` file at publish time (the `cname:` option on the deploy step), so there is no `CNAME` committed in the repo.
- A push to `main` publishes to the site root; each PR publishes a preview under `pr-<number>/`, so `https://shelving.cc/pr-<number>/` is the live preview for that PR (linked from the PR's `docs-preview` deployment — see [Pull Requests](#pull-requests)).
- Page URLs are **package-relative**, not source-path-relative: a token's canonical page is `https://shelving.cc/<package>/<name>`, where `<package>` is its `package.json` export subpath. This is the same scheme the `@see` block tags use — see the [docblock standards](#docblock-standards) for the exact rule.

### Cross-references and token display

Whenever a README, per-symbol `.md` page, or docblock names another module or token — a class, function, constant, type, method, property, or component — write it as a **backtick-quoted name in its display style and nothing more**. Do **not** wrap it in a markdown link:

```
`BooleanSchema`
```

Documentation content renders through `<TreeMarkup>`, whose code-span rule resolves each backtick token against the surrounding tree (`getTreeElement()`) and **auto-links it to its canonical page at render time**. A token that resolves becomes a link; one that doesn't (a builtin like `string`, a shell snippet like `bun run fix`) stays plain code. Never hand-write ``[`name`](/path)`` for an internal token — the auto-linker won't rot and does a better job.

This applies to **"See also" lists** and **inline references** alike. Don't limit to "the first mention only" — repeat the plain backtick reference as often as it reads naturally; the renderer decides what links.

**Token display style.** Format a token so its kind reads from the text. The resolver strips these decorations before lookup, so the styled form resolves directly:

| Kind                                | Style                      | Example                                |
| ----------------------------------- | -------------------------- | -------------------------------------- |
| Function                            | trailing parens            | `formatDate()`                         |
| Method                              | qualified, trailing parens | `Store.get()`                          |
| Property                            | qualified                  | `Store.value`                          |
| Component                           | angle brackets             | `<Section>`                            |
| Class / interface / type / constant | bare name                  | `BooleanSchema`, `STRING`              |
| Module                              | `shelving/` package prefix | `shelving/schema`, `shelving/firebase` |

- **Methods and properties use the qualified `Owner.member` form** — `` `Store.get()` ``, `` `Store.value` `` — never a bare leading-dot `` `.get()` ``. A bare member has no owner to resolve against; the qualified form resolves to the member's page, or falls back to the owner's page when the member has none of its own.
- **Generics stay in the backtick text** as one span — `` `Schema<T>` ``, `` `ItemStore<I, T>` `` — not split into a name plus a trailing `` `<T>` `` chip. The resolver trims the generics for lookup.
- **Modules carry the `shelving/` package prefix** — `` `shelving/schema` ``, `` `shelving/firebase` ``, `` `shelving/util/array` `` — matching the `import { … } from "shelving/schema"` specifier and the module page's own title. The prefix is what distinguishes a module reference from a same-named token; the resolver maps it to the module's canonical path.

**What still uses real markdown links.** Auto-linking only covers internal tokens written as backtick code spans, so keep an explicit `[text](target)` link for everything else:

- **External URLs** — `[Conventional Commits](https://www.conventionalcommits.org/)`, GitHub links, spec links.
- **Descriptive prose phrases** that point at a page but aren't a token name — e.g. linking the words "tint ladder" to a page.
- **CSS custom properties** (`--tint-90`, `--space-paragraph`) are **not** tree tokens and never auto-link. Write them as plain backtick code (`` `--tint-90` ``); the Styling-table prose around them names the owning `get*Class` helper as an ordinary backtick reference, which does link.

**`@see` block tags are unaffected** — they still carry the full `https://shelving.cc/<package>/<name>` URL (see the docblock standards below), since IDE hover needs an absolute link, not a docs-site-relative one.

### UI component pages and CSS-variable documentation

Each reusable UI component's sibling `.md` (e.g. `modules/ui/block/Card.md`) follows the same shape as other per-symbol pages — a `# Name` heading, a short purpose paragraph, a "Things to know" bullet list, runnable `tsx` usage examples — plus a **Styling** section that documents the component's themeable surface. The CSS custom properties are declared in the root blocks of the `.module.css`. The playground variable index reads those declarations, but the Styling table is still written by hand, so keep it in sync. Start the table with one line: "Override these hooks at `:root`.", followed by the list of tint hooks to override at `:root, .tint`.

A Styling section has two parts:

- A **table of the component's own hooks** — three columns: `Variable` | `Styles` | `Default`. List every `--component-*` custom property the `.module.css` reads, what painted property it controls, and the value it declares at root (resolve token references to a human-readable note, e.g. `var(--radius-normal)` (16px)).
- A **list of the global tokens** the component reads (tint-ladder steps and `--space-*` / `--radius-*` / `--color-*` / etc.), so a theme writer knows which broad levers also move it.

A component that exposes no own hooks and only inherits says so explicitly in one line rather than omitting the section. **When a component's `.module.css` gains, loses, or renames a `--variable`, update its `.md` Styling table in the same commit** — same rule as keeping a docblock in step with behaviour. `modules/ui/block/Card.md` is the precedent.

### `@kind` docblock override

The TypeScript extractor infers a symbol's `kind` from its declaration (`function`, `class`, `interface`, `type`, `constant`). A `@kind <name>` tag in the docblock overrides that. Its primary use is `@kind component` on every reusable React component so the docs site groups and colours components separately from plain functions. The tag is consumed by the extractor (it does not appear in the rendered page body), and a non-`function` kind renders the title as a bare name (`Card`, not `Card()`). New documented kinds need a colour in `DocumentationKind` and a section in `DocumentationPage`'s `KIND_SECTIONS`.

### Sugar instances and factories

The `schema` module ships **sugar** — pre-built shortcuts that make schema-creating code read more clearly. Two kinds:

- A **sugar instance** is a pre-instantiated copy of a `Schema` class exported as an `ALL_CAPS` constant — e.g. `STRING` is `new StringSchema({})`, `REQUIRED_STRING` is `new StringSchema({ min: 1 })`.
- A **sugar factory** is a `function` whose purpose is to call `new SomeClass(...)` with sensible defaults — e.g. `DATA` builds a `DataSchema`, `NULLABLE` a `NullableSchema`.

**Sugar instances.** Open the docblock with one line that states the class it instantiates (as a plain backtick reference, which auto-links) and the equivalent constructor call, since that first line becomes the card `description`:

```ts
/**
 * Sugar instance of `StringSchema` for an unconstrained string. Equivalent to `new StringSchema({})`.
 *
 * @example STRING.validate(123); // Returns "123"
 * @see https://shelving.cc/schema/STRING
 */
export const STRING = new StringSchema({});
```

When the instance is built by composing a sugar factory rather than `new` (e.g. `NULLABLE_TITLE = NULLABLE(TITLE)`), name the equivalent factory call instead: ``Equivalent to `NULLABLE(TITLE)`.``, and name the wrapped sugar instance as a plain backtick reference (`` `TITLE` ``).

**Sugar factories.** Write them as regular `function` declarations, not arrow-consts. A `function` declaration classifies as `kind: "function"` on the docs site (an arrow-const wrongly shows as a `constant`), gives a named stack trace, and is the preferred form for public-API exports anyway (see the styleguide's Functions section). Mark a factory in its docblock with a short line naming the class it builds, on its own paragraph after the summary:

```ts
/**
 * Create a `DataSchema` for a set of properties.
 *
 * Sugar factory for `DataSchema`.
 */
export function DATA<T extends Data>(props: Schemas<T>): DataSchema<T> {
	return new DataSchema({ props });
}
```

- The canonical wording is exactly ``Sugar factory for `ClassName`.`` — plain text (no `*asterisks*` or `_underscores_`; the `markup` renderer would make those bold or italic respectively), with the class name as a plain backtick reference that auto-links to its docs page. When a factory composes other factories (e.g. `NULLABLE_DATA` wraps a `DataSchema` in a `NullableSchema`), name the class it ultimately returns

### Docblock standards

General docblock voice and tag standards are in the styleguide. These points are specific to this repo's docs extractor and site:

- **Overridden methods and constructors don't get their own pages.** The extractor publishes a page per public token, but a method that `override`s a base-class method, and every class `constructor`, are not among them. Keep their docblocks minimal or omit them entirely, and **never give them a `@see` tag** — it would point at a page that doesn't exist. Document the behaviour once on the base method; an `override` only needs a short line when it changes the contract in a way worth noting, and a constructor rarely needs anything (its options bag is documented on the `*Options` interface, which flattens onto the class page).
- **Strong first line (becomes the `description`).** The extractor lifts the first paragraph as the `description` shown on cards and `<meta>` tags, so it must stand alone.
- **`@example`.** Delete an `@example` when a sibling `.md` page already carries usage examples for the token (don't maintain the same example in two places — the `.md` wins).
- **Don't duplicate a documented token's docs at the call site.** The docs renderer resolves each `@param` / `@returns` / `@throws` _type_ by exact name against the docs tree. When that type is a **documented ("internal") token**, the row already links it and falls back to the token's own `description`; an **options-bag / props parameter** additionally **flattens** into one row per interface member, each carrying that member's own description and `@default`. (Heritage is **not** flattened — only the interface's directly-declared members appear.) So a JSDoc rule that merely restates what the token already says is redundant noise.
  - **Drop** the rule when its type is a documented token and the prose adds nothing beyond that token's own description. The flagship cases are the **`@param options` umbrella line and every `@param options.x` sub-line** of an options bag whose type is a documented interface (e.g. a `*SchemaOptions` or a `*Props`), and any `@returns` / `@throws` whose text just restates its documented token.
  - **Keep** the rule when its type is **not** a documented token (primitives / builtins like `string`, `number`, `boolean`, `RegExp`, `URL`, `unknown`, plain arrays / unions — there's no page to fall back to), when it gives a **positional parameter its role** (e.g. `@param arr The array to read from` stays even though `ImmutableArray` is documented), or when it explains **custom usage** the token can't (e.g. a schema `@throws` enumerating the specific `string` validation messages).
  - **Move, don't lose.** Per-subclass / per-call specifics that lived in a dropped constructor `@param` — a member's description, or a fixed default like "max defaults to 16" — move **onto the options / props interface member** as `/** description */` + `@default 16`, so the flattened row still shows them. Defaults of _inherited_ (non-redeclared) options that have nowhere to flatten are simply dropped — they're minor and visible in source.
  - **Where it bites:** mainly options bags (schemas) and React component props, but it applies anywhere a rule references a documented token.
  - **Naming a destructured bag.** A parameter destructured inline in the signature (`{ min, max }: StringSchemaOptions`) has no name of its own, so the Param column derives one: an explicit `@param` name wins, else the rest element (`...options`), else a type-derived fallback (`props` for a `*Props` type, otherwise `options`). The signature still shows the full `{ … }`. Most options bags already end with `...options` and need nothing; when a bag has no rest element and the fallback reads wrong, add a one-word `@param options` (or `@param props`) line to name it — preferred over adding an overload, since it doesn't change the type contract.
- **`@see` docs-site link.** Every token published on the docs site gets a `@see` block tag pointing at its page, so VS Code hover reveals a clickable link. Prefer the `@see` block tag over inline `{@link}` — it renders better in the hover popup. The URL pattern mirrors the docs-site routing:

  ```
  @see https://shelving.cc/<package>/<name>
  ```

  where `<package>` is the symbol's **package export subpath** — the entry it's published under in `package.json` `exports`, which is the top-level module folder (`schema`, `db`, `store`, `ui`, …) for single-index packages, or `util/<file>` for the wildcard exports — and `<name>` is the exported symbol. The deeper source-file path collapses to that package subpath. So `modules/schema/BooleanSchema.ts`'s `BooleanSchema` class → `https://shelving.cc/schema/BooleanSchema`; `modules/db/store/QueryStore.ts`'s `QueryStore` → `https://shelving.cc/db/QueryStore`; `modules/util/array.ts`'s `getArray` → `https://shelving.cc/util/array/getArray`; a class member appends its own name → `https://shelving.cc/schema/BooleanSchema/validate`.

Example shape:

```ts
/**
 * Get the first item from an array or iterable, or `undefined` if it's empty.
 *
 * @param items The array or iterable to read from.
 * @returns The first item, or `undefined` when the array is empty.
 * @example getFirst(["a", "b"]) // "a"
 * @see https://shelving.cc/util/array/getFirst
 */
```
