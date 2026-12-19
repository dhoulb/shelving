# getDBJoins()

- Kind: function
- Import: `import { getDBJoins } from "shelving/db";`

Get the steps of a join on a collection, from its join keys.

- Each key is an identifier prop (`ID()` or `FOREIGN()`, or an `ARRAY()` of one), or a dotted path that follows one from an earlier key.
- A dotted key's parent must come earlier in the list, e.g. `["challenge", "challenge.badge"]`.

## Signatures

```ts
getDBJoins(collection: Collection<string, Identifier, Data>, keys: ImmutableArray<string>, caller: AnyCaller = getDBJoins): ImmutableArray<DBJoin>
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `collection` | `Collection<string, Identifier, Data>` | The base collection of the join. |
| `keys` | `ImmutableArray<string>` | The join keys, in order. |
| `caller` | `AnyCaller` | Defaults to `getDBJoins`. |

## Returns

| Type | Description |
| --- | --- |
| `ImmutableArray<DBJoin>` | One `DBJoin` for each key, in the same order. |

## Throws

| Type | Description |
| --- | --- |
| `unknown` | `RequiredError` if a key is not an identifier prop, or its parent does not come earlier. |

## Examples

```ts
getDBJoins(ATTEMPTS, ["user", "challenge", "challenge.badge"])
```
