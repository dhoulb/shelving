# JoinedItems

- Kind: type
- Import: `import { JoinedItems } from "shelving/db";`

Result of `DBProvider.getJoinedQuery()`: the items of the base collection, then the items of each join key's target collection, in the order of the keys.

## Signatures

```ts
readonly [
	CollectionItems<C>,
	...{ -readonly [N in keyof K]: CollectionItems<_Collection<JoinTarget<C, K[N]>>> },
]
```

## Types

- [CollectionItems](CollectionItems.md): Extract the array of Item types from a Collection instance.
- `_Collection`
- [JoinTarget](JoinTarget.md): Target collection of a join key on a collection.
- `N`
