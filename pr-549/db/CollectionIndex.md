# CollectionIndex

- Kind: type
- Import: `import { CollectionIndex } from "shelving/db";`

Index that a collection declares in `CollectionOptions.indexes`: a list of keys, or an object with the keys and options.

## Signatures

```ts
| CollectionIndexKeys<T>
	| {
			/** The keys of the index, in order. */
			readonly keys: CollectionIndexKeys<T>;
			/**
			 * Reject two rows with the same values in the index keys.
			 * @default false
			 */
			readonly unique?: boolean | undefined;
			/** Why the index exists, e.g. the query that needs it. */
			readonly why?: string | undefined;
	  }
```

## Types

- [CollectionIndexKeys](CollectionIndexKeys.md): Keys of an index on a collection, in order, in the same syntax as $order in a Query.

## Examples

```ts
["owner", "!when"]
```
```ts
{ keys: ["username"], unique: true, why: "Find a user by username." }
```
