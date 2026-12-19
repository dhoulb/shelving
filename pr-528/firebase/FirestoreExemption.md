# FirestoreExemption

- Kind: interface
- Import: `import { FirestoreExemption } from "shelving/firebase";`

Firestore field with its single-field indexes turned off, as `getFirestoreIndexes()` returns it.

## Signatures

```ts
{
	readonly collection: string;
	readonly field: string;
	readonly why: string;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `collection` | `string` | The collection that the field is in. Read only. |
| `field` | `string` | The path of the field, with dots for a nested field. Read only. |
| `why` | `string` | Why no query reads the field, from `CollectionOptions.unindexed` or the rule that exempts it. Read only. |
