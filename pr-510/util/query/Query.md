# Query

- Kind: type
- Import: `import { Query } from "shelving/util/query";`

Query that can be applied to a list of data objects.

- Keys encode filters: `key` (is), `!key` (not), arrays for in/out, `key<`/`key<=`/`key>`/`key>=` for ranges, and `key[]` for array contains (an array value matches an array that contains any of its items).
- `key~` with a `VectorArray` sorts by nearest: the items whose vector at `key` has the highest dot product with it come first (see `getQueryNearest()`). It replaces `$order`.
- `$order` sets the sort order (prefix `!` for descending) and `$limit` caps the number of results.

## Signatures

```ts
{
	readonly [K in LeafDataPath<T> as `${K}` | `!${K}`]?:
		_Defined<LeafData<T>[K]> | ImmutableArray<_Defined<LeafData<T>[K]>>; // is/not/in/out
} & {
	readonly [K in LeafDataPath<T> as `${K}<` | `${K}<=` | `${K}>` | `${K}>=`]?: _Defined<LeafData<T>[K]>; // gt/gte/lt/lte
} & {
	readonly [K in LeafDataPath<T> as `${K}[]`]?: _Defined<LeafData<T>[K]> extends ImmutableArray<infer X>
		? _Defined<X> | ImmutableArray<_Defined<X>>
		: never; // contains/any
} & {
	readonly [K in LeafDataPath<T> as _Defined<LeafData<T>[K]> extends VectorArray ? `${K}~` : never]?: VectorArray; // nearest
} & {
	readonly $order?: `${LeafDataPath<T>}` | `!${LeafDataPath<T>}` | ImmutableArray<`${LeafDataPath<T>}` | `!${LeafDataPath<T>}`>;
	readonly $limit?: number | undefined;
}
```

## Types

- [LeafDataPath](../data/LeafDataPath.md): Helper type to get the leaf paths for a flattened data object with deep paths flattened into a.c.b format.
- `K`
- `_Defined`
- [LeafData](../data/LeafData.md): Helper type to get a flattened data object with only leaf nodes of the data, flattened into a.c.b format. i.e. LeafData<{ a: { a2: number } }> produces { "a.a2": number }
- [ImmutableArray](../array/ImmutableArray.md): Immutable array: an array that cannot be changed.
- `X`
- [VectorArray](../vector/VectorArray.md): A vector of numbers, for example a text embedding, stored as a Float32Array.
