# Joined

- Kind: type
- Import: `import { Joined } from "shelving/db";`

The items of a joined query, and the items of each join by alias.

## Signatures

```ts
{
	readonly items: Items<Identifier, Data>;
	readonly [alias: string]: Items<Identifier, Data>;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `items` | `Items<Identifier, Data>` | Read only. |

## Types

- [Items](../util/item/Items.md): An array of item objects.
- [Identifier](../util/item/Identifier.md): Allowed types for the "id" property (identifier) for an item.
- [Data](../util/data/Data.md): Data object — a plain object with string keys and unknown values.
