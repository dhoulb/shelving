# ConstraintsDBProvider.checkForeignKeys()

- Kind: method
- Member of: `ConstraintsDBProvider`

Check that each `FOREIGN()` or `CASCADE()` prop in some data points at an item that exists.

- A prop that is `null` or not in the data points at nothing, so it passes.

## Signatures

```ts
checkForeignKeys(collection: Collection<string, II, TT>, data: Data, caller: AnyCaller = this.checkForeignKeys): Promise<void>
```
