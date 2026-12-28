# getDBJoins()

- Kind: function
- Import: `import { getDBJoins } from "shelving/db";`

Get the joins of a query, and split its filters into the filters on the base collection and the filters through each join.

- A forward join is a path of identifier props (`ID()` or `FOREIGN()`, or an `ARRAY()` of one), e.g. `"challenge.badge"`.
- A reverse join is `[collection, prop]` or `[collection, prop, path]` (see `ReverseJoin`).
- A filter key whose first part is an alias goes to that join, e.g. `"user.status"` or `"!member.role"`. Every other key stays on the base query.

## Signatures

```ts
getDBJoins(collection: Collection<string, Identifier, Data>, joins: ImmutableDictionary<string | ImmutableArray<unknown>>, query: Query = {}, caller: AnyCaller = getDBJoins): DBJoins
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `collection` | `Collection<string, Identifier, Data>` | The base collection. |
| `joins` | `ImmutableDictionary<string \| ImmutableArray<unknown>>` | The joins, by alias. |
| `query` | `Query` | The query, with filters through the joins. `$join` in it is ignored. Defaults to `{}`. |
| `caller` | `AnyCaller` | Defaults to `getDBJoins`. |

## Returns

| Type | Description |
| --- | --- |
| `DBJoins` | The base query, and one `DBJoin` for each alias. |

## Throws

| Type | Description |
| --- | --- |
| `unknown` | `RequiredError` if a join prop is not an identifier prop. |
| `unknown` | `ValueError` if an alias is `items` or `item`, has a dot, or is a prop of the base collection that the join does not follow. |

## Examples

```ts
getDBJoins(ATTEMPTS, { user: "user", badge: "challenge.badge" }, { "user.status": "active" })
```
