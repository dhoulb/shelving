# DBProvider.getJoinedQuery()

- Kind: method
- Member of: `DBProvider`

Get the items that match a query, and the items that their identifiers point at, in one call.

- Each join key is an identifier prop (`ID()` or `FOREIGN()`, or an `ARRAY()` of one), or a dotted path that follows one from an earlier key, e.g. `"challenge.badge"`.
- The result is flat: the matching items, then one list of items for each key, in the order of the keys. Each list has no repeats.
- A target that does not exist is left out of its list.
- The base version runs `getQuery()`, then reads the targets of each key by id, 30 ids at a time. A provider can override it with a faster way, e.g. a SQL join.

## Signatures

```ts
getJoinedQuery(collection: C, query: Query<CollectionItem<C>> | undefined, keys: K): Promise<JoinedItems<C, K>>
```
