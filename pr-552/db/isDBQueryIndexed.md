# isDBQueryIndexed()

- Kind: function
- Import: `import { isDBQueryIndexed } from "shelving/db";`

Does one of a list of indexes serve the index that a query needs?

- An index with exactly the needed keys serves it: the equality keys first, in any order, then the sequence keys, in order, with the same modes.
- A longer index also serves a query with only equality keys, or with only one sequence key, when its first keys are the needed keys. A query on one key can read the index in either direction.
- Both rules work in PostgreSQL and in Firestore. Firestore serves the longer-index cases with its single-field indexes, so the keys must not be in `CollectionOptions.unindexed`: give `exact` to allow only the first rule.

## Signatures

```ts
isDBQueryIndexed(indexes: ImmutableArray<DBIndex>, need: DBQueryIndex, exact = false): boolean
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `indexes` | `ImmutableArray<DBIndex>` | The indexes on the table. |
| `need` | `DBQueryIndex` | The index that the query needs, from `getDBQueryIndex()`. |
| `.equal` | `ImmutableArray<DBIndexKey>` | The keys of the equality filters (`key`, `key[]`, or a list of values). An index can have them in any order. Read only. |
| `.sequence` | `ImmutableArray<DBIndexKey>` | The `$order` keys with their directions, then each range key that is not in `$order` (ascending, by name), or the key of a nearest sort. Read only. |
| `exact` | `unknown` | Whether only an index with exactly the needed keys serves it. Defaults to `false`. |

## Returns

| Type | Description |
| --- | --- |
| `boolean` |  |

## Examples

```ts
isDBQueryIndexed(POSTS.indexes, getDBQueryIndex({ owner: "dave" })) // true with an index on ["owner", "!when"]
```
