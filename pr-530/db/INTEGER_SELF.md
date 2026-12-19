# INTEGER_SELF

- Kind: constant
- Import: `import { INTEGER_SELF } from "shelving/db";`

Constant for "this collection" in an `INTEGER_ID` collection, for a prop that holds the id of a row in the same collection, e.g. `ID(INTEGER_SELF)` for a parent.

- Use it in `ID()`, `FOREIGN()` or `CASCADE()`. A collection does not exist yet when its own props are made, so it can not name itself.
- The `Collection` constructor binds it to itself. It throws if the collection's ids are strings: use `STRING_SELF` there.

## Signatures

```ts
INTEGER_SELF: unique symbol
```

## Examples

```ts
const ORDERS = COLLECTION("orders", INTEGER_ID, { replaces: NULLABLE(ID(INTEGER_SELF)) });
```
