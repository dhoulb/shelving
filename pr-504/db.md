# shelving/db

- Kind: module
- Import: `import { … } from "shelving/db";`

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

`ID()`, `FOREIGN()` make a prop that holds the id of a row in another collection. `FOREIGN()` are foreign keys: `PostgresMigrator` makes them, and `ConstraintsDBProvider` checks them in tests. Ids point up to the owner (`post.owner → user`), never down. See `IdentifierSchema` for the rules.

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


## Functions

- [COLLECTION()](db/COLLECTION.md): Create a Collection from a name, a value schema for its ids, and a data schema.
- [getDBTables()](db/getDBTables.md): Get each collection in a list of collections and indexes, with every index on its table.
- [INDEX()](db/INDEX.md): Declare an index outside a collection, on the table of a collection with this name.
- [UNIQUE()](db/UNIQUE.md): Declare a unique index outside a collection, on the table of a collection with this name.
- [formatDBIndexKeys()](db/formatDBIndexKeys.md): Format the keys of an index back into the $order syntax, e.g. ["owner", "!when", "tags[]"].
- [getDBQueryIndex()](db/getDBQueryIndex.md): Get the index that a query needs, or undefined if it needs none.
- [isDBQueryIndexed()](db/isDBQueryIndexed.md): Does one of a list of indexes serve the index that a query needs?
- [isDBIndex()](db/isDBIndex.md): Is an unknown value a DBIndex?
- [isDBIndexName()](db/isDBIndexName.md): Is an index or constraint name one that shelving makes, so a migrator owns it?
- [getDBName()](db/getDBName.md): Get the name of an index or constraint that shelving makes, with the shelving_ prefix, so a migrator knows that it owns it.
- [ID()](db/ID.md): Create an IdentifierSchema for the id of a row in a collection, with no foreign key.
- [FOREIGN()](db/FOREIGN.md): Create an IdentifierSchema for a foreign key: the id of a row in a collection that must exist.
- [getDBForeignKeys()](db/getDBForeignKeys.md): Get the foreign keys of a collection: each top-level prop that is a FOREIGN() identifier.
- [getDBJoins()](db/getDBJoins.md): Get the joins of a query, and split its filters into the filters on the base collection and the filters through each join.
- [getDBLintPlugin()](db/getDBLintPlugin.md): Get a lint plugin whose query-index rule checks each query in the code against the declared indexes, before the code runs.
- [isJoinFiltered()](db/isJoinFiltered.md): Does a query filter through a join?
- [replayOperations()](db/replayOperations.md): Replay a list of database operations onto a provider, re-issuing each one in order.

## Classes

- [CollectionCache](db/CollectionCache.md): Cache of ItemStore and QueryStore objects for a single collection.
- [DBCache](db/DBCache.md): Cache of CollectionCache objects for multiple collections.
- [Collection](db/Collection.md): Declarative definition of a database collection/table.
- [CollectionItemSchema](db/CollectionItemSchema.md): Schema for one complete item (id + data) of a Collection.
- [CollectionItemsSchema](db/CollectionItemsSchema.md): Schema for a list of complete items (id + data) of a Collection.
- [CollectionQueryItemsSchema](db/CollectionQueryItemsSchema.md): Schema for QueryItems of a Collection, i.e. a query and the complete list of items that answer it.
- [CollectionQuerySchema](db/CollectionQuerySchema.md): Schema for a Query on the items of a Collection.
- [IdentifierSchema](db/IdentifierSchema.md): Schema for the identifier of a row in a collection.
- [DBMigrator](db/DBMigrator.md): Base class for database schema migrators that bring a provider's storage into line with a set of collection schemas.
- [PostgresMigrator](db/PostgresMigrator.md): PostgreSQL migrator that inspects the live schema via pg_catalog tables to diff and migrate columns.
- [SQLiteMigrator](db/SQLiteMigrator.md): SQLite (and Cloudflare D1) migrator that uses sqlite_master as the schema source of truth.
- [SQLMigrator](db/SQLMigrator.md): Shared SQL migration logic that diffs collection schemas against live tables to produce migration statements.
- [ConstraintsDBProvider](db/ConstraintsDBProvider.md): Database provider that checks each query against the declared indexes, and checks foreign keys and unique indexes, before it passes the operation to its source.
- [DBProvider](db/DBProvider.md): Provider with a fully asynchronous interface for database access.
- [DebugDBProvider](db/DebugDBProvider.md): Database provider that logs every operation it performs to the console for debugging.
- [MemoryDBProvider](db/MemoryDBProvider.md): Synchronous in-memory database provider, storing each collection in a MemoryTable.
- [MemoryTable](db/MemoryTable.md): In-memory table holding the items of a single collection for a MemoryDBProvider.
- [MockDBProvider](db/MockDBProvider.md): In-memory database provider that records every operation to its calls log, for testing.
- [PostgresProvider](db/PostgresProvider.md): Abstract PostgreSQL provider with JSONB function support for nested keys, array containment, and array mutations.
- [RecordingDBProvider](db/RecordingDBProvider.md): Database provider that records every operation it performs to its operations log.
- [SQLiteProvider](db/SQLiteProvider.md): Abstract SQLite provider with JSON1 function support for nested keys, array containment, and array mutations.
- [SQLFragment](db/SQLFragment.md): SQL fragment made from template strings plus embedded expressions, ready to be composed into a query.
- [SQLProvider](db/SQLProvider.md): Abstract database provider that implements CRUD and query operations by generating and executing SQL.
- [StorageDBProvider](db/StorageDBProvider.md): In-memory database provider that persists every collection to a Storage — localStorage, sessionStorage, or anything else with the same interface.
- [StorageTable](db/StorageTable.md): MemoryTable that persists its items to a Storage instance — self-contained, so it can also be used independently of StorageDBProvider.
- [ThroughDBProvider](db/ThroughDBProvider.md): Database provider that passes every core operation straight through to a wrapped source provider.
- [UndoDBProvider](db/UndoDBProvider.md): Database provider that records every operation and can undo its own writes.
- [ValidationDBProvider](db/ValidationDBProvider.md): Database provider that validates data flowing to and from an asynchronous source provider.
- [ItemStore](db/ItemStore.md): Store that fetches and tracks a single item by ID in a collection from a database provider.
- [QueryStore](db/QueryStore.md): Store that runs a query against a collection from a database provider and tracks its matching items.

## Interfaces

- [CollectionOptions](db/CollectionOptions.md): Allowed options for Collection.
- [DBTable](db/DBTable.md): One collection and every index on its table, as getDBTables() returns it.
- [DBIndex](db/DBIndex.md): Database index on one or more keys of a table.
- [DBQueryIndex](db/DBQueryIndex.md): The index that a query needs: its equality keys, in any order, then its sequence keys, in order.
- [IdentifierSchemaOptions](db/IdentifierSchemaOptions.md): Allowed options for IdentifierSchema.
- [DBForeignKey](db/DBForeignKey.md): Foreign key on a collection's table, as getDBForeignKeys() returns it.
- [DBJoinStep](db/DBJoinStep.md): One step of a join path, as getDBJoins() returns it.
- [DBJoin](db/DBJoin.md): One join of a query, as getDBJoins() returns it.
- [DBJoins](db/DBJoins.md): The joins of a query, and the rest of the query, as getDBJoins() returns them.
- [DBLintRule](db/DBLintRule.md): Lint rule in the shape that bun lint and ESLint plugins use.
- [DBLintPlugin](db/DBLintPlugin.md): Lint plugin in the shape that bun lint and ESLint read from the plugins of eslint.config.js.
- [DBLintOptions](db/DBLintOptions.md): Options for getDBLintPlugin().
- [SQLMigratorOptions](db/SQLMigratorOptions.md): Allowed options for SQLMigrator.

## Types

- [CollectionIndexKeys](db/CollectionIndexKeys.md): Keys of an index on a collection, in order, in the same syntax as $order in a Query.
- [CollectionIndex](db/CollectionIndex.md): Index that a collection declares in CollectionOptions.indexes: a list of keys, or an object with the keys and options.
- [ResolveSelf](db/ResolveSelf.md): Replace the placeholder id type of each SELF prop with the collection's own id type I.
- [CollectionName](db/CollectionName.md): Extract the string name from a Collection instance.
- [CollectionIdentifier](db/CollectionIdentifier.md): Extract the Identifier type from a Collection instance.
- [CollectionData](db/CollectionData.md): Extract the Data type from a Collection instance.
- [CollectionItem](db/CollectionItem.md): Extract the Item type from a Collection instance.
- [OptionalCollectionItem](db/OptionalCollectionItem.md): Extract the optional (possibly undefined) Item type from a Collection instance.
- [CollectionItems](db/CollectionItems.md): Extract the array of Item types from a Collection instance.
- [CollectionQuery](db/CollectionQuery.md): The Query type for the items of a Collection instance.
- [Collections](db/Collections.md): A readonly array of Collection instances, optionally narrowed to a standardised Identifier and Data type.
- [CollectionNames](db/CollectionNames.md): Extract the union of string collection names from a Collections type.
- [CollectionsDatabase](db/CollectionsDatabase.md): Convert a Collections array type to a database-style object mapping in { name: data } format.
- [DBDeclaration](db/DBDeclaration.md): Something that declares database structure: a collection (with its own indexes), or an index outside a collection (see INDEX()).
- [DBIndexKey](db/DBIndexKey.md): One key of a DBIndex, with its mode.
- [Self](db/Self.md): Type of SELF, the constant for "this collection".
- [SelfIdentifier](db/SelfIdentifier.md): Placeholder type for the id of a SELF identifier. COLLECTION() replaces it with the collection's own id type (see ResolveSelf).
- [IdentifierForeign](db/IdentifierForeign.md): What a database does with an identifier that points at another row.
- [JoinProp](db/JoinProp.md): Props of a collection that hold an identifier (ID() or FOREIGN()), or an array of identifiers, so a join can follow them.
- [JoinKey](db/JoinKey.md): Path of a forward join: an identifier prop of a collection, or a dotted path that follows identifiers through more collections, up to 3 steps.
- [ReverseJoin](db/ReverseJoin.md): A reverse join: the items of another collection whose identifier prop points at the base items.
- [Join](db/Join.md): One join of a query: a forward join path (a JoinKey), or a ReverseJoin.
- [Joins](db/Joins.md): The joins of a query, by alias. The alias names the join in filters ("user.status") and in the result ({ items, user }).
- [CheckedJoins](db/CheckedJoins.md): Check the joins of a query: the prop of a reverse join must be an identifier prop of its collection.
- [JoinTarget](db/JoinTarget.md): Target collection of one join on a collection: the collection that its items come from.
- [JoinFilters](db/JoinFilters.md): Filters through the joins of a query: a key is the alias of a join, a dot, and a filter key on the join's target collection.
- [JoinQuery](db/JoinQuery.md): Query for DBProvider.getJoinQuery(): a query on the base collection, with its joins in $join, and filters through those joins.
- [JoinItems](db/JoinItems.md): Result of DBProvider.getJoinQuery(): the matching items in items, and the items of each join by its alias.
- [JoinItem](db/JoinItem.md): Result of DBProvider.getJoinItem(): the item (or undefined) in item, and the items of each join by its alias.
- [SQLTableColumn](db/SQLTableColumn.md): Column definition in a live SQL table, pairing a column name with its raw definition statement.
- [SQLTable](db/SQLTable.md): Existing SQL table schema keyed by column name, as read back from the database.
- [SQLTableIndex](db/SQLTableIndex.md): Index in a live SQL table that a migrator owns, as read back from the database.
- [SQLTableForeignKey](db/SQLTableForeignKey.md): Foreign key in a live SQL table that a migrator owns, as read back from the database.
- [SQLMigration](db/SQLMigration.md): One SQL statement that SQLMigrator.getMigrations() returns.
- [Joined](db/Joined.md): The items of a joined query, and the items of each join by alias.
- [MockDBCall](db/MockDBCall.md): Structured log entry recording one operation performed through a MockDBProvider.
- [DBOperation](db/DBOperation.md): Structured log entry recording a single database operation performed through a RecordingDBProvider.
- [DBOperations](db/DBOperations.md): Readonly array of DBOperation entries, e.g. the log recorded by a RecordingDBProvider.

## Constants

- [STRING_ID](db/STRING_ID.md): Schema for a string id: 1 to 36 characters of a-z, A-Z, 0-9 and -.
- [INTEGER_ID](db/INTEGER_ID.md): Schema for an integer id: a whole number from 1 to 2,147,483,647.
- [SELF](db/SELF.md): Constant for "this collection", for a prop that holds the id of a row in the same collection, e.g. ID(SELF) for a parent.
