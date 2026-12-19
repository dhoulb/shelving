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
FOREIGN(collection: Self): IdentifierSchema<I>
FOREIGN(collection: Collection<string, I, Data>): IdentifierSchema<I>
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
const POSTS = COLLECTION("posts", KEY, { owner: FOREIGN(USERS) }, { indexes: [["owner"]] });
```
