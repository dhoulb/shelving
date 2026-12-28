# SQLMigrator.getMigrations()

- Kind: method
- Member of: `SQLMigrator`

Compute the SQL statements needed to bring the tables into line with the given collection schemas and indexes, without executing them.

- Lists every statement, also the statements that `migrate()` holds back (their `held` is `true`).

## Signatures

```ts
getMigrations(...declarations: ImmutableArray<DBDeclaration>): Promise<ImmutableArray<SQLMigration>>
```
