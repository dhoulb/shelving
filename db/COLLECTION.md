# COLLECTION()

- Kind: function
- Import: `import { COLLECTION } from "shelving/db";`

Create a `Collection` from a name, an identifier schema, and a data schema.

*Factory for `Collection`.*

## Signatures

```ts
COLLECTION(name: K, id: Schema<I>, data: Schemas<T> | DataSchema<T>, options?: CollectionOptions<NoInfer<T>>): Collection<K, I, T>
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `name` | `K` | Collection name used as the table/collection key. |
| `id` | `Schema<I>` | Schema for the identifier type. |
| `data` | `Schemas<T> \| DataSchema<T>` | Data schema, or the `Schemas` props used to construct one. |
| `options` | `CollectionOptions<NoInfer<T>>` | Optional. |
| `.indexes` | `ImmutableArray<CollectionIndex<T>> \| undefined` | Indexes on the collection's table, that a `DBMigrator` makes and keeps. - An index on one `VectorSchema` prop is a vector index. `PostgresMigrator` makes it with HNSW, for nearest queries (`key~`). Read only. Defaults to `[]`. |
| `.unindexed` | `{ readonly [K in LeafDataPath<T>]?: string } \| undefined` | Keys that no query reads, so the database does not index them, with why for each, e.g. `{ events: "No query reads it." }`. - `getFirestoreIndexes()` lists them as fields with no single-field indexes, which makes writes cheaper. - `ConstraintsDBProvider` rejects a query that filters or sorts on one of them. Read only. Defaults to `{}`. |

## Returns

| Type | Description |
| --- | --- |
| `Collection<K, I, T>` |  |

## Examples

```ts
COLLECTION("users", ID, { name: STRING, age: NUMBER }) // Collection<"users", number, { name: string; age: number }>
```
```ts
COLLECTION("posts", ID, { owner: STRING, when: NUMBER }, { indexes: [["owner", "!when"]] })
```
