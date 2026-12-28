# SQLTableIndex

- Kind: type
- Import: `import { SQLTableIndex } from "shelving/db";`

Index in a live SQL table that a migrator owns, as read back from the database.

## Signatures

```ts
{
	readonly name: string;
	readonly table: string;
	readonly valid?: boolean | undefined;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `name` | `string` | Read only. |
| `table` | `string` | Read only. |
| `valid` | `boolean \| undefined` | `false` when the database could not finish the index, e.g. after a failed `CREATE INDEX CONCURRENTLY`. The migrator drops it and makes it again. Read only. Optional. |
