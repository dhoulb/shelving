# INDEX()

- Kind: function
- Import: `import { INDEX } from "shelving/db";`

Declare an index outside a collection, on the table of a collection with this name.

- Write the keys in the same syntax as `$order` in a `Query`: a `!` prefix makes a key descending, e.g. `"!when"`.
- A `[]` suffix indexes each item of an array prop, for `key[]` filters, e.g. `"tags[]"`.
- Give the index to `DBMigrator.migrate()`, `getFirestoreIndexes()` or `ConstraintsDBProvider` with the collections. The collection for the table must be in the same list.
- To declare an index on the collection itself, use `CollectionOptions.indexes`. The name is the same.

## Signatures

```ts
INDEX(table: string, keys: ImmutableArray<string>, why?: string): DBIndex
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `table` | `string` | The name of the collection whose table the index is on. |
| `keys` | `ImmutableArray<string>` | The keys of the index, in order. |
| `why` | `string` | Why the index exists, e.g. the query that needs it. Optional. |

## Returns

| Type | Description |
| --- | --- |
| `DBIndex` | The index. |

## Throws

| Type | Description |
| --- | --- |
| `unknown` | `RequiredError` if there are no keys, or a key is not valid. |

## Examples

```ts
INDEX("posts", ["owner", "!when"], "The posts of a user, newest first.")
```
