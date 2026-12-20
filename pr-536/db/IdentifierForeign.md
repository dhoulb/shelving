# IdentifierForeign

- Kind: type
- Import: `import { IdentifierForeign } from "shelving/db";`

What a database does with an identifier that points at another row.

- `true` is a foreign key. A write needs the target row to exist, and a delete of a target that rows point at fails.
- `"cascade"` is a foreign key that deletes the rows that point at a target when the target is deleted.

## Signatures

```ts
true | "cascade"
```
