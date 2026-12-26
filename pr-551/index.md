# shelving

Shelving is a TypeScript toolkit for working with typed data. At its core it is a schema validation library — every schema has a `Schema.validate()` method that returns a typed value or throws a human-readable error. On top of that it provides a database provider abstraction, an API provider abstraction, observable state stores, React integration, and a large set of typed utility functions.

> Note: Shelving is in active development and does not yet follow semver.

## Installation

```sh
npm install shelving
```

Shelving is an ES module. Import from the main package or from individual module subpaths:

```ts
import { STRING, DataSchema } from "shelving";
import { MemoryDBProvider } from "shelving/db";
```

## For AI agents

The docs are also published as Markdown for LLMs and coding agents:

- <https://shelving.cc/llms.txt> is the index. <https://shelving.cc/llms-full.txt> has every page in one file.
- Add `.md` to any docs page path to get that page as Markdown, for example <https://shelving.cc/schema/StringSchema.md>.
- The npm package includes the same files in `node_modules/shelving/docs/`, so an agent can read the docs for the installed version without network access.
- The npm package also includes an [Agent Skill](https://agentskills.io/) at `node_modules/shelving/skills/shelving/SKILL.md`. It tells an agent where the docs are and which conventions to follow. To use it with Claude Code, link it into your project:

  ```sh
  mkdir -p .claude/skills && ln -s ../../node_modules/shelving/skills/shelving .claude/skills/shelving
  ```

## Changelog

See [Releases](https://github.com/dhoulb/shelving/releases) on GitHub.


## Pages

- [Guides](guides.md): Guides that explain how to use Shelving in a real project, and how to write code in the Shelving style.

## Modules

- [shelving/api](api.md): Typed, provider-based framework for HTTP API access. Define your routes as Endpoint definitions, then call them through a composable provider stack — the same pattern the shelving/db module uses for databases.
- [shelving/bun](bun.md): DBProvider implementation for PostgreSQL using Bun's built-in Bun.sql API. No external database driver is required.
- [shelving/cloudflare](cloudflare.md): DBProvider implementations for Cloudflare Workers. Two backends are available: Workers KV for simple key-value storage and D1 for relational SQL.
- [shelving/db](db.md): Typed database provider abstraction. Define your schema once as a Collection, then swap providers (in-memory, SQLite, Firestore, Cloudflare D1, …) without changing any call sites. Providers are composable wrappers — add validation, logging, or caching by stacking them in a chain.
- [shelving/error](error.md): Typed error classes for system and transport failures.
- [shelving/extract](extract.md): Turn a folder of source files into a navigable tree of documentation. extract is the engine behind the Shelving documentation site itself.
- [shelving/firebase](firebase.md): FirestoreProvider — a Cloud Firestore DBProvider that talks directly to the Firestore REST API using fetch.
- [shelving/icon/AddIcon](icon/AddIcon.md)
- [shelving/icon/CloseIcon](icon/CloseIcon.md)
- [shelving/icon/CopyIcon](icon/CopyIcon.md)
- [shelving/icon/DownIcon](icon/DownIcon.md)
- [shelving/icon/ErrorIcon](icon/ErrorIcon.md)
- [shelving/icon/ExpandIcon](icon/ExpandIcon.md)
- [shelving/icon/InfoIcon](icon/InfoIcon.md)
- [shelving/icon/LeftIcon](icon/LeftIcon.md)
- [shelving/icon/LoadingIcon](icon/LoadingIcon.md)
- [shelving/icon/MenuIcon](icon/MenuIcon.md)
- [shelving/icon/RemoveIcon](icon/RemoveIcon.md)
- [shelving/icon/RetryIcon](icon/RetryIcon.md)
- [shelving/icon/RightIcon](icon/RightIcon.md)
- [shelving/icon/ShrinkIcon](icon/ShrinkIcon.md)
- [shelving/icon/SuccessIcon](icon/SuccessIcon.md)
- [shelving/icon/TickIcon](icon/TickIcon.md)
- [shelving/icon/UpIcon](icon/UpIcon.md)
- [shelving/icon/WarningIcon](icon/WarningIcon.md)
- [shelving/markup](markup.md): A rule-based Markdown renderer that turns user-facing text into React nodes.
- [shelving/react](react.md): React hooks and context helpers for integrating Shelving shelving/store, async sequences, and API/DB providers into React components. The module is built on useSyncExternalStore and standard React patterns — no magic, no global state.
- [shelving/schema](schema.md): Schema validation for TypeScript. A Schema<T> describes how to coerce and validate an unknown value into a typed T. Schemas are the foundation of shelving — database collections, API endpoints, and form handlers all build on them.
- [shelving/sequence](sequence.md): Async-iterator primitives used throughout the shelving library. A "sequence" is an AsyncIterable<T> — something you can consume with for await...of. This module provides the building blocks for producing and connecting sequences, most importantly DeferredSequence, which lets external code drive an async iterator by resolving or rejecting it on demand.
- [shelving/store](store.md): Observable value containers for reactive state. A Store<T> holds a single current value, broadcasts changes to all active consumers, and integrates with React Suspense out of the box. Stores suppress duplicate emissions using deep equality, so consumers only see genuine changes.
- [shelving/test](test.md): Shared test fixtures and assertion helpers for Shelving's own unit tests.
- [shelving/ui](ui.md): A React component library for building Shelving apps — forms, content, layout, routing, dialogs, and the documentation-site components, all in one place.
- [shelving/util/ansi](util/ansi.md): Constants and a helper for wrapping terminal output in ANSI escape codes. Use these when writing CLI tools or test reporters that need colour and style without pulling in a third-party library.
- [shelving/util/array](util/array.md): Typed helpers for reading, validating, and immutably transforming arrays. All immutable operations return the original reference when nothing changed, which keeps React state and memoisation stable.
- [shelving/util/async](util/async.md): Helpers for working with promises and async values: detecting sync/async values, running concurrent promises safely, creating deferreds, and handling cancellation with AbortSignal.
- [shelving/util/base64](util/base64.md): Encode and decode data to and from standard Base64 and URL-safe Base64 (Base64URL). Useful for binary payloads, JWTs, cryptographic keys, and any context that needs ASCII-safe binary representation.
- [shelving/util/boolean](util/boolean.md): Type guards and assertion functions for boolean values. These follow the standard is* / assert* naming convention and pair naturally with schema validation and runtime checks.
- [shelving/util/buffer](util/buffer.md): Type guards for ArrayBuffer, ArrayBufferView, and typed arrays. Use these when a function receives an unknown binary value and needs to distinguish between a raw buffer and its various view types.
- [shelving/util/bytes](util/bytes.md): Type guards, conversion, and assertion for Uint8Array<ArrayBuffer> byte sequences. Used throughout the library wherever raw binary data is accepted — cryptographic operations, Base64 encoding, and binary I/O.
- [shelving/util/class](util/class.md): Type utilities and runtime helpers for working with class constructors and instances. Useful when you need to check whether a value is a constructor, whether an object is an instance of a particular class, or when you need to inspect property descriptors.
- [shelving/util/color](util/color.md): A Color class and accompanying helpers for parsing, representing, and converting CSS hex colours. Useful for theming, accessibility checks, and anywhere a component or tool needs to inspect or manipulate a colour value.
- [shelving/util/constants](util/constants.md): Named constants for common numeric magnitudes, time durations, whitespace characters, and control symbols. Import these instead of magic numbers to keep code readable and consistent.
- [shelving/util/crypto](util/crypto.md): Secure password hashing and verification using PBKDF2-SHA-512, plus a helper for generating cryptographically random bytes. Uses the Web Crypto API so it works in browsers, Node.js, and edge runtimes without additional dependencies.
- [shelving/util/currency](util/currency.md): Validate ISO 4217 currency codes and retrieve display metadata (symbol, smallest unit step) using the runtime's built-in Intl API. The list of supported codes comes from Intl.supportedValuesOf("currency") so it stays current without a bundled lookup table.
- [shelving/util/data](util/data.md): The Data type and its helpers are the foundation of Shelving's data layer. A Data object is a plain Record<string, unknown> — a JSON-safe object with no class prototype. Every database document, query result, and schema-validated value is a Data.
- [shelving/util/date](util/date.md): Parse, validate, format, and manipulate dates. The central idea is PossibleDate — a value that could be a date — which the helpers accept everywhere so you rarely need to call new Date() yourself.
- [shelving/util/debug](util/debug.md)
- [shelving/util/dictionary](util/dictionary.md): Typed helpers for working with { [key: string]: T } objects — called dictionaries to distinguish them from the more permissive Data type. Mirrors the naming conventions of the array and object helpers: with* for immutable updates, set*/delete* for mutable by-reference mutations.
- [shelving/util/diff](util/diff.md): Compute the minimal transformation needed to turn one value into another. Used internally by the update and sync layers to avoid sending unchanged data. Returns the special SAME symbol when the two values are deeply equal.
- [shelving/util/dispose](util/dispose.md)
- [shelving/util/duration](util/duration.md): These helpers measure the distance between two dates — in milliseconds, seconds, minutes, hours, days, weeks, months, or years — and format that distance for display. They exist so callers never have to do raw date arithmetic or wrangle Intl.DurationFormat directly.
- [shelving/util/element](util/element.md): These types and helpers describe a React-compatible element structure (type, props, key) and the generic tools for walking, filtering, and flattening collections of them. The tree-shaped layer built on top of Element — TreeElement, path resolution, and tree flattening — lives in a sibling file; see shelving/util/tree.
- [shelving/util/entity](util/entity.md): An entity is a compact "type:id" string that encodes both the kind of resource and its identifier in one value, e.g. "challenge:a1b2c3". These helpers parse and validate those strings so callers never need to split on : themselves.
- [shelving/util/entry](util/entry.md): An entry is a readonly [key, value] pair — the shape produced by Map.entries(), Object.entries(), and Array.entries(). These helpers provide a uniform way to iterate, extract, and type entries across all of those sources.
- [shelving/util/env](util/env.md): These helpers read process.env safely across Node, edge runtimes, and browser environments, where process may not exist. They follow the standard get* / require* pattern: get* returns undefined on miss, require* throws RequiredError.
- [shelving/util/equal](util/equal.md): Strict and structural equality predicates used throughout the library. The three tiers — exact, shallow, and deep — map to the same left is T type-guard pattern so they can be used interchangeably anywhere a Match function is expected.
- [shelving/util/error](util/error.md): Low-level helpers for working with error messages as plain strings. They exist to give call-site code a uniform way to extract, split, join, and annotate messages without caring whether the source is an Error object, a plain string, or any other value.
- [shelving/util/file](util/file.md): Tiny helpers for splitting filenames into base name and extension. They exist so callers never need to hand-roll lastIndexOf(".") logic or handle the dotfile edge case themselves.
- [shelving/util/filter](util/filter.md): Lightweight generic filter utilities for synchronous iterables, arrays, and async sequences. They exist to avoid having to repeat the for…of / if match / yield pattern everywhere a match function is used as a predicate.
- [shelving/util/focus](util/focus.md): Browser utility for locating the first focusable element inside a DOM subtree. Useful when you need to programmatically move keyboard focus into a dialog, panel, or other container after it becomes visible.
- [shelving/util/format](util/format.md): A collection of helpers for converting typed values into user-readable strings. All formatters respect the browser's locale by default and accept an optional locale override — they delegate to the Intl APIs where possible so internationalisation and translation are handled automatically.
- [shelving/util/function](util/function.md): Core type definitions and small utilities for working with functions. This file is the source of the AnyCaller type that threads through the whole library to produce accurate stack traces, and provides BLACKHOLE() and PASSTHROUGH() — two no-op sentinels used throughout as safe default callbacks.
- [shelving/util/geo](util/geo.md): Country codes, names, and address formatting. Provides the COUNTRIES lookup (ISO 3166-1 alpha-2), typed Country and AddressData types, and helpers for parsing and displaying country information.
- [shelving/util/hash](util/hash.md): Lightweight, deterministic string-to-number hashing. Useful for consistently mapping a string to a bucket — for example picking a stable colour, avatar, or index for a user or entity name without storing anything.
- [shelving/util/http](util/http.md): Typed utilities for building and parsing Request and Response objects using the standard Fetch API. The helpers handle content-type negotiation, body serialisation, and error-to-response conversion so you don't have to repeat that logic in every endpoint or client.
- [shelving/util/hydrate](util/hydrate.md)
- [shelving/util/index](util/index.md)
- [shelving/util/item](util/item.md): The Item type and its helpers. An Item is a Data object — a plain JSON-safe record — that also carries an id of type string | number. Every database collection in Shelving operates on items, so this is the fundamental unit of persisted data.
- [shelving/util/iterate](util/iterate.md): General-purpose utilities for working with any Iterable<T> — arrays, sets, generators, and custom iterables alike. These complement the array-specific helpers by operating lazily on any sequence without forcing materialisation.
- [shelving/util/jwt](util/jwt.md): Encode, decode, and verify JSON Web Tokens signed with HMAC SHA-512. Also provides convenience helpers for reading and writing Bearer tokens on Request objects.
- [shelving/util/lazy](util/lazy.md)
- [shelving/util/link](util/link.md): Resolve any link-shaped value — a site path, relative reference, or full URI — into an absolute URI string. Useful when building components or routing logic that must handle all three forms uniformly.
- [shelving/util/log](util/log.md): Three thin wrappers around console.log/console.error that format HTTP Request and Response objects with ANSI arrow decorators. Intended for server-side request logging in development and production.
- [shelving/util/map](util/map.md): Type definitions and helper functions for working with Map instances. Covers type guards, conversions from plain objects or iterables, mutable set/remove operations, and safe key lookups.
- [shelving/util/merge](util/merge.md): Immutably merge two values — objects, arrays, or primitives. All merge functions return the left reference unchanged when nothing actually changed, making them safe to use in memoised or reactive contexts.
- [shelving/util/null](util/null.md): Type guards, assertions, and utility types for null and nullish (null | undefined) values. Use these instead of inline === null checks to get proper TypeScript type narrowing and consistent error messages.
- [shelving/util/number](util/number.md): Type guards, conversions, rounding, clamping, and arithmetic utilities for numbers. The conversion functions (getNumber(), getInteger()) accept strings and Date instances as well as raw numbers, and always return a finite value or undefined — never NaN or Infinity.
- [shelving/util/object](util/object.md): Core immutable helpers for reading and updating plain objects, plus utility types for mutable/readonly/partial transformations. These are the building blocks for safe state management — every mutating helper returns the original reference when nothing changed.
- [shelving/util/path](util/path.md): Typed helpers for working with filesystem and URL paths. Used throughout the router to represent and manipulate AbsolutePath values — strings that always start with /.
- [shelving/util/query](util/query.md): A Query<T> is a plain object that describes filters, ordering, and a result limit for a set of data items. These helpers parse, apply, and paginate queries — the same Query type that shelving/db uses for all collection reads.
- [shelving/util/random](util/random.md): Small utilities for generating random numbers, characters, and short human-readable keys. Useful for placeholder IDs, test data, and UI token generation.
- [shelving/util/regexp](util/regexp.md): Typed wrappers and combinators for working with regular expressions. They let you test, escape, compose, and extract matches with cleaner types than the raw RegExp API.
- [shelving/util/sequence](util/sequence.md): Helpers for working with AsyncIterable sequences — repeating, driving, merging, and side-effecting streams of values. Used internally for real-time database subscriptions and polling loops.
- [shelving/util/serialise](util/serialise.md)
- [shelving/util/set](util/set.md): Typed helpers for working with JavaScript Set objects. Covers type guards, conversion, membership checks, and mutable add/delete operations.
- [shelving/util/sort](util/sort.md): A quicksort implementation and type-aware comparators that handle mixed-type values gracefully. Used internally by shelving/util/query when applying $order to items.
- [shelving/util/source](util/source.md): Two helpers for traversing a chain of Sourceable objects — objects with a .source property — and returning the first instance of a given class. Used to unwrap layered or decorated objects back to their underlying implementation.
- [shelving/util/start](util/start.md): Manage processes that have a start callback and an optional stop callback. Starter prevents double-starts and wraps errors, making it easy to build safe, disposable lifecycle objects.
- [shelving/util/string](util/string.md): Core helpers for checking, converting, sanitising, and transforming strings. Used throughout Shelving wherever user input is cleaned or URLs are generated.
- [shelving/util/template](util/template.md): Match placeholders out of a string, or render values into one. Useful when a full regular expression is overkill and you just want to extract named segments from a path or pattern.
- [shelving/util/timeout](util/timeout.md): Timeout is a thin wrapper around setTimeout that tracks its own reference and cancels any in-flight timer before setting a new one. It removes the boilerplate of saving and clearing timeout handles manually.
- [shelving/util/transform](util/transform.md): Map and transform values across arrays, objects, dictionaries, and async sequences. These are higher-order utilities that apply a function to every element or property of a collection.
- [shelving/util/tree](util/tree.md): These types and helpers describe a tree of elements — a hierarchical structure built on top of shelving/util/element, used to represent a documentation site's content hierarchy. The shelving/extract module builds trees of TreeElement nodes from source files; the shelving/ui component renders them.
- [shelving/util/types](util/types.md)
- [shelving/util/undefined](util/undefined.md): Small set of guards and assertions for undefined. Useful in filter pipelines and for writing intent-revealing code where a plain === undefined check would be less clear.
- [shelving/util/units](util/units.md): These helpers model physical units of measure — mass, length, speed, area, volume, temperature, angles, percentages, and more — and let you convert amounts between units and format them for display. They exist so callers never have to hard-code conversion factors or wrangle Intl.NumberFormat unit options directly.
- [shelving/util/update](util/update.md): Updates<T> is the mutation language for Shelving data objects. An updates object uses encoded key prefixes to describe how each field should change — set, increment, or add/remove array items — and updateData() applies those changes immutably. This is the format consumed by the shelving/db layer when writing documents.
- [shelving/util/uri](util/uri.md): These helpers work with any valid URI — including non-hierarchical ones like urn:isbn:... or mailto: — and provide typed wrappers, query-param manipulation, and safe conversion utilities. They exist because the built-in URL class has loose typing and is mutable, which can cause subtle bugs.
- [shelving/util/url](util/url.md): These helpers work specifically with hierarchical scheme://host URLs (a strict subset of URIs), and add path-matching, base-URL resolution, and active/proud link detection. They exist to handle the common navigation and routing tasks that plain URI helpers do not cover.
- [shelving/util/uuid](util/uuid.md): Three small helpers for generating and validating UUIDs. They exist to provide a normalised, dash-free UUID format and a safe way to parse untrusted input strings.
- [shelving/util/validate](util/validate.md): These helpers define the Validator<T> interface and utility functions for applying validators to single values, arrays, dictionaries, and full data objects. They exist to give all Shelving validators a common contract and to collect field-level errors before throwing — rather than stopping at the first failure.
- [shelving/util/vector](util/vector.md): Store and compare vectors of numbers, for example text embeddings for search. A VectorArray is a Float32Array.
- [shelving/util/xml](util/xml.md): Two small helpers for producing XML strings from data objects. They exist for cases where you need to serialise a plain data structure to XML without pulling in a full XML library.
