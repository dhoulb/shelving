# isDBIndexName()

- Kind: function
- Import: `import { isDBIndexName } from "shelving/db";`

Is an index or constraint name one that shelving makes, so a migrator owns it?

- A custom `SQLMigrator` uses it in `getIndexes()`, to find the indexes it can drop.

## Signatures

```ts
isDBIndexName(name: string): boolean
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `name` | `string` | The index or constraint name to check. |

## Returns

| Type | Description |
| --- | --- |
| `boolean` |  |
