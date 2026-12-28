# DBProvider.upsertItem()

- Kind: method
- Member of: `DBProvider`

Apply partial updates to an item, or create it when it is missing.
- When the item exists, apply `updates` to it, the same as `updateItem()`.
- When it is missing, create it from `data` with `updates` applied, so a `+=` sum on a missing field starts from `data`'s value.
- Two-step by default: reads the item with `getItem()`, then calls `updateItem()` or `setItem()`. Engine providers override this with a native single write where one exists (SQL `INSERT … ON CONFLICT`, a Firestore precondition write).
- Not guaranteed atomic: wrap the call in `transact()` when two writers must not race.

## Signatures

```ts
upsertItem(collection: Collection<string, II, TT>, id: II, updates: Updates<Item<II, TT>>, data: TT): Promise<void>
```
