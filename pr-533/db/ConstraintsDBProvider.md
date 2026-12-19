# ConstraintsDBProvider

- Kind: class
- Import: `import { ConstraintsDBProvider } from "shelving/db";`
- Extends: `ThroughDBProvider<I, T>`

Database provider that checks each query against the declared indexes, and checks foreign keys and unique indexes, before it passes the operation to its source.

- Give it the collections and the indexes from `INDEX()`, the same list that a `DBMigrator` or `getFirestoreIndexes()` gets.
- Every query needs a declared index, also a query on one key, so the same code runs well on PostgreSQL and Firestore. Only a query on the whole table or by `id` needs none (see `getDBQueryIndex()` and `isDBQueryIndexed()`).
- A query that no declared index covers throws a `RequiredError` that names the collection, the query and the index it needs, so you can copy the index into the code.
- A query that reads a key in `CollectionOptions.unindexed` needs an index with exactly its keys, because Firestore has no single-field index for that key.
- A write that gives two items the same values for the keys of a `UNIQUE()` index throws a `ValueError`. An item with a `null` or missing value in a key is not checked, as in PostgreSQL.
- A write that sets a `FOREIGN()` or `CASCADE()` prop to the id of an item that does not exist throws a `RequiredError`.
- A delete of an item that a `FOREIGN()` prop in a declared collection points at throws a `ValueError`. A delete of an item that a `CASCADE()` prop points at deletes the items that point at it too, and their own cascades.
- A delete reads every item it deletes before it deletes any, so a `ValueError` leaves the data as it was. The deletes are not atomic: call it in `transact()` when that matters.
- Use it in tests and development, to find a missing index or a broken link before you deploy. `getDBLintPlugin()` checks the queries in your code before they run. Production does not need it: PostgreSQL makes real foreign keys, and a query with no index is only slower. It adds a little time to each operation.

Checks each query against the declared indexes, and checks foreign keys, before it passes the operation to its source. Use it in tests and development, so a query with no index or a broken link fails in `bun test`, and not in production after a deploy.

## Things to know

- Give it the same list that `DBMigrator.migrate()` and `getFirestoreIndexes()` get: the collections, and the indexes from `INDEX()`.
- Every query needs a declared index, also a query on one key. PostgreSQL makes no index on its own, and Firestore's free single-field indexes are a Firestore habit, so the same rules work on both.
- A query with no index throws `RequiredError`. The message names the collection and the index that the query needs, so you can copy it into the code. The error also has `collection`, `query` and `index` fields.
- It only checks the queries that run. `getDBLintPlugin()` checks every query in the code, with the same rules, before it runs.
- Do not use it in production: it adds a little time to each query.
- A write that gives two items the same values for the keys of a `UNIQUE()` index throws `ValueError`. A `null` or missing value is not checked, as in PostgreSQL. A query write (`ConstraintsDBProvider.updateQuery()`, `ConstraintsDBProvider.setQuery()`) on a table with a unique index reads the items first.

## Foreign keys

It checks each `FOREIGN()` and `CASCADE()` prop (see `IdentifierSchema`), the same as PostgreSQL does with the foreign keys that `PostgresMigrator` makes. This lets a Memory or Firestore test catch a broken link.

- A write (`addItem()`, `setItem()`, `updateItem()`, `upsertItem()`, `setQuery()`, `updateQuery()`) that sets a foreign key prop to the id of an item that does not exist throws `RequiredError`. A `null` points at nothing, so it passes.
- A delete of an item that a `FOREIGN()` prop points at throws `ValueError`. It finds the rows with a query on the prop, in each collection in its list.
- A delete of an item that a `CASCADE()` prop points at deletes the rows that point at it, then their own cascades.
- It reads every item that a delete reaches before it deletes any, so a `ValueError` leaves the data as it was. The deletes are not atomic: call it in `DBProvider.transact()` when that matters.
- Firestore has no foreign keys, so a `FOREIGN()` or `CASCADE()` prop is a link only there. Delete the child items in code: this provider makes a test fail when you forget.

## Rules

`getDBQueryIndex()` gets the index a query needs, and `isDBQueryIndexed()` checks the declared indexes for it.

- A query on the whole table (no filters and no `$order`) or by `id` (an `id` filter, or only `$order: "id"`) needs no index.
- A sort by `id` (ascending) after the other keys adds no key, so `{ owner, "id>": after, $order: "id" }` needs `["owner"]`. Firestore ends every index with the id.
- Any other query needs an index with every equality key first (in any order), then the `$order` keys with their directions, then each range key that is not in `$order` (ascending, by name). Equality filters are `key`, `key[]` and a list of values. Range filters are `key<`, `key<=`, `key>`, `key>=`, `!key` and a `!key` list.
- A longer index also serves a query with only equality keys, or with one key, when its first keys are the query's keys. Firestore serves these with its single-field indexes, and PostgreSQL reads the start of the index.
- A query that reads a key in `CollectionOptions.unindexed` needs an index with exactly its keys, because Firestore has no single-field index for that key.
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
await provider.getQuery(POSTS, { owner: "dave" }); // Passes: the start of an index.
await provider.getQuery(POSTS, { public: true });
// Throws RequiredError: Query on "posts" needs an index: INDEX("posts", ["public"])
await provider.getQuery(POSTS, { owner: "dave", $order: "when" });
// Throws RequiredError: Query on "posts" needs an index: INDEX("posts", ["owner", "when"])
```

Check one query without running it with `ConstraintsDBProvider.checkQuery()`.

```ts
import { CASCADE, COLLECTION, ConstraintsDBProvider, FOREIGN, MemoryDBProvider, STRING_ID } from "shelving/db";
import { STRING } from "shelving/schema";

const USERS = COLLECTION("users", STRING_ID, { name: STRING });
const POSTS = COLLECTION("posts", STRING_ID, { owner: FOREIGN(USERS), title: STRING }, { indexes: [["owner"]] });
const COMMENTS = COLLECTION("comments", STRING_ID, { post: CASCADE(POSTS), text: STRING }, { indexes: [["post"]] });

const provider = new ConstraintsDBProvider(new MemoryDBProvider(), USERS, POSTS, COMMENTS);

await provider.setItem(POSTS, "p1", { owner: "nobody", title: "Hi" });
// Throws RequiredError: Foreign key "posts.owner" must point at an item in "users"

await provider.deleteItem(USERS, "dave"); // Throws ValueError while posts point at dave.
await provider.deleteItem(POSTS, "p1"); // Deletes the comments on p1 too.
```

Check the foreign keys of some data without writing it with `ConstraintsDBProvider.checkForeignKeys()`.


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

- [ConstraintsDBProvider.checkForeignKeys()](ConstraintsDBProvider/checkForeignKeys.md): Check that each FOREIGN() or CASCADE() prop in some data points at an item that exists.
- [ConstraintsDBProvider.checkUnique()](ConstraintsDBProvider/checkUnique.md): Check that items do not break a UNIQUE() index on their table: no two items have the same values for its keys.
- [ConstraintsDBProvider.checkQuery()](ConstraintsDBProvider/checkQuery.md): Check that a declared index covers a query.
