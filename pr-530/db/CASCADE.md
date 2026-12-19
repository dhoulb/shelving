# CASCADE()

- Kind: function
- Import: `import { CASCADE } from "shelving/db";`

Create an `IdentifierSchema` for a foreign key that deletes the row when its target is deleted.

Sugar factory for `IdentifierSchema`.

- A write needs the target row to exist.
- A delete of the target deletes the rows that point at it (`ON DELETE CASCADE`).
- It validates like the collection's own ids, and has the same type.

## Signatures

```ts
CASCADE(collection: Collection<string, I, Data>): IdentifierSchema<I>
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
const POSTS = COLLECTION("posts", KEY, { owner: CASCADE(USERS) }, { indexes: [["owner"]] });
```
