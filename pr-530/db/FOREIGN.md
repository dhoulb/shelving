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
FOREIGN(collection: Collection<string, I, Data>): IdentifierSchema<I>
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `collection` | `Collection<string, I, Data>` | The collection that the ids belong to. |

## Returns

| Type | Description |
| --- | --- |
| `IdentifierSchema<I>` |  |

## Examples

```ts
const POSTS = COLLECTION("posts", KEY, { owner: FOREIGN(USERS) }, { indexes: [["owner"]] });
```
