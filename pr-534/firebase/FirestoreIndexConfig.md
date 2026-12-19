# FirestoreIndexConfig

- Kind: interface
- Import: `import { FirestoreIndexConfig } from "shelving/firebase";`

Firestore index config, as `getFirestoreIndexes()` returns it.

## Signatures

```ts
{
	readonly indexes: ImmutableArray<FirestoreIndex>;
	readonly fields: ImmutableArray<FirestoreExemption>;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `indexes` | `ImmutableArray<FirestoreIndex>` | The composite indexes to make. Read only. |
| `fields` | `ImmutableArray<FirestoreExemption>` | The fields to make with no single-field indexes. Read only. |
