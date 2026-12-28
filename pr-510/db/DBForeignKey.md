# DBForeignKey

- Kind: interface
- Import: `import { DBForeignKey } from "shelving/db";`

Foreign key on a collection's table, as `getDBForeignKeys()` returns it.

## Signatures

```ts
{
	readonly name: string;
	readonly table: string;
	readonly key: string;
	readonly collection: Collection<string, Identifier, Data>;
	readonly foreign: IdentifierForeign;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `name` | `string` | The name of the foreign key constraint, e.g. `shelving_posts_owner_fkey`. Read only. |
| `table` | `string` | The name of the table that has the foreign key. Read only. |
| `key` | `string` | The prop that holds the id. Read only. |
| `collection` | `Collection<string, Identifier, Data>` | The collection that the id points at. Read only. |
| `foreign` | `IdentifierForeign` | What a delete of the target does. Read only. |
