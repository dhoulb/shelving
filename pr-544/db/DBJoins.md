# DBJoins

- Kind: interface
- Import: `import { DBJoins } from "shelving/db";`

The joins of a query, and the rest of the query, as `getDBJoins()` returns them.

## Signatures

```ts
{
	readonly query: Query;
	readonly joins: ImmutableArray<DBJoin>;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `query` | `Query` | The query on the base collection, with `$join` and the filters through joins taken out. Read only. |
| `joins` | `ImmutableArray<DBJoin>` | One `DBJoin` for each alias, in order. Read only. |
