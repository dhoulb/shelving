# getDBForeignKeys()

- Kind: function
- Import: `import { getDBForeignKeys } from "shelving/db";`

Get the foreign keys of a collection: each top-level prop that is a `FOREIGN()` or `CASCADE()` identifier.

- A prop can be `NULLABLE()` or `OPTIONAL()`. A `null` value points at nothing.
- An id in an array or in nested data is not a foreign key. It is a link only.

## Signatures

```ts
getDBForeignKeys(collection: Collection<string, Identifier, Data>): ImmutableArray<DBForeignKey>
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `collection` | `Collection<string, Identifier, Data>` | The collection to read the props of. |

## Returns

| Type | Description |
| --- | --- |
| `ImmutableArray<DBForeignKey>` | One `DBForeignKey` for each foreign key prop, in prop order. |

## Examples

```ts
getDBForeignKeys(POSTS) // [{ name: "shelving_posts_owner_fkey", table: "posts", key: "owner", collection: USERS, foreign: true }]
```
