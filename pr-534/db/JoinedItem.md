# JoinedItem

- Kind: type
- Import: `import { JoinedItem } from "shelving/db";`

Result of `DBProvider.getJoinedItem()`: the item (or `undefined`), then the items of each join key's target collection, in the order of the keys.

## Signatures

```ts
readonly [
	OptionalCollectionItem<C>,
	...{ -readonly [N in keyof K]: CollectionItems<_Collection<JoinTarget<C, K[N]>>> },
]
```

## Types

- [OptionalCollectionItem](OptionalCollectionItem.md): Extract the optional (possibly undefined) Item type from a Collection instance.
- [CollectionItems](CollectionItems.md): Extract the array of Item types from a Collection instance.
- `_Collection`
- [JoinTarget](JoinTarget.md): Target collection of a join key on a collection.
- `N`
