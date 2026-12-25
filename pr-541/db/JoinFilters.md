# JoinFilters

- Kind: type
- Import: `import { JoinFilters } from "shelving/db";`

Filters through the joins of a query: a key is the alias of a join, a dot, and a filter key on the join's target collection.

## Signatures

```ts
_Intersect<{ [A in keyof J & string]: _AliasFilters<A, JoinTarget<C, J[A]>> }[keyof J & string]>
```

## Types

- `_Intersect`
- `_AliasFilters`
- `A`
- [JoinTarget](JoinTarget.md): Target collection of one join on a collection: the collection that its items come from.

## Examples

```ts
{ "user.status": "active", "!member.role": "banned" }
```
