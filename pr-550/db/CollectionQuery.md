# CollectionQuery

- Kind: type
- Import: `import { CollectionQuery } from "shelving/db";`

The `Query` type for the items of a `Collection` instance.

- Give a function that builds a query this return type, e.g. `function getPostsQuery(user: string): CollectionQuery<typeof POSTS>`. The type names the collection, so `getDBLintPlugin()` can check the query against its indexes.

## Signatures

```ts
Query<CollectionItem<C>>
```

## Types

- [Query](../util/query/Query.md): Query that can be applied to a list of data objects.
- [CollectionItem](CollectionItem.md): Extract the Item type from a Collection instance.
