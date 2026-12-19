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
CASCADE(collection: Self): IdentifierSchema<I>
CASCADE(collection: Collection<string, I, Data>): IdentifierSchema<I>
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `collection` | `Self` | The collection that the ids belong to, or `SELF` for the collection that the prop is in. With `SELF`, the id type is `string` unless you give it, e.g. `ID<number>(SELF)`. |
| `collection` | `Collection<string, I, Data>` |  |

## Returns

| Type | Description |
| --- | --- |
| `IdentifierSchema<I>` |  |

## Examples

```ts
const POSTS = COLLECTION("posts", KEY, { owner: CASCADE(USERS) }, { indexes: [["owner"]] });
```
