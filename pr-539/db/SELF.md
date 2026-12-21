# SELF

- Kind: constant
- Import: `import { SELF } from "shelving/db";`

Constant for "this collection", for a prop that holds the id of a row in the same collection, e.g. `ID(SELF)` for a parent.

- Use it in `ID()` or `FOREIGN()`. A collection does not exist yet when its own props are made, so it can not name itself.
- The `Collection` constructor binds it to itself, so it validates like the collection's own ids (string or integer).
- `COLLECTION()` gives the prop the type of the collection's own ids.

## Signatures

```ts
SELF: unique symbol
```

## Examples

```ts
const FOLDERS = COLLECTION("folders", STRING_ID, { parent: NULLABLE(FOREIGN(SELF, true)) });
```
