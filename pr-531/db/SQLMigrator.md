# SQLMigrator

- Kind: class
- Import: `import { SQLMigrator } from "shelving/db";`
- Extends: `DBMigrator<T>`

Shared SQL migration logic that diffs collection schemas against live tables to produce migration statements.

- A table has an `id` column, then one column for each top-level prop, the same layout that `SQLProvider` reads and writes.
- Scalar props get a typed column. Arrays, dictionaries and nested data get a JSON column.
- Prop columns allow `NULL`, so a column added to an existing table needs no default.
- Indexes in `Collection.indexes`, and indexes from `INDEX()` in the list, are made when they are missing. An index that the migrator made, on a table it migrates, is dropped when no collection or `INDEX()` in the list declares it.
- A `FOREIGN()` or `CASCADE()` prop needs a declared index that starts with the prop, so a delete of a target can find the rows that point at it. A backend that has foreign keys makes them (see `PostgresMigrator`).
- Statements that drop a column, an index or a foreign key only run with the `drop` option (see `SQLMigratorOptions`).
- Subclasses implement backend-specific schema inspection and column definitions (e.g. SQLite, PostgreSQL).

## Signatures

```ts
new SQLMigrator<T>(provider: T, { drop = false }: SQLMigratorOptions = {})
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `provider` | `T` |  |
| `options` | `SQLMigratorOptions` | Defaults to `{}`. |
| `.drop` | `boolean \| undefined` | Run statements that drop a column, an index or a foreign key. - When this is off, `migrate()` holds back each `DROP COLUMN`, `DROP INDEX` and `DROP CONSTRAINT`, and `getMigrations()` marks them as `held`. - A column that changes to a type the database can not convert is dropped and added again. When this is off, both statements are held back, so the column keeps its old type and its data. Read only. Defaults to `false`. |

## Returns

| Type | Description |
| --- | --- |
| `SQLMigrator<T>` |  |

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `drop` | `boolean` | Whether `migrate()` runs statements that drop a column, an index or a foreign key. Read only. |

## Methods

- [SQLMigrator.migrate()](SQLMigrator/migrate.md): Run each statement from getMigrations() against the provider in order, except the statements that are held.
- [SQLMigrator.migrateSQL()](SQLMigrator/migrateSQL.md): Run a named SQL step one time, for a change that migrate() can not make, e.g. to copy data into a new column.
- [SQLMigrator.getMigrations()](SQLMigrator/getMigrations.md): Compute the SQL statements needed to bring the tables into line with the given collection schemas and indexes, without executing them.
- [SQLMigrator.getCreateIndexQuery()](SQLMigrator/getCreateIndexQuery.md): Build the CREATE INDEX statement for an index on a collection.
- [SQLMigrator.getCreateTableQuery()](SQLMigrator/getCreateTableQuery.md): Build the CREATE TABLE statement for a collection, with its id column and one column for each top-level prop.
- [SQLMigrator.getCreateTableColumns()](SQLMigrator/getCreateTableColumns.md): Get the full set of columns for a collection's table: the id column, then one column for each top-level prop.
