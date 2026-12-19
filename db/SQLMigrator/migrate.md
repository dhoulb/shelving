# SQLMigrator.migrate()

- Kind: method
- Member of: `SQLMigrator`

Run each statement from `getMigrations()` against the provider in order, except the statements that are `held`.

## Signatures

```ts
migrate(...declarations: ImmutableArray<DBDeclaration>): Promise<void>
```
