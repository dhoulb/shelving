# ID()

- Kind: function
- Import: `import { ID } from "shelving/db";`

Create an `IdentifierSchema` for the id of a row in a collection, with no foreign key.

Sugar factory for `IdentifierSchema`.

- It validates like the collection's own ids, and has the same type.
- Use it for a link that the database does not check, e.g. an id in a list, or an id in nested data.

## Signatures

```ts
ID(collection: typeof STRING_SELF): IdentifierSchema<string>
ID(collection: typeof INTEGER_SELF): IdentifierSchema<number>
ID(collection: Collection<string, I, Data>): IdentifierSchema<I>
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
const POSTS = COLLECTION("posts", STRING_ID, { owner: ID(USERS) });
```
