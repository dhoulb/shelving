# SQLiteMigrator

- Kind: class
- Import: `import { SQLiteMigrator } from "shelving/db";`
- Extends: `SQLMigrator<T>`

SQLite (and Cloudflare D1) migrator that uses `sqlite_master` as the schema source of truth.

- Tables use `STRICT` mode. Booleans are `INTEGER`, and JSON props are `TEXT` with a `json_valid()` check.
- Indexes use `CREATE INDEX IF NOT EXISTS`. Vector and array (`key[]`) indexes are not supported.
- It does not make foreign keys for `FOREIGN()` and `CASCADE()` props. SQLite can only add a foreign key when it makes the table again, and it only checks foreign keys on a connection with `PRAGMA foreign_keys = ON`. The props are links only. Use `ConstraintsDBProvider` in tests to check them.

## Signatures

```ts
new SQLiteMigrator<T>()
```

## Returns

| Type | Description |
| --- | --- |
| `SQLiteMigrator<T>` |  |
