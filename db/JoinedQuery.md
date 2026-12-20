# JoinedQuery

- Kind: type
- Import: `import { JoinedQuery } from "shelving/db";`

Query for `DBProvider.getJoinedQuery()`: a query on the base collection, with its joins in `$join`, and filters through those joins.

## Signatures

```ts
Query<CollectionItem<C>> & { readonly $join: J & NoInfer<CheckedJoins<J>> } & NoInfer<
		JoinFilters<C, J>
	>
```

## Types

- [Query](../util/query/Query.md): Query that can be applied to a list of data objects.
- [CollectionItem](CollectionItem.md): Extract the Item type from a Collection instance.
- `NoInfer`
- [CheckedJoins](CheckedJoins.md): Check the joins of a query: the prop of a reverse join must be an identifier prop of its collection.
- [JoinFilters](JoinFilters.md): Filters through the joins of a query: a key is the alias of a join, a dot, and a filter key on the join's target collection.
