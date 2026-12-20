# DBProvider.getJoinedQuery()

- Kind: method
- Member of: `DBProvider`

Get the items that match a query, and the items of its joins, in one call.

- `$join` names each join by an alias. A forward join is a path of identifier props, e.g. `"user"` or `"challenge.badge"`. A reverse join is `[collection, prop]` or `[collection, prop, path]`: the items of another collection that point at the base items (see `ReverseJoin`).
- A filter key can start with an alias and a dot, e.g. `"user.status": "active"` or `"!member.role": "banned"`. An item matches when at least one item of that join matches every filter on that alias.
- The result names each list: `items` for the matching items, and one list for each alias. Each list has no repeats. A filtered join's list holds only its matching items.
- A target that does not exist is left out of its list. An item whose filtered join has no matching item is left out of `items`.
- The base version reads step by step: the base items, then the items of each join by id or by prop, 30 values at a time. With filters through joins, it reads every base item that matches the base filters, then filters and limits them. A provider can override it with a faster way, e.g. one SQL query.

## Signatures

```ts
getJoinedQuery(collection: C, query: JoinedQuery<C, J>): Promise<JoinedItems<C, J>>
```
