# SQLMigratorOptions

- Kind: interface
- Import: `import { SQLMigratorOptions } from "shelving/db";`

Allowed options for `SQLMigrator`.

## Signatures

```ts
{
	readonly drop?: boolean | undefined;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `drop` | `boolean \| undefined` | Run statements that drop a column, an index or a foreign key. - When this is off, `migrate()` holds back each `DROP COLUMN`, `DROP INDEX` and `DROP CONSTRAINT`, and `getMigrations()` marks them as `held`. - A column that changes to a type the database can not convert is dropped and added again. When this is off, both statements are held back, so the column keeps its old type and its data. Read only. Defaults to `false`. |
