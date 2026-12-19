# SELF

- Kind: constant
- Import: `import { SELF } from "shelving/db";`

Constant for "this collection", for a prop that holds the id of a row in the same collection, e.g. `ID(SELF)` for a parent.

- Use it in `ID()`, `FOREIGN()` or `CASCADE()`. A collection does not exist yet when its own props are made, so it can not name itself.
- The `Collection` constructor binds each `SELF` identifier in its props to itself, with its own value schema for the ids.

## Signatures

```ts
SELF: unique symbol
```

## Examples

```ts
const CHALLENGES = COLLECTION("challenges", KEY, { parent: NULLABLE(ID(SELF)) });
```
