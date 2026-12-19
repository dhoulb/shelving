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
CASCADE(collection: typeof STRING_SELF): IdentifierSchema<string>
CASCADE(collection: typeof INTEGER_SELF): IdentifierSchema<number>
CASCADE(collection: Collection<string, I, Data>): IdentifierSchema<I>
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
const POSTS = COLLECTION("posts", STRING_ID, { owner: CASCADE(USERS) }, { indexes: [["owner"]] });
```
