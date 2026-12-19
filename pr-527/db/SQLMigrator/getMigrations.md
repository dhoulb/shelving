# SQLMigrator.getMigrations()

- Kind: method
- Member of: `SQLMigrator`

Compute the SQL statements needed to bring the tables into line with the given collection schemas and their indexes, without executing them.

- Lists every statement, also the statements that `migrate()` holds back (their `held` is `true`).

## Signatures

```ts
getMigrations(...collections: ImmutableArray<Collection<string, Identifier, Data>>): Promise<ImmutableArray<SQLMigration>>
```
