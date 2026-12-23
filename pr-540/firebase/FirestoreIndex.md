# FirestoreIndex

- Kind: interface
- Import: `import { FirestoreIndex } from "shelving/firebase";`

Firestore composite index, as `getFirestoreIndexes()` returns it.

## Signatures

```ts
{
	readonly name: string;
	readonly why?: string | undefined;
	readonly collection: string;
	readonly fields: ImmutableArray<FirestoreIndexField>;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `name` | `string` | The name of the index, the same as `DBIndex.name`. Use it as a stable key, e.g. in Terraform. Read only. |
| `why` | `string \| undefined` | Why the index exists, from `DBIndex.why`. Read only. Optional. |
| `collection` | `string` | The collection that the index is on. Read only. |
| `fields` | `ImmutableArray<FirestoreIndexField>` | The fields of the index, in order. Read only. |
