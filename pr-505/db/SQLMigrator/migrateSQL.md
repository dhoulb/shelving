# SQLMigrator.migrateSQL()

- Kind: method
- Member of: `SQLMigrator`

Run a named SQL step one time, for a change that `migrate()` can not make, e.g. to copy data into a new column.

- Records the name in a `migration` table (made when it is missing). A step with a name that is in the table does not run again.
- Records the name after the statements run. If a statement fails, the name is not recorded, so the step runs again next time.
- The statements do not run in a transaction. Write each statement so it is safe to run again.

## Signatures

```ts
migrateSQL(name: string, sql: string | ImmutableArray<string>): Promise<boolean>
```
