# Join

- Kind: type
- Import: `import { Join } from "shelving/db";`

One join of a query: a forward join path (a `JoinKey`), or a `ReverseJoin`.

## Signatures

```ts
JoinKey<C> | ReverseJoin<C>
```

## Types

- [JoinKey](JoinKey.md): Path of a forward join: an identifier prop of a collection, or a dotted path that follows identifiers through more collections, up to 3 steps.
- [ReverseJoin](ReverseJoin.md): A reverse join: the items of another collection whose identifier prop points at the base items.
