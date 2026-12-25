# DBProvider.getJoinItem()

- Kind: method
- Member of: `DBProvider`

Get an item by its id, and the items of its joins, in one call.

- Works like `getJoinQuery()`, with no filters, and the item (or `undefined` if it does not exist) in `item`.

## Signatures

```ts
getJoinItem(collection: C, id: CollectionIdentifier<C>, joins: J & NoInfer<CheckedJoins<J>>): Promise<JoinItem<C, J>>
```
