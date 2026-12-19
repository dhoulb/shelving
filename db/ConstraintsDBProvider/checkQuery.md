# ConstraintsDBProvider.checkQuery()

- Kind: method
- Member of: `ConstraintsDBProvider`

Check that a declared index covers a query.

- A query with only equality filters (`key`, `key[]`, or a list of values) and no `$order` needs no composite index.
- A query on one field (a filter or `$order`, or both, on the same key) needs no composite index.
- Any other query needs an index with every equality key first (in any order), then the `$order` keys with their directions, then each range key that is not in `$order` (ascending, by name).
- A nearest query (`key~`) needs a vector index on the key, after every filter key.
- `$limit` does not change the index.

## Signatures

```ts
checkQuery(collection: Collection<string, II, TT>, query: Query<Item<II, TT>> | undefined, caller: AnyCaller = this.checkQuery): void
```
