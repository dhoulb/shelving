# DBProvider.getJoinedItem()

- Kind: method
- Member of: `DBProvider`

Get an item by its id, and the items that its identifiers point at, in one call.

- Works like `getJoinedQuery()`, with the item (or `undefined` if it does not exist) first.

## Signatures

```ts
getJoinedItem(collection: C, id: CollectionIdentifier<C>, keys: K): Promise<JoinedItem<C, K>>
```
