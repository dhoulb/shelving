# MemoryTable.upsertItem()

- Kind: method
- Member of: `MemoryTable`

Apply partial updates to an item by its id, or create it from `data` with the updates applied when it is missing.

## Signatures

```ts
upsertItem(id: I, updates: Updates<Item<I, T>>, data: T): void
```
