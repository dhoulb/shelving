# Collection

- Kind: class
- Import: `import { Collection } from "shelving/db";`
- Extends: `DataSchema<T>`

Declarative definition of a database collection/table.

- Pairs a collection name with a value schema for its ids and a data schema, so providers can validate and address items.
- `.id` is an `IdentifierSchema` that wraps the value schema and points at the collection. Use `ID()` or `FOREIGN()` for a prop that holds the id of a row in a collection.
- The type parameter `P` keeps the props schemas that `COLLECTION()` was given, so types can follow an id prop to its target (see `getJoinedQuery()`).
- Extends `DataSchema<T>`, so the collection itself validates an item's data, while `.item` validates the complete `id + data` item.
- `.updates` validates an `Updates` object for the item data, and `.query` validates a `Query` on the items.
- `.indexes` lists the indexes that a `DBMigrator` makes on the collection's table, and `.unindexed` the keys that no query reads (see `CollectionOptions`).
- `.item`, `.items`, `.query` and `.queryItems` point back at the collection with `source`, so an endpoint result that uses them can hydrate a database (see `HydratingAPIProvider`).

## Signatures

```ts
new Collection<N, I, T, P>(name: N, id: Schema<I>, data: Schemas<T> | DataSchema<T>, { indexes = [], unindexed = {} }: CollectionOptions<T> = {})
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `name` | `N` |  |
| `id` | `Schema<I>` |  |
| `data` | `Schemas<T> \| DataSchema<T>` |  |
| `options` | `CollectionOptions<T>` | Defaults to `{}`. |
| `.indexes` | `ImmutableArray<CollectionIndex<T>> \| undefined` | Indexes on the collection's table, that a `DBMigrator` makes and keeps. - An index on one `VectorSchema` prop is a vector index. `PostgresMigrator` makes it with HNSW, for nearest queries (`key~`). Read only. Defaults to `[]`. |
| `.unindexed` | `{ readonly [K in LeafDataPath<T>]?: string } \| undefined` | Keys that no query reads, so the database does not index them, with why for each, e.g. `{ events: "No query reads it." }`. - `getFirestoreIndexes()` lists them as fields with no single-field indexes, which makes writes cheaper. - `ConstraintsDBProvider` rejects a query that filters or sorts on one of them, unless a declared index covers it. Read only. Defaults to `{}`. |

## Returns

| Type | Description |
| --- | --- |
| `Collection<N, I, T, P>` |  |

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `name` | `N` | Collection name (used as the table/collection key). Read only. |
| `id` | `IdentifierSchema<I>` | Schema for the ids of the collection's items: an `IdentifierSchema` with the value schema as its source, and this collection as its `collection`. Read only. |
| `item` | `CollectionItemSchema<I, T>` | Schema for a complete item (id + data). Read only. |
| `items` | `CollectionItemsSchema<I, T>` | Schema for a list of complete items (id + data). Read only. |
| `updates` | `UpdatesSchema<T>` | Schema for a set of updates to the data of an item. Read only. |
| `query` | `CollectionQuerySchema<I, T>` | Schema for a query on the items. Read only. |
| `queryItems` | `CollectionQueryItemsSchema<I, T>` | Schema for a query and the complete list of items that answer it. Read only. |
| `indexes` | `ImmutableArray<DBIndex>` | Indexes on the collection's table, with their names. Read only. |
| `unindexed` | `ImmutableDictionary<string>` | Keys that no query reads, so the database does not index them, with why for each. Read only. |

## Examples

```ts
const users = new Collection("users", STRING_ID, { name: STRING, age: NUMBER });
 users.validate({ name: "Dave", age: 40 }); // Validates item data.
```
