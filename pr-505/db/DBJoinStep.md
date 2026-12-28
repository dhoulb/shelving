# DBJoinStep

- Kind: interface
- Import: `import { DBJoinStep } from "shelving/db";`

One step of a join path, as `getDBJoins()` returns it.

## Signatures

```ts
{
	readonly prop: string;
	readonly collection: Collection<string, Identifier, Data>;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `prop` | `string` | The identifier prop that holds the ids, e.g. `"badge"`. Read only. |
| `collection` | `Collection<string, Identifier, Data>` | The collection that the ids point at. Read only. |
