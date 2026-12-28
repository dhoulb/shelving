# SQLTableForeignKey

- Kind: type
- Import: `import { SQLTableForeignKey } from "shelving/db";`

Foreign key in a live SQL table that a migrator owns, as read back from the database.

## Signatures

```ts
{
	readonly name: string;
	readonly table: string;
	readonly key: string;
	readonly target: string;
	readonly foreign: IdentifierForeign;
	readonly valid: boolean;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `name` | `string` | Read only. |
| `table` | `string` | Read only. |
| `key` | `string` | The column that holds the id. Read only. |
| `target` | `string` | The table that the id points at. Read only. |
| `foreign` | `IdentifierForeign` | What a delete of the target does. Read only. |
| `valid` | `boolean` | `false` when the database has not checked the rows that were there before the foreign key, e.g. after a failed `VALIDATE CONSTRAINT`. The migrator checks them again. Read only. |

## Types

- [IdentifierForeign](IdentifierForeign.md): What a database does with an identifier that points at another row.
