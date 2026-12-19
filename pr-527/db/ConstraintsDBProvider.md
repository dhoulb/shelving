# ConstraintsDBProvider

- Kind: class
- Import: `import { ConstraintsDBProvider } from "shelving/db";`
- Extends: `ThroughDBProvider<I, T>`

Database provider that checks each query against the declared indexes, with Firestore's strict rules, before it passes the query to its source.

- Give it the collections and the indexes from `INDEX()`, the same list that a `DBMigrator` or `getFirestoreIndexes()` gets.
- A query that no declared index covers throws a `RequiredError` that names the collection, the query and the index it needs, so you can copy the index into the code.
- A query that filters or sorts on a key in `CollectionOptions.unindexed` throws a `RequiredError` too.
- Use it in tests and development, to find a missing index before you deploy. PostgreSQL does not need it: its planner picks the indexes, and a query with no index is only slower. It adds a little time to each query.
- It does not yet enforce unique indexes.

Checks each query against the declared indexes before it passes the query to its source. Use it in tests and development, so a query with no index fails in `bun test`, and not in production after a deploy.

## Things to know

- Give it the same list that `DBMigrator.migrate()` and `getFirestoreIndexes()` get: the collections, and the indexes from `INDEX()`.
- It uses Firestore's strict rules, so a query that passes here also has an index in Firestore.
- A query with no index throws `RequiredError`. The message names the collection and the index that the query needs, so you can copy it into the code. The error also has `collection`, `query` and `index` fields.
- A query that filters or sorts on a key in `CollectionOptions.unindexed` throws `RequiredError` too.
- PostgreSQL does not need it. The planner picks the indexes, and a query with no index is only slower. Do not use it in production: it adds a little time to each query.
- It does not enforce unique indexes yet.

## Rules

- A query with only equality filters (`key`, `key[]`, or a list of values) and no `$order` needs no composite index.
- A query on one field (a filter, a `$order`, or both, on the same key) needs no composite index.
- Any other query needs an index with every equality key first (in any order, and either direction), then the `$order` keys with their directions, then each range key that is not in `$order` (ascending, by name). Range filters are `key<`, `key<=`, `key>`, `key>=`, `!key` and a `!key` list.
- A nearest query (`key~`) needs a vector index on the key, after every filter key.
- `$limit` does not change the index.

## Usage

```ts
import { COLLECTION, ConstraintsDBProvider, INDEX, MemoryDBProvider } from "shelving/db";
import { BOOLEAN, NUMBER, STRING } from "shelving/schema";

const POSTS = COLLECTION("posts", STRING, { owner: STRING, when: NUMBER, public: BOOLEAN }, { indexes: [["owner", "!when"]] });
const INDEXES = [INDEX("posts", ["public", "!when"], "The newest public posts.")];

const provider = new ConstraintsDBProvider(new MemoryDBProvider(), POSTS, ...INDEXES);

await provider.getQuery(POSTS, { owner: "dave", $order: "!when" }); // Passes.
await provider.getQuery(POSTS, { owner: "dave" }); // Passes: only equality filters.
await provider.getQuery(POSTS, { owner: "dave", $order: "when" });
// Throws RequiredError: Query on "posts" needs an index: INDEX("posts", ["owner", "when"])
```

Check one query without running it with `ConstraintsDBProvider.checkQuery()`.


## Signatures

```ts
new ConstraintsDBProvider<I, T>(source: DBProvider<I, T>, ...declarations: ImmutableArray<DBDeclaration>)
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `source` | `DBProvider<I, T>` |  |
| `declarations` | `ImmutableArray<DBDeclaration>` |  |

## Returns

| Type | Description |
| --- | --- |
| `ConstraintsDBProvider<I, T>` |  |

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `tables` | `ReadonlyMap<string, DBTable>` | Each declared collection by its name, with every index on its table. Read only. |

## Examples

```ts
const provider = new ConstraintsDBProvider(new MemoryDBProvider(), POSTS, USERS, ...INDEXES);
```

## Methods

- [ConstraintsDBProvider.checkQuery()](ConstraintsDBProvider/checkQuery.md): Check that a declared index covers a query.
