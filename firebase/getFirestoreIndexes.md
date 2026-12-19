# getFirestoreIndexes()

- Kind: function
- Import: `import { getFirestoreIndexes } from "shelving/firebase";`

Get the Firestore index config for a set of collections and indexes, as plain data you can save as JSON (e.g. for Terraform).

- `"key"` is an `ASCENDING` field, `"!key"` is `DESCENDING`, `"key[]"` is an `array-contains` field, and a `VectorSchema` prop is a vector field. The `id` key is `__name__`.
- Firestore makes a single-field index for each field on its own, so an index with one key is left out. An index on one vector is kept, because Firestore never makes a vector index on its own.
- Firestore adds `__name__` before a vector field, so the config lists it too, and a plan does not want to replace the index.
- The keys in `CollectionOptions.unindexed` become the `fields` list: fields with no single-field indexes.
- Firestore has no foreign keys, so `FOREIGN()` and `CASCADE()` props are links only here. The config only lists indexes, so a schema made for PostgreSQL still makes a Firestore config.

## Signatures

```ts
getFirestoreIndexes(...declarations: ImmutableArray<DBDeclaration>): FirestoreIndexConfig
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `declarations` | `ImmutableArray<DBDeclaration>` | The collections, and indexes from `INDEX()`. |

## Returns

| Type | Description |
| --- | --- |
| `FirestoreIndexConfig` | The composite indexes and the field exemptions. |

## Throws

| Type | Description |
| --- | --- |
| `unknown` | `RequiredError` if an index is on a table that no collection in the list has, or a key is not a prop of the collection. |
| `unknown` | `UnsupportedError` if Firestore can not make an index: a unique index, more than one `key[]` key, more than one vector, a vector that is not the last key, a vector with a direction, or a vector bigger than 2048. |

## Examples

```ts
await Bun.write("firestore-indexes.json", JSON.stringify(getFirestoreIndexes(USERS, POSTS).indexes, null, "\t"));
```
