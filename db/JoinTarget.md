# JoinTarget

- Kind: type
- Import: `import { JoinTarget } from "shelving/db";`

Target collection of one join on a collection: the collection that its items come from.

## Signatures

```ts
J extends readonly [infer X, ...unknown[]] ? X : J extends string ? _PathTarget<C, J> : never
```

## Types

- `X`
- `_PathTarget`
