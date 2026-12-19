# JoinTarget

- Kind: type
- Import: `import { JoinTarget } from "shelving/db";`

Target collection of a join key on a collection.

## Signatures

```ts
K extends `${infer A}.${infer B}` ? JoinTarget<_PropTarget<C, A>, B> : _PropTarget<C, K>
```

## Types

- [JoinTarget](JoinTarget.md): Target collection of a join key on a collection.
- `_PropTarget`
- `A`
- `B`
