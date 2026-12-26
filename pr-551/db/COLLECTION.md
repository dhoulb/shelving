# COLLECTION()

- Kind: function
- Import: `import { COLLECTION } from "shelving/db";`

Create a `Collection` from a name, a value schema for its ids, and a data schema.

Sugar factory for `Collection`.

## Signatures

```ts
COLLECTION(name: K, id: Schema<I>, data: P, options?: CollectionOptions<NoInfer<ResolveSelf<ValidatorsType<P>, I>>>): Collection<K, I, ResolveSelf<ValidatorsType<P>, I>, P>
COLLECTION(name: K, id: Schema<I>, data: DataSchema<T>, options?: CollectionOptions<NoInfer<T>>): Collection<K, I, T>
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `name` | `K` | Collection name used as the table/collection key. |
| `id` | `Schema<I>` | Value schema for the ids, e.g. `STRING_ID` for string ids or `INTEGER_ID` for number ids. |
| `data` | `P` | Data schema, or the `Schemas` props used to construct one. |
| `options` | `CollectionOptions<NoInfer<ResolveSelf<ValidatorsType<P>, I>>>` | Optional. |
| `.indexes` | `ImmutableArray<CollectionIndex<T>> \| undefined` | Indexes on the collection's table, that a `DBMigrator` makes and keeps. - An index on one `VectorSchema` prop is a vector index. `PostgresMigrator` makes it with HNSW, for nearest queries (`key~`). Read only. Defaults to `[]`. |
| `.unindexed` | `{ readonly [K in LeafDataPath<T>]?: string } \| undefined` | Keys that no query reads, so the database does not index them, with why for each, e.g. `{ events: "No query reads it." }`. - `getFirestoreIndexes()` lists them as fields with no single-field indexes, which makes writes cheaper. - `ConstraintsDBProvider` rejects a query that filters or sorts on one of them, unless a declared index covers it. Read only. Defaults to `{}`. |
| `name` | `K` |  |
| `id` | `Schema<I>` |  |
| `data` | `DataSchema<T>` |  |
| `options` | `CollectionOptions<NoInfer<T>>` | Optional. |
| `.indexes` | `ImmutableArray<CollectionIndex<T>> \| undefined` | Indexes on the collection's table, that a `DBMigrator` makes and keeps. - An index on one `VectorSchema` prop is a vector index. `PostgresMigrator` makes it with HNSW, for nearest queries (`key~`). Read only. Defaults to `[]`. |
| `.unindexed` | `{ readonly [K in LeafDataPath<T>]?: string } \| undefined` | Keys that no query reads, so the database does not index them, with why for each, e.g. `{ events: "No query reads it." }`. - `getFirestoreIndexes()` lists them as fields with no single-field indexes, which makes writes cheaper. - `ConstraintsDBProvider` rejects a query that filters or sorts on one of them, unless a declared index covers it. Read only. Defaults to `{}`. |

## Returns

| Type | Description |
| --- | --- |
| `Collection<K, I, ResolveSelf<ValidatorsType<P>, I>, P>` |  |
| `Collection<K, I, T>` |  |

## Examples

```ts
COLLECTION("users", STRING_ID, { name: STRING, age: NUMBER }) // Collection<"users", string, { name: string; age: number }>
```
```ts
COLLECTION("posts", STRING_ID, { owner: FOREIGN(USERS), when: NUMBER }, { indexes: [["owner", "!when"]] })
```
