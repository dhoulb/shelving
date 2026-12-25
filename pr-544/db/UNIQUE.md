# UNIQUE()

- Kind: function
- Import: `import { UNIQUE } from "shelving/db";`

Declare a unique index outside a collection, on the table of a collection with this name.

- The same as `INDEX()`, but the index rejects two rows with the same values in the keys.

## Signatures

```ts
UNIQUE(table: string, keys: ImmutableArray<string>, why?: string): DBIndex
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `table` | `string` | The name of the collection whose table the index is on. |
| `keys` | `ImmutableArray<string>` | The keys of the index, in order. |
| `why` | `string` | Why the index exists. Optional. |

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
UNIQUE("users", ["username"])
```
