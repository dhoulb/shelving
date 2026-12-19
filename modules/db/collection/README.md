# Collection

`Collection` is the typed definition of a database table. It combines a name, an identifier schema, and a data schema into a single object that every provider method uses as its source of truth for types and validation.

By convention, instantiated collections are constants and use `UPPERCASE`.

## Concepts

### Collection structure

A `Collection<N, I, T>` carries three things, and optional index details:

- `name` — the string key used as the table or collection name in the database.
- `id` — a `Schema<I>` that validates the identifier type. Use `INTEGER` for auto-increment integer IDs, `STRING` for UUIDs, or any other schema.
- The data schema — the shape of each record, defined as a plain object of named schemas. `Collection` extends `DataSchema`, so it validates data directly via `Schema.validate()`.
- `indexes` — the indexes on the table, from `CollectionOptions.indexes`. A `DBMigrator` makes them (see below).
- `unindexed` — the keys that no query reads, from `CollectionOptions.unindexed`.

It also exposes schemas for API results. Each one points back at the collection with `source`, so `HydratingAPIProvider` knows which collection a result belongs to:

| Schema                                                 | Validates                                                                                   | Hydrates                                                         |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `collection.item` (`CollectionItemSchema`)             | One complete item (`id` + data)                                                             | Sets the item. `NULLABLE(collection.item)` deletes it on `null`. |
| `collection.items` (`CollectionItemsSchema`)           | A list of complete items                                                                    | Sets each item.                                                  |
| `collection.query` (`CollectionQuerySchema`)           | A `Query` — each key must be `id` or a prop path, and each value must match its prop schema | Nothing on its own.                                              |
| `collection.queryItems` (`CollectionQueryItemsSchema`) | `QueryItems`: a query and the complete list of items that answer it                         | Sets each item, and marks the query as loaded.                   |

`collection.updates` (`UpdatesSchema`) validates an `Updates` object for the item data in the same way. `ValidationDBProvider` uses it, and `collection.query`.

`ARRAY(collection.item)` validates the same value as `collection.items`, but it does not point at the collection, so it does not hydrate.

### The `ID` constant

`ID` is the default integer identifier schema (step 1, safe integer range). Import it when you want an explicit integer ID or when extending a collection.

### Utility types

The module exports helper types to extract typed parts from a `Collection` variable without repetition:

| Type                        | Extracts                  |
| --------------------------- | ------------------------- |
| `CollectionName<C>`         | The string literal name   |
| `CollectionIdentifier<C>`   | The identifier type `I`   |
| `CollectionData<C>`         | The data type `T`         |
| `CollectionItem<C>`         | `Item<I, T>`              |
| `OptionalCollectionItem<C>` | `Item<I, T> \| undefined` |
| `CollectionItems<C>`        | `readonly Item<I, T>[]`   |

## Usage

### Define a collection

```ts
import { COLLECTION } from "shelving/db";
import { STRING, BOOLEAN, INTEGER } from "shelving/schema";

// String (UUID) identifiers.
const POSTS = COLLECTION("posts", STRING, {
	title: STRING,
	body: STRING,
	published: BOOLEAN,
});

// Auto-increment integer identifiers.
const COMMENTS = COLLECTION("comments", INTEGER, {
	postId: INTEGER,
	message: STRING,
});
```

### Declare indexes

Give the indexes in the options, the fourth argument. Write each index as a list of keys, in the same syntax as `$order` in a query: a `!` prefix makes a key descending, and a `[]` suffix indexes each item of an array prop (for `key[]` filters). For a unique index, or to say why the index exists, give an object with `keys`, `unique` and `why`. TypeScript checks that each key is a prop of the collection.

```ts
const POSTS = COLLECTION(
	"posts",
	ID,
	{ owner: STRING, when: NUMBER, username: STRING, tags: ARRAY(STRING), body: STRING },
	{
		indexes: [["owner", "!when"], { keys: ["username"], unique: true, why: "Find a post by its username." }, ["tags[]", "!when"]],
		unindexed: { body: "No query reads it." },
	},
);
POSTS.indexes[0]?.name; // "shelving_posts_owner_when_desc"
```

`SQLiteMigrator` and `PostgresMigrator` make each index, and drop an index that is no longer declared (see `DBMigrator`). `getFirestoreIndexes()` in `shelving/firebase` makes the Firestore index config from the same list, and `ConstraintsDBProvider` checks in tests that each query has an index.

`unindexed` lists the keys that no query reads, with why for each. Firestore indexes every field by itself, so `getFirestoreIndexes()` lists these keys as exemptions, which makes writes cheaper.

### Declare an index outside a collection

`INDEX()` and `UNIQUE_INDEX()` declare an index outside the collection, by its table name. Use them when an index belongs to one backend only, or to keep a long list of indexes in another file. Give them in the same list as the collections. The collection for the table must be in the list too, else `getDBTables()` throws a `RequiredError`, because the index needs the collection's schema.

```ts
const INDEXES = [INDEX("posts", ["owner", "!when"], "The posts of a user, newest first.")];
await migrator.migrate(POSTS, USERS, ...INDEXES);
```

An index has the same name when you declare it on a collection or outside it, so you can move it from one place to the other and the migrator does not make it again.

### Validate data directly

Because `Collection` extends `DataSchema`, you can call `.validate()` on it:

```ts
const clean = POSTS.validate({ title: "Hi", body: "World", published: false });
// { title: "Hi", body: "World", published: false }

POSTS.validate({ title: "" });
// throws "title: Required"
```

### Extract types

```ts
import type { CollectionItem, CollectionData } from "shelving/db";

type Post = CollectionData<typeof POSTS>; // { title: string; body: string; published: boolean }
type PostItem = CollectionItem<typeof POSTS>; // { id: string; title: string; body: string; published: boolean }
```
