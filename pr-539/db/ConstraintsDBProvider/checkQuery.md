# ConstraintsDBProvider.checkQuery()

- Kind: method
- Member of: `ConstraintsDBProvider`

Check that a declared index covers a query.

- `getDBQueryIndex()` gets the index the query needs, and `isDBQueryIndexed()` checks the declared indexes for it.

## Signatures

```ts
checkQuery(collection: Collection<string, II, TT>, query: Query<Item<II, TT>> | undefined, caller: AnyCaller = this.checkQuery): void
```
