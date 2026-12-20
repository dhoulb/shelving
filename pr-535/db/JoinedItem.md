# JoinedItem

- Kind: type
- Import: `import { JoinedItem } from "shelving/db";`

Result of `DBProvider.getJoinedItem()`: the item (or `undefined`) in `item`, and the items of each join by its alias.

## Signatures

```ts
{ readonly item: OptionalCollectionItem<C> } & _JoinedLists<C, J>
```

## Types

- [OptionalCollectionItem](OptionalCollectionItem.md): Extract the optional (possibly undefined) Item type from a Collection instance.
- `_JoinedLists`
