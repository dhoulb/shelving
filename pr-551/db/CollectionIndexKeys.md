# CollectionIndexKeys

- Kind: type
- Import: `import { CollectionIndexKeys } from "shelving/db";`

Keys of an index on a collection, in order, in the same syntax as `$order` in a `Query`.

- A key with a `!` prefix is in descending order, e.g. `"!when"`.
- A key with a `[]` suffix indexes each item of an array prop, for `key[]` filters, e.g. `"tags[]"`.

## Signatures

```ts
ImmutableArray<
	| `${LeafDataPath<T>}`
	| `!${LeafDataPath<T>}`
	| { [K in LeafDataPath<T>]: LeafData<T>[K] extends ImmutableArray ? `${K}[]` : never }[LeafDataPath<T>]
>
```

## Types

- [ImmutableArray](../util/array/ImmutableArray.md): Immutable array: an array that cannot be changed.
- [LeafDataPath](../util/data/LeafDataPath.md): Helper type to get the leaf paths for a flattened data object with deep paths flattened into a.c.b format.
- [LeafData](../util/data/LeafData.md): Helper type to get a flattened data object with only leaf nodes of the data, flattened into a.c.b format. i.e. LeafData<{ a: { a2: number } }> produces { "a.a2": number }
- `K`
