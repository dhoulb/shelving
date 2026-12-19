# CollectionIndexKeys

- Kind: type
- Import: `import { CollectionIndexKeys } from "shelving/db";`

Keys of an index on a collection, in order, in the same syntax as `$order` in a `Query`.

- A key with a `!` prefix is in descending order, e.g. `"!when"`.

## Signatures

```ts
ImmutableArray<`${LeafDataPath<T>}` | `!${LeafDataPath<T>}`>
```

## Types

- [ImmutableArray](../util/array/ImmutableArray.md): Immutable array: an array that cannot be changed.
- [LeafDataPath](../util/data/LeafDataPath.md): Helper type to get the leaf paths for a flattened data object with deep paths flattened into a.c.b format.
