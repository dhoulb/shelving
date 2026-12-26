# SQLProvider.sqlWhere()

- Kind: method
- Member of: `SQLProvider`

Define an SQL fragment for a `WHERE` clause, e.g. ` WHERE x = 1 AND y <= 100`.

- Returns an empty fragment when the query has no filters.
- A nearest sort (`key~`) adds a filter that leaves out rows with no vector at `key`, the same as `sortNearestItems()`.

## Signatures

```ts
sqlWhere(query: Query<Item>, more: ImmutableArray<SQLFragment> = []): void
```
