# CollectionOptions

- Kind: interface
- Import: `import { CollectionOptions } from "shelving/db";`

Allowed options for `Collection`.

## Signatures

```ts
{
	readonly indexes?: ImmutableArray<CollectionIndex<T>> | undefined;
	readonly unindexed?: { readonly [K in LeafDataPath<T>]?: string } | undefined;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `indexes` | `ImmutableArray<CollectionIndex<T>> \| undefined` | Indexes on the collection's table, that a `DBMigrator` makes and keeps. - An index on one `VectorSchema` prop is a vector index. `PostgresMigrator` makes it with HNSW, for nearest queries (`key~`). Read only. Defaults to `[]`. |
| `unindexed` | `{ readonly [K in LeafDataPath<T>]?: string } \| undefined` | Keys that no query reads, so the database does not index them, with why for each, e.g. `{ events: "No query reads it." }`. - `getFirestoreIndexes()` lists them as fields with no single-field indexes, which makes writes cheaper. - `ConstraintsDBProvider` rejects a query that filters or sorts on one of them, unless a declared index covers it. Read only. Defaults to `{}`. |
