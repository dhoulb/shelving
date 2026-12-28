# getDBTables()

- Kind: function
- Import: `import { getDBTables } from "shelving/db";`

Get each collection in a list of collections and indexes, with every index on its table.

- An index declared outside a collection (see `INDEX()`) joins the collection with the same name as its table.
- The first collection with a name wins, and an index with the same name as another index is only listed one time.

## Signatures

```ts
getDBTables(declarations: ImmutableArray<DBDeclaration>, caller: AnyCaller = getDBTables): ImmutableArray<DBTable>
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `declarations` | `ImmutableArray<DBDeclaration>` | The collections and the indexes outside them. |
| `caller` | `AnyCaller` | Defaults to `getDBTables`. |

## Returns

| Type | Description |
| --- | --- |
| `ImmutableArray<DBTable>` | One `DBTable` for each collection, in order. |

## Throws

| Type | Description |
| --- | --- |
| `unknown` | `RequiredError` if an index is on a table that no collection in the list has, because the index needs the collection's schema. |

## Examples

```ts
getDBTables([POSTS, USERS, INDEX("posts", ["owner", "!when"])])
```
