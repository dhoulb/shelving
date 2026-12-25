# Joins

- Kind: type
- Import: `import { Joins } from "shelving/db";`

The joins of a query, by alias. The alias names the join in filters (`"user.status"`) and in the result (`{ items, user }`).

- `items` and `item` are kept for the result, so they can not be aliases.

## Signatures

```ts
{ readonly [alias: string]: Join<C> } & { readonly items?: never; readonly item?: never }
```

## Types

- [Join](Join.md): One join of a query: a forward join path (a JoinKey), or a ReverseJoin.

## Examples

```ts
{ user: "user", badge: "challenge.badge", member: [MEMBERS, "user", "user"] }
```
