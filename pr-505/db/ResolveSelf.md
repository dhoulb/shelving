# ResolveSelf

- Kind: type
- Import: `import { ResolveSelf } from "shelving/db";`

Replace the placeholder id type of each `SELF` prop with the collection's own id type `I`.

- It reads top-level props, and arrays of ids in top-level props. A `SELF` id deeper in nested data keeps the placeholder type.

## Signatures

```ts
{ readonly [K in keyof T]: _ResolveSelfValue<T[K], I> }
```

## Types

- `_ResolveSelfValue`
- `K`
