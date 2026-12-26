# ConstraintsDBProvider.checkUnique()

- Kind: method
- Member of: `ConstraintsDBProvider`

Check that items do not break a `UNIQUE()` index on their table: no two items have the same values for its keys.

- An item with a `null` or missing value in a key of the index is not checked, as in PostgreSQL.
- The items are checked against each other, and against the other items in the source.

## Signatures

```ts
checkUnique(collection: Collection<string, II, TT>, items: ImmutableArray<{ readonly id: II | undefined } & Data>, caller: AnyCaller = this.checkUnique): Promise<void>
```
