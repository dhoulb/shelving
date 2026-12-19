# Collection

`Collection` is the typed definition of a database table. It combines a name, a value schema for its ids, and a data schema into a single object that every provider method uses as its source of truth for types and validation.

By convention, instantiated collections are constants and use `UPPERCASE`.

## Concepts

### Collection structure

A `Collection<N, I, T>` carries three things, and optional index details:

- `name` — the string key used as the table or collection name in the database.
- `id` — an `IdentifierSchema<I>` for the ids of the collection's items. `COLLECTION()` takes a value schema for the ids and wraps it. Use `STRING_ID` for string ids, or `INTEGER_ID` for number ids that the database makes (see below).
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

### Identifiers

An `IdentifierSchema` is the schema for the id of a row in a collection. It validates with its source, the value schema of the collection's ids, and its `collection` says which table the ids belong to. `Collection.id` is the identifier schema of the collection itself.

Use a sugar factory for a prop that holds the id of a row in another collection. Each one validates like the target's own ids, and has the same type:

| Factory          | Database rule                                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `ID(USERS)`      | A link only. The database does not check it.                                                                                  |
| `FOREIGN(USERS)` | A foreign key. A write needs the user to exist. A delete of the user fails while rows point at it (`ON DELETE NO ACTION`).    |
| `FOREIGN(USERS, true)` | A foreign key. A write needs the user to exist. A delete of the user deletes the rows that point at it (`ON DELETE CASCADE`). |

- A foreign key prop needs a declared index that starts with the prop, so a delete of a target can find the rows that point at it. `DBMigrator` throws a `RequiredError` if there is none.
- A foreign key prop can be `NULLABLE()` or `OPTIONAL()`. A `null` points at nothing.
- An id in an array (`ARRAY(FOREIGN(USERS))`) or in nested data (`DATA({ by: FOREIGN(USERS) })`) is a link only. PostgreSQL cannot put a foreign key on them.
- `PostgresMigrator` makes real foreign keys. `ConstraintsDBProvider` checks them in tests, on any provider. `SQLiteMigrator` and Firestore do not make them, so the props are links only there.
- `addItem()` makes string ids with `getRandomKey(20)` on every provider, so ids look the same everywhere and fit `STRING_ID`. For number ids (a `NumberSchema` source), the database makes the id.

```ts
import { COLLECTION, FOREIGN, STRING_ID } from "shelving/db";
import { STRING } from "shelving/schema";

const USERS = COLLECTION("users", STRING_ID, { name: STRING });
const POSTS = COLLECTION("posts", STRING_ID, { owner: FOREIGN(USERS), title: STRING }, { indexes: [["owner"]] });
const COMMENTS = COLLECTION("comments", STRING_ID, { post: FOREIGN(POSTS, true), text: STRING }, { indexes: [["post"]] });
```

A collection does not exist yet when its own props are made, so use `SELF` for a prop that points at a row in the same collection. The `Collection` constructor binds it to the collection, so it validates like the collection's own ids, and `COLLECTION()` gives it the type of those ids (string or number).

```ts
import { COLLECTION, FOREIGN, ID, SELF, STRING_ID } from "shelving/db";
import { ARRAY, NULLABLE, STRING } from "shelving/schema";

const FOLDERS = COLLECTION(
	"folders",
	STRING_ID,
	{ parent: NULLABLE(FOREIGN(SELF, true)), links: ARRAY(ID(SELF)), name: STRING },
	{ indexes: [["parent"]] },
);
```

#### Ids point up to the owner

Put an id on the child, and point it up to its owner: `post.owner → user`. Never point an id down from the owner to a child, e.g. `user.pinnedPost → post`. Put a "down" fact on the child: `post.pinned = true`.

- The collections have no import cycles. `POSTS` imports `USERS`, and `USERS` does not import `POSTS`.
- A row can point at a row in its own table with `SELF` or `SELF`, e.g. a parent. The rows stay in one table, so this still shards by owner.
- Rows shard cleanly by owner.

### Joins

`DBProvider.getJoinedQuery()` and `DBProvider.getJoinedItem()` read some items and the items that their ids point at, in one call. Name the id props to follow. A dotted key follows an id on the items of an earlier key.

```ts
const [attempts, users, challenges, badges] = await db.getJoinedQuery(ATTEMPTS, { status: "active", $limit: 20 }, [
	"user",
	"challenge",
	"challenge.badge",
]);
const [attempt, owners] = await db.getJoinedItem(ATTEMPTS, "a1", ["user"]);
```

- The result is flat: the base items (or the item, or `undefined`), then one list of items for each key, in the order of the keys. Each list has no repeats, so each one can go into its own table in a cache.
- A key is an `ID()` or `FOREIGN()` prop, or an `ARRAY()` of one. It can be `NULLABLE()` or `OPTIONAL()`. A typo, or a prop that is not an id, is a type error.
- The types follow each id to its target, because `COLLECTION()` keeps the props schemas in its type (`Collection`'s 4th type parameter). A `SELF` prop follows to the collection it is in, at each step.
- A target that does not exist is left out of its list.
- The base version runs `getQuery()`, then reads the targets of each key by id, 30 ids at a time. A provider can override it with a faster way.
- An endpoint returns the lists as a named object (`DATA({ attempts: ATTEMPTS.queryItems, users: USERS.items })`), so `HydratingAPIProvider` saves each one.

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
import { COLLECTION, FOREIGN, INTEGER_ID, STRING_ID } from "shelving/db";
import { BOOLEAN, STRING } from "shelving/schema";

// String identifiers.
const POSTS = COLLECTION("posts", STRING_ID, {
	title: STRING,
	body: STRING,
	published: BOOLEAN,
});

// Auto-increment integer identifiers, and a foreign key to a post.
const COMMENTS = COLLECTION("comments", INTEGER_ID, { post: FOREIGN(POSTS, true), message: STRING }, { indexes: [["post"]] });
```

### Declare indexes

Give the indexes in the options, the fourth argument. Write each index as a list of keys, in the same syntax as `$order` in a query: a `!` prefix makes a key descending, and a `[]` suffix indexes each item of an array prop (for `key[]` filters). For a unique index, or to say why the index exists, give an object with `keys`, `unique` and `why`. TypeScript checks that each key is a prop of the collection.

```ts
const POSTS = COLLECTION(
	"posts",
	STRING_ID,
	{ owner: FOREIGN(USERS), when: NUMBER, username: STRING, tags: ARRAY(STRING), body: STRING },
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

`INDEX()` and `UNIQUE()` declare an index outside the collection, by its table name. Use them when an index belongs to one backend only, or to keep a long list of indexes in another file. Give them in the same list as the collections. The collection for the table must be in the list too, else `getDBTables()` throws a `RequiredError`, because the index needs the collection's schema.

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
