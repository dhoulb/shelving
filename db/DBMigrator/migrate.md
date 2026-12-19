# DBMigrator.migrate()

- Kind: method
- Member of: `DBMigrator`

Bring the provider's storage into line with the given collection schemas and indexes.

- Give the indexes declared outside a collection (see `INDEX()`) in the same list. The collection for each one must be in the list too.

## Signatures

```ts
migrate(...declarations: ImmutableArray<DBDeclaration>): Promise<void>
```
