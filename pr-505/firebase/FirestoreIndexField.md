# FirestoreIndexField

- Kind: type
- Import: `import { FirestoreIndexField } from "shelving/firebase";`

One field of a Firestore composite index, as `getFirestoreIndexes()` returns it.

- `order` is a sorted field, `array` is an `array-contains` field, and `vector` is a vector field with its number of dimensions.

## Signatures

```ts
| { readonly field: string; readonly order: "ASCENDING" | "DESCENDING" }
	| { readonly field: string; readonly array: "CONTAINS" }
	| { readonly field: string; readonly vector: number }
```
