# getQueryFilters()

- Kind: function
- Import: `import { getQueryFilters } from "shelving/util/query";`

Get the `QueryFilter` objects decoded from a query.

## Signatures

```ts
getQueryFilters(query: Query<T>, caller: AnyCaller = getQueryFilters): ImmutableArray<QueryFilter>
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `query` | `Query<T>` | The query to extract filters from. |
| `caller` | `AnyCaller` | The function to name in the error. Defaults to `getQueryFilters`. |

## Returns

| Type | Description |
| --- | --- |
| `ImmutableArray<QueryFilter>` | Array of decoded `QueryFilter` objects (excludes `$order` and `$limit`). |

## Throws

| Type | Description |
| --- | --- |
| `RequiredError` | If a filter's value is `undefined`: the key would drop out, so the query would not have the shape its code shows. |
| `RequiredError` | If the query has `$join`: only `DBProvider.getJoinedQuery()` reads joins. |
