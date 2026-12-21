# SQLMigration

- Kind: type
- Import: `import { SQLMigration } from "shelving/db";`

One SQL statement that `SQLMigrator.getMigrations()` returns.

## Signatures

```ts
{
	readonly sql: string;
	readonly held: boolean;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `sql` | `string` | The SQL statement. Read only. |
| `held` | `boolean` | `true` when `SQLMigrator.migrate()` holds the statement back: it drops a column, an index or a foreign key, and the `drop` option is off. Read only. |
