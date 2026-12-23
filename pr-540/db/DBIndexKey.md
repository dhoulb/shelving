# DBIndexKey

- Kind: type
- Import: `import { DBIndexKey } from "shelving/db";`

One key of a `DBIndex`, with its mode.

- `asc` and `desc` are the sort direction of the key.
- `contains` indexes each item of an array, for `key[]` filters in a query (Firestore calls this `array-contains`).

## Signatures

```ts
{
	readonly key: Segments;
	readonly mode: "asc" | "desc" | "contains";
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `key` | `Segments` | Read only. |
| `mode` | `"asc" \| "desc" \| "contains"` | Read only. |

## Types

- [Segments](../util/string/Segments.md): Series of string segments with at least one segment (this is what you actually get back when you split a string).
