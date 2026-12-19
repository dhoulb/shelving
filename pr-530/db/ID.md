# ID()

- Kind: function
- Import: `import { ID } from "shelving/db";`

Create an `IdentifierSchema` for the id of a row in a collection, with no foreign key.

Sugar factory for `IdentifierSchema`.

- It validates like the collection's own ids, and has the same type.
- Use it for a link that the database does not check, e.g. an id in a list, or an id in nested data.

## Signatures

```ts
ID(collection: Self): IdentifierSchema<I>
ID(collection: Collection<string, I, Data>): IdentifierSchema<I>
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
const POSTS = COLLECTION("posts", KEY, { owner: ID(USERS) });
```
