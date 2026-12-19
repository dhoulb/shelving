# PostgresMigrator

- Kind: class
- Import: `import { PostgresMigrator } from "shelving/db";`
- Extends: `SQLMigrator<T>`

PostgreSQL migrator that inspects the live schema via `pg_catalog` tables to diff and migrate columns.

- Types match what Bun's PostgreSQL client reads back: `text`, `integer`, `double precision`, `boolean`, and `jsonb` for JSON props.
- Dates are `text`, because the client reads a `date` column as a `Date` object, not the string that `DateSchema` makes.
- Vectors are pgvector `vector(size)` columns. The migrator runs `CREATE EXTENSION IF NOT EXISTS vector` before it makes one.
- Indexes use `CREATE INDEX CONCURRENTLY`, so writes to the table do not stop while the index builds. An index on a vector is an HNSW index with `vector_ip_ops`, which nearest queries (`key~`) use. An index on one array key (`key[]`) is a GIN index, which `key[]` filters use.
- Integer ids (a `NumberSchema` source with `step: 1`) are identity columns. Other ids are `text`, and `SQLProvider.addItem()` makes them. An `IdentifierSchema` prop has the same type as the id column it points at.
- A `FOREIGN()` or `CASCADE()` prop gets a foreign key, `ON DELETE NO ACTION` or `ON DELETE CASCADE`. The migrator adds it `NOT VALID`, then checks the rows with `VALIDATE CONSTRAINT`, so writes to the table do not stop while it checks.
- `migrate()` and `migrateSQL()` hold a PostgreSQL advisory lock on one connection, so only one migrator changes the database at a time. Another migrator waits for the lock.

## Signatures

```ts
new PostgresMigrator<T>()
```

## Returns

| Type | Description |
| --- | --- |
| `PostgresMigrator<T>` |  |

## Methods

- [PostgresMigrator.getAddForeignKeyQuery()](PostgresMigrator/getAddForeignKeyQuery.md): Build the statement that adds a foreign key, with NOT VALID, so it does not check the rows that are there.
