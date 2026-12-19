# DBTable

- Kind: interface
- Import: `import { DBTable } from "shelving/db";`

One collection and every index on its table, as `getDBTables()` returns it.

## Signatures

```ts
{
	readonly collection: Collection<string, Identifier, Data>;
	readonly indexes: ImmutableArray<DBIndex>;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `collection` | `Collection<string, Identifier, Data>` | The collection whose table it is. Read only. |
| `indexes` | `ImmutableArray<DBIndex>` | The indexes on the table: the collection's own indexes, then the indexes declared outside it, with no two of the same name. Read only. |
