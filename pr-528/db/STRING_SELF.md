# STRING_SELF

- Kind: constant
- Import: `import { STRING_SELF } from "shelving/db";`

Constant for "this collection" in a `STRING_ID` collection, for a prop that holds the id of a row in the same collection, e.g. `ID(STRING_SELF)` for a parent.

- Use it in `ID()`, `FOREIGN()` or `CASCADE()`. A collection does not exist yet when its own props are made, so it can not name itself.
- The `Collection` constructor binds it to itself. It throws if the collection's ids are numbers: use `INTEGER_SELF` there.

## Signatures

```ts
STRING_SELF: unique symbol
```

## Examples

```ts
const FOLDERS = COLLECTION("folders", STRING_ID, { parent: NULLABLE(CASCADE(STRING_SELF)) });
```
