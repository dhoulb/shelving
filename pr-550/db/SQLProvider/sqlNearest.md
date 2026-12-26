# SQLProvider.sqlNearest()

- Kind: method
- Member of: `SQLProvider`

Define an SQL fragment that sorts by a nearest sort (`key~`), for the `ORDER BY` clause.
- The base implementation throws, because standard SQL can not sort by a vector. Subclasses override it, e.g. `PostgresProvider` with pgvector.

## Signatures

```ts
sqlNearest(nearest: QueryNearest): SQLFragment
```
