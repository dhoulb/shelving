# getDBLintPlugin()

- Kind: function
- Import: `import { getDBLintPlugin } from "shelving/db";`

Get a lint plugin whose `query-index` rule checks each query in the code against the declared indexes, before the code runs.

- Give it the exports of the module that declares your collections, e.g. `import * as COLLECTIONS from "./collections.ts"`. It finds each `Collection` by its export name, and each index from `INDEX()`.
- It checks the query given to any method or function whose name ends in `Query` (e.g. `getQuery()`, `countQuery()`, `deleteQuery()`, or your own `getPagedQuery()`): the argument after the first collection constant. It also checks the object that a function with a `CollectionQuery<typeof X>` return type returns, and the object given to a variable with that type.
- It uses the same rules as `ConstraintsDBProvider` (see `getDBQueryIndex()` and `isDBQueryIndexed()`), and reports the `INDEX()` that a query needs.
- It reads the keys and `$order` of a query, never its values. So it reports a query that it can not read: a spread, a computed key, an `$order` that is not a string, or a query from a parameter.
- It reports a function with a `Query<T>` return type that names no collection. `Query<CollectionItem<typeof X>>` names `X`.

Get a lint plugin that checks every query in your code against the declared indexes, before the code runs. `ConstraintsDBProvider` checks only the queries that your tests run. This rule reads the code, so it also finds a query that no test reaches.

## Things to know

- It is a plugin in the ESLint shape, so `bun lint` runs it (and ESLint and oxlint can too). Its one rule is `query-index`.
- Give it the exports of the module that declares your collections. It finds each `Collection` by its export name, and each index from `INDEX()`.
- It uses the same rules as `ConstraintsDBProvider`, and its message names the `INDEX()` that a query needs.
- It reads the keys and `$order` of a query, never the values, so the values can be any code.
- It checks a query in three places:
  - The query given to any method or function whose name ends in `Query`: the argument after its first collection constant. This covers `getQuery()`, `countQuery()`, `setQuery()`, `updateQuery()`, `deleteQuery()`, and your own functions, e.g. `getPagedQuery(db, POSTS, query)`.
  - The object that a function with a `CollectionQuery<typeof X>` (or `Query<CollectionItem<typeof X>>`) return type returns.
  - The object given to a variable with that type.
- A query method can also take a call to a query function, or a variable that one of these places sets.
- It reports a query that it can not read: a spread, a computed key, an `$order` that is not a string or an array of strings, or a query from a parameter. Write the query out, or split it into one query function for each case.
- It reports a function with a `Query<T>` return type that names no collection. Use `CollectionQuery<typeof X>`, or `Query<CollectionItem<typeof X>>`.
- A query on a collection from a variable can only need no index, e.g. `{ id }`, because the rule can not tell which table it is. A function that runs queries for its callers (like `getPagedQuery()` above) takes its collection and query as parameters: turn the rule off on that one line with `// eslint-disable-next-line shelving/query-index`, because each caller's query is checked.

## Usage

```ts
// collections.ts
import { COLLECTION, type CollectionQuery, INDEX } from "shelving/db";
import { NUMBER, STRING } from "shelving/schema";

export const POSTS = COLLECTION("posts", STRING, { owner: STRING, when: NUMBER, public: STRING }, { indexes: [["owner", "!when"]] });
export const PUBLIC_POSTS = INDEX("posts", ["public", "!when"], "The newest public posts.");

export function getPostsQuery(owner: string): CollectionQuery<typeof POSTS> {
	return { owner, $order: "!when" };
}
```

```js
// eslint.config.js
import { getDBLintPlugin } from "shelving/db";
import * as COLLECTIONS from "./collections.ts";

export default [
	{ files: ["api/**/*.ts"], plugins: { shelving: getDBLintPlugin(COLLECTIONS) }, rules: { "shelving/query-index": "error" } },
];
```

```ts
await db.getQuery(POSTS, getPostsQuery("dave")); // Passes.
await db.getQuery(POSTS, { public: "yes", $order: "!when", $limit: 10 }); // Passes.
await db.getQuery(POSTS, { owner: "dave", $order: "when" });
// Query on "posts" needs an index: INDEX("posts", ["owner", "when"])
await db.getQuery(POSTS, { owner: "dave", ...filters });
// Query can not use a spread: write each key out, so its index can be checked
```

Run it with `bun lint`.


## Signatures

```ts
getDBLintPlugin(exports: ImmutableDictionary<unknown>): DBLintPlugin
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `exports` | `ImmutableDictionary<unknown>` | The exports of the module that declares the collections, and any indexes from `INDEX()`. |

## Returns

| Type | Description |
| --- | --- |
| `DBLintPlugin` | The plugin, with one rule, `query-index`. |

## Throws

| Type | Description |
| --- | --- |
| `unknown` | `RequiredError` if an index from `INDEX()` is on a table that no collection in the exports has. |
