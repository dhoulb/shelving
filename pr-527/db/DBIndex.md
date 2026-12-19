# DBIndex

- Kind: interface
- Import: `import { DBIndex } from "shelving/db";`

Database index on one or more keys of a table.

- Declare an index on a collection with `CollectionOptions.indexes`, or outside a collection with `INDEX()` or `UNIQUE_INDEX()`.
- The name starts with `shelving_`. A migrator only drops an index with this prefix, so it never drops an index that you made yourself.
- An index has the same name when you declare it on a collection or outside it.

## Signatures

```ts
{
	readonly name: string;
	readonly table: string;
	readonly keys: ImmutableArray<DBIndexKey>;
	readonly unique: boolean;
	readonly why?: string | undefined;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `name` | `string` | Index name, made from the table, the keys, their modes and `unique`, e.g. `shelving_posts_owner_when_desc`. Read only. |
| `table` | `string` | Name of the table (the collection name) that the index is on. Read only. |
| `keys` | `ImmutableArray<DBIndexKey>` | The keys of the index, in order, with their modes. Read only. |
| `unique` | `boolean` | Whether the index rejects two rows with the same values. Read only. |
| `why` | `string \| undefined` | Why the index exists, e.g. the query that needs it. Read only. Optional. |
