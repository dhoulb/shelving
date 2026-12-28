# DBDeclaration

- Kind: type
- Import: `import { DBDeclaration } from "shelving/db";`

Something that declares database structure: a collection (with its own indexes), or an index outside a collection (see `INDEX()`).

## Signatures

```ts
Collection<string, Identifier, Data> | DBIndex
```

## Types

- [Collection](Collection.md): Declarative definition of a database collection/table.
- [Identifier](../util/item/Identifier.md): Allowed types for the "id" property (identifier) for an item.
- [Data](../util/data/Data.md): Data object — a plain object with string keys and unknown values.
- [DBIndex](DBIndex.md): Database index on one or more keys of a table.
