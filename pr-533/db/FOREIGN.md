# FOREIGN()

- Kind: function
- Import: `import { FOREIGN } from "shelving/db";`

Create an `IdentifierSchema` for a foreign key: the id of a row in a collection that must exist.

Sugar factory for `IdentifierSchema`.

- A write needs the target row to exist.
- A delete of a target that rows point at fails (`ON DELETE NO ACTION`).
- It validates like the collection's own ids, and has the same type.

## Signatures

```ts
FOREIGN(collection: typeof STRING_SELF): IdentifierSchema<string>
FOREIGN(collection: typeof INTEGER_SELF): IdentifierSchema<number>
FOREIGN(collection: Collection<string, I, Data>): IdentifierSchema<I>
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `collection` | `typeof STRING_SELF` | The collection that the ids belong to, or `STRING_SELF` / `INTEGER_SELF` for the collection that the prop is in. |
| `collection` | `typeof INTEGER_SELF` |  |
| `collection` | `Collection<string, I, Data>` |  |

## Returns

| Type | Description |
| --- | --- |
| `IdentifierSchema<string>` |  |
| `IdentifierSchema<number>` |  |
| `IdentifierSchema<I>` |  |

## Examples

```ts
const POSTS = COLLECTION("posts", STRING_ID, { owner: FOREIGN(USERS) }, { indexes: [["owner"]] });
```
