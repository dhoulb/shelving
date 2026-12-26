# DBQueryIndex

- Kind: interface
- Import: `import { DBQueryIndex } from "shelving/db";`

The index that a query needs: its equality keys, in any order, then its sequence keys, in order.

## Signatures

```ts
{
	readonly equal: ImmutableArray<DBIndexKey>;
	readonly sequence: ImmutableArray<DBIndexKey>;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `equal` | `ImmutableArray<DBIndexKey>` | The keys of the equality filters (`key`, `key[]`, or a list of values). An index can have them in any order. Read only. |
| `sequence` | `ImmutableArray<DBIndexKey>` | The `$order` keys with their directions, then each range key that is not in `$order` (ascending, by name), or the key of a nearest sort. Read only. |
