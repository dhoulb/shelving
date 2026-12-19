# db

Typed database provider abstraction. Define your schema once as a `Collection`, then swap providers (in-memory, SQLite, Firestore, Cloudflare D1, …) without changing any call sites. Providers are composable wrappers — add validation, logging, or caching by stacking them in a chain.

## Concepts

### Collection

A `Collection` is a declarative description of a database table or collection. It extends `DataSchema` and carries three things: a string `name`, an `id` schema (an `IdentifierSchema` around the value schema of the ids), and a data schema (the shape of each record).

```ts
import { COLLECTION, FOREIGN, STRING_ID } from "shelving/db";
import { BOOLEAN, STRING } from "shelving/schema";

const USERS = COLLECTION("users", STRING_ID, { name: STRING });
const POSTS = COLLECTION(
	"posts",
	STRING_ID,
	{ owner: FOREIGN(USERS), title: STRING, body: STRING, published: BOOLEAN },
	{ indexes: [["owner"]] },
);
```

`ID()`, `FOREIGN()` and `CASCADE()` make a prop that holds the id of a row in another collection. `FOREIGN()` and `CASCADE()` are foreign keys: `PostgresMigrator` makes them, and `ConstraintsDBProvider` checks them in tests. Ids point up to the owner (`post.owner → user`), never down. See `IdentifierSchema` for the rules.

`Collection` is the single source of truth for both runtime validation and TypeScript types. All provider methods are generic over the collection so the compiler tracks `id` and `data` types automatically.

### DBProvider

`DBProvider` is the abstract base class every backend implements. Its surface covers:

| Category               | Methods                                                                                                                                                                                   |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Single item            | `DBProvider.getItem()`, `DBProvider.requireItem()`, `DBProvider.addItem()`, `DBProvider.setItem()`, `DBProvider.updateItem()`, `DBProvider.upsertItem()`, `DBProvider.deleteItem()`       |
| Single item (realtime) | `DBProvider.getItemSequence()`                                                                                                                                                            |
| Queries                | `DBProvider.getQuery()`, `DBProvider.countQuery()`, `DBProvider.setQuery()`, `DBProvider.updateQuery()`, `DBProvider.deleteQuery()`, `DBProvider.getFirst()`, `DBProvider.requireFirst()` |
| Query (realtime)       | `DBProvider.getQuerySequence()`                                                                                                                                                           |

`.getItemSequence()` and `.getQuerySequence()` return `AsyncIterable` — iterate them with `for await...of` to receive realtime updates as data changes.

### Query syntax

Query objects use encoded key names alongside plain field names:

```ts
{ status: "active" }        // equality
{ "!status": "banned" }     // not-equal  (!key)
{ "count>": 10 }            // greater-than (key>)
{ "tags[]": "typescript" }  // array-contains (key[])
{ "vector~": vector }       // nearest first (key~), needs $limit
{ $order: "name" }          // order by field
{ $limit: 20 }              // page size
```

### Provider composition

Providers are layered wrappers. Each takes a `source` and delegates to it, intercepting only what it needs.

- **`MemoryDBProvider`** — fully in-memory, ideal for testing and as a lightweight standalone store.
- **`ValidationDBProvider`** — validates data in and out using the collection's schema. Throws `ValueError` on bad data from the backend.
- **`ConstraintsDBProvider`** — checks in tests that a declared index covers each query, and checks foreign keys and unique indexes. `getDBLintPlugin()` checks the queries in the code with the same rules, before they run. Throws `RequiredError` that names the index a query needs, or a missing target. Blocks and cascades deletes.
- **`ThroughDBProvider`** — identity wrapper; extend this to intercept only specific methods (e.g. `DebugDBProvider`).
- **`SQLiteProvider`** / **`PostgresProvider`** — SQL-backed abstract providers. Concrete subclasses bind them to a specific driver.

Cloud providers live in the `shelving/cloudflare` and `shelving/firebase` sibling modules.

### Migrations

`DBMigrator` is an abstract base for schema migrations. SQL-backed providers ship `SQLiteMigrator` and `PostgresMigrator`, which implement `DBMigrator.migrate()` to create or alter tables to match the current collection schemas, and to make the indexes that each collection declares in `CollectionOptions.indexes`, or that `INDEX()` declares outside a collection. They hold back drops unless you set the `drop` option.

## Usage

### Define a collection and build a provider chain

```ts
import { COLLECTION, MemoryDBProvider, ValidationDBProvider } from "shelving/db";
import { STRING, BOOLEAN } from "shelving/schema";

const POSTS = COLLECTION("posts", STRING, {
	title: STRING,
	body: STRING,
	published: BOOLEAN,
});

// In production replace MemoryDBProvider with a real backend (Firestore, D1, …).
const provider = new ValidationDBProvider(new MemoryDBProvider());
```

### Read and write items

```ts
// Add a new item — returns the generated id.
const id = await provider.addItem(POSTS, { title: "Hello world", body: "First post.", published: false });

// Read it back.
const post = await provider.getItem(POSTS, id);

// Partial update.
await provider.updateItem(POSTS, id, { published: true });

// Delete.
await provider.deleteItem(POSTS, id);
```

### Query items

```ts
const posts = await provider.getQuery(POSTS, {
	published: true,
	$order: "title",
	$limit: 10,
});
```

### Realtime subscriptions

```ts
for await (const post of provider.getItemSequence(POSTS, id)) {
	console.log(post); // emits whenever this item changes
}
```

## React integration

The `shelving/react` module's `createDBContext()` is the primary way to use a provider in a React app. It creates a context that wraps a provider (in a client app, typically a `MemoryDBProvider` that `HydratingAPIProvider` fills) and exposes typed hooks — `DBContext.useItem()` and `DBContext.useQuery()` — that return reactive `Store` instances and suspend automatically while loading.

```ts
import { createDBContext } from "shelving/react";
import { MemoryDBProvider } from "shelving/db";

export const DB = new MemoryDBProvider();
export const { DBContext, useItem, useQuery } = createDBContext(DB);
```

See the `shelving/react` module for full usage.
