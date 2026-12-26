# ReverseJoin

- Kind: type
- Import: `import { ReverseJoin } from "shelving/db";`

A reverse join: the items of another collection whose identifier prop points at the base items.

- `[MEMBERS, "user"]` is the items of `MEMBERS` whose `user` is the id of a base item.
- `[MEMBERS, "user", "owner"]` is the items of `MEMBERS` whose `user` is the `owner` of a base item. The third item is a `JoinKey`, so it can be a dotted path.
- The prop can be an `ARRAY()` of identifiers: then an item matches when its array holds the value.

## Signatures

```ts
| readonly [Collection<string, Identifier, Data, Schemas>, string]
	| readonly [Collection<string, Identifier, Data, Schemas>, string, JoinKey<C>]
```

## Types

- [Collection](Collection.md): Declarative definition of a database collection/table.
- [Identifier](../util/item/Identifier.md): Allowed types for the "id" property (identifier) for an item.
- [Data](../util/data/Data.md): Data object — a plain object with string keys and unknown values.
- [Schemas](../schema/Schemas.md): A set of named schemas in { name: schema } format.
- [JoinKey](JoinKey.md): Path of a forward join: an identifier prop of a collection, or a dotted path that follows identifiers through more collections, up to 3 steps.
