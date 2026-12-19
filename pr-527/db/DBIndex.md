# DBIndex

- Kind: interface
- Import: `import { DBIndex } from "shelving/db";`

Database index on one or more keys of a collection, as `Collection.indexes` holds it.

- Declare indexes with `CollectionOptions.indexes`.
- The name starts with `shelving_`. A migrator only drops an index with this prefix, so it never drops an index that you made yourself.

## Signatures

```ts
{
	readonly name: string;
	readonly orders: ImmutableArray<QueryOrder>;
	readonly unique: boolean;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `name` | `string` | Index name, made from the table, the keys, the directions and `unique`, e.g. `shelving_posts_owner_when_desc`. Read only. |
| `orders` | `ImmutableArray<QueryOrder>` | The keys of the index, in order, with their directions. Read only. |
| `unique` | `boolean` | Whether the index rejects two rows with the same values. Read only. |
