# isJoinFiltered()

- Kind: function
- Import: `import { isJoinFiltered } from "shelving/db";`

Does a query filter through a join?

## Signatures

```ts
isJoinFiltered({ query }: DBJoin): boolean
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `options` | `DBJoin` |  |
| `.alias` | `string` | The alias of the join, e.g. `"badge"`. Read only. |
| `.collection` | `Collection<string, Identifier, Data>` | The collection that the join's items come from. Read only. |
| `.path` | `ImmutableArray<DBJoinStep>` | The steps from the base items. - A forward join reads each step, and its items are the items of the last step. - A reverse join reads each step but the last, and matches the ids in the last step's prop (or the base items' ids, with no steps). Read only. |
| `.reverse` | `{ readonly prop: string; readonly array: boolean } \| undefined` | For a reverse join: the identifier prop of `collection` that points at the values, and if it is an array. Read only. |
| `.query` | `Query` | The filters through this join, with the alias taken off each key. Empty if the query has no filters through it. Read only. |

## Returns

| Type | Description |
| --- | --- |
| `boolean` |  |
