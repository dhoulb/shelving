# PostgresMigrator.getAddForeignKeyQuery()

- Kind: method
- Member of: `PostgresMigrator`

Build the statement that adds a foreign key, with `NOT VALID`, so it does not check the rows that are there.

## Signatures

```ts
getAddForeignKeyQuery({ name, table, key, collection, foreign }: DBForeignKey): string
```
