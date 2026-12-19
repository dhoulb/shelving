# DBJoin

- Kind: interface
- Import: `import { DBJoin } from "shelving/db";`

One step of a join, as `getDBJoins()` returns it.

## Signatures

```ts
{
	readonly key: string;
	readonly parent: number;
	readonly prop: string;
	readonly collection: Collection<string, Identifier, Data>;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `key` | `string` | The join key, e.g. `"challenge.badge"`. Read only. |
| `parent` | `number` | Where the rows that hold the ids are: `0` for the base items, or `n` for the items of the `n`th join. Read only. |
| `prop` | `string` | The prop of those rows that holds the ids, e.g. `"badge"`. Read only. |
| `collection` | `Collection<string, Identifier, Data>` | The collection that the ids point at. Read only. |
