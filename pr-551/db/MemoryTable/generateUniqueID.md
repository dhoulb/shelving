# MemoryTable.generateUniqueID()

- Kind: method
- Member of: `MemoryTable`

Generate a unique id for a new item in this table.
- Uses a random integer in the range of the id schema for number ids (a `NumberSchema` source), otherwise a random 20-character key from `getRandomKey()`. It makes a new id until no item uses it.

## Signatures

```ts
generateUniqueID(): I
```
