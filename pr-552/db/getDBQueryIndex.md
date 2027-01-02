# getDBQueryIndex()

- Kind: function
- Import: `import { getDBQueryIndex } from "shelving/db";`

Get the index that a query needs, or `undefined` if it needs none.

- A query needs no index when it reads the whole table (no filters and no `$order`), or the table by `id`: an `id` equality filter, or only `$order: "id"`.
- A sort by `id` (ascending) after the other keys adds no key, e.g. `{ owner, "id>": after, $order: "id" }` needs `["owner"]`. Firestore ends every index with the id.
- Any other query needs an index, also a query on one key. PostgreSQL makes no index for a key on its own, so every index is declared.
- With a nearest sort (`key~`), every filter key is an equality key, and the sequence is the vector key.
- `$limit` does not change the index.

## Signatures

```ts
getDBQueryIndex(query: Query, caller: AnyCaller = getDBQueryIndex): DBQueryIndex | undefined
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `query` | `Query` | The query to read. |
| `caller` | `AnyCaller` | The function to name in an error. Defaults to `getDBQueryIndex`. |

## Returns

| Type | Description |
| --- | --- |
| `DBQueryIndex \| undefined` |  |

## Throws

| Type | Description |
| --- | --- |
| `unknown` | `RequiredError` if the query is not valid, e.g. a filter is `undefined`. |

## Examples

```ts
getDBQueryIndex({ owner: "dave", $order: "!when" }) // { equal: [owner], sequence: [!when] }
```
