# formatDBIndexKeys()

- Kind: function
- Import: `import { formatDBIndexKeys } from "shelving/db";`

Format the keys of an index back into the `$order` syntax, e.g. `["owner", "!when", "tags[]"]`.

## Signatures

```ts
formatDBIndexKeys(keys: ImmutableArray<DBIndexKey>): ImmutableArray<string>
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `keys` | `ImmutableArray<DBIndexKey>` | The keys of an index. |

## Returns

| Type | Description |
| --- | --- |
| `ImmutableArray<string>` | The keys as strings. |

## Examples

```ts
formatDBIndexKeys(POSTS.indexes[0].keys) // ["owner", "!when"]
```
