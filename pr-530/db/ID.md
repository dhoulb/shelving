# ID()

- Kind: function
- Import: `import { ID } from "shelving/db";`

Create an `IdentifierSchema` for the id of a row in a collection, with no foreign key.

Sugar factory for `IdentifierSchema`.

- It validates like the collection's own ids, and has the same type.
- Use it for a link that the database does not check, e.g. an id in a list, or an id in nested data.

## Signatures

```ts
ID(collection: Collection<string, I, Data>): IdentifierSchema<I>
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
const POSTS = COLLECTION("posts", KEY, { owner: ID(USERS) });
```
