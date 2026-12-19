# CollectionOptions

- Kind: interface
- Import: `import { CollectionOptions } from "shelving/db";`

Allowed options for `Collection`.

## Signatures

```ts
{
	readonly indexes?: ImmutableArray<CollectionIndex<T>> | undefined;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `indexes` | `ImmutableArray<CollectionIndex<T>> \| undefined` | Indexes on the collection's table, that a `DBMigrator` makes and keeps. - An index on one `VectorSchema` prop is a vector index. `PostgresMigrator` makes it with HNSW, for nearest queries (`key~`). Read only. Defaults to `[]`. |
