# DBMigrator.migrate()

- Kind: method
- Member of: `DBMigrator`

Bring the provider's storage into line with the given collection schemas and their indexes.

## Signatures

```ts
migrate(...collections: ImmutableArray<Collection<string, Identifier, Data>>): Promise<void>
```
