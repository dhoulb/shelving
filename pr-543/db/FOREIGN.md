# FOREIGN()

- Kind: function
- Import: `import { FOREIGN } from "shelving/db";`

Create an `IdentifierSchema` for a foreign key: the id of a row in a collection that must exist.

Sugar factory for `IdentifierSchema`.

- A write needs the target row to exist.
- A delete of a target that rows point at fails (`ON DELETE NO ACTION`), or with `cascade`, deletes those rows too (`ON DELETE CASCADE`).
- It validates like the collection's own ids, and has the same type.

## Signatures

```ts
FOREIGN(collection: Self, cascade?: boolean): IdentifierSchema<SelfIdentifier, Self>
FOREIGN(collection: C, cascade?: boolean): IdentifierSchema<CollectionIdentifier<C>, C>
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `collection` | `Self` | The collection that the ids belong to, or `SELF` for the collection that the prop is in. |
| `cascade` | `boolean` | Delete the rows that point at a target when the target is deleted. Optional. |
| `collection` | `C` |  |
| `cascade` | `boolean` | Optional. |

## Returns

| Type | Description |
| --- | --- |
| `IdentifierSchema<SelfIdentifier, Self>` |  |
| `IdentifierSchema<CollectionIdentifier<C>, C>` |  |

## Examples

```ts
const POSTS = COLLECTION("posts", STRING_ID, { owner: FOREIGN(USERS, true) }, { indexes: [["owner"]] });
```
