# JoinedItems

- Kind: type
- Import: `import { JoinedItems } from "shelving/db";`

Result of `DBProvider.getJoinedQuery()`: the matching items in `items`, and the items of each join by its alias.

## Signatures

```ts
{ readonly items: CollectionItems<C> } & _JoinedLists<C, J>
```

## Types

- [CollectionItems](CollectionItems.md): Extract the array of Item types from a Collection instance.
- `_JoinedLists`
