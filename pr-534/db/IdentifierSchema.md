# IdentifierSchema

- Kind: class
- Import: `import { IdentifierSchema } from "shelving/db";`
- Extends: `ThroughSchema<I>`

Schema for the identifier of a row in a collection.

- It validates with its source, the value schema of the collection's ids (e.g. `STRING_ID` or `INTEGER_ID`).
- `collection` is the collection that the ids belong to. `Collection.id` is the identifier schema of the collection itself.
- `foreign` makes it a foreign key (see `IdentifierForeign`). A `DBMigrator` makes the foreign key, and `ConstraintsDBProvider` checks it.
- Make one with `ID()` or `FOREIGN()`. Use `SELF` for the collection that the prop is in.
- The type parameter `C` is the target collection (or `Self`), so types can follow an id to its target (see `getJoinedQuery()`).

## Signatures

```ts
new IdentifierSchema<I, C>({ collection, foreign, source, ...options }: IdentifierSchemaOptions<I>)
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `options` | `IdentifierSchemaOptions<I>` |  |
| `.source` | `Schema<I> \| undefined` | The value schema of the collection's ids. Leave it out for `SELF`: the collection gives it when it binds the identifier. Read only. Optional. |
| `.collection` | `Collection<string, I, Data> \| Self` | The collection that the identifiers belong to, or `SELF` for the collection that the prop is in. Read only. |
| `.foreign` | `IdentifierForeign \| undefined` | Make the identifier a foreign key (see `IdentifierForeign`). Read only. Defaults to `undefined`. |

## Returns

| Type | Description |
| --- | --- |
| `IdentifierSchema<I, C>` |  |

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `collection` | `C extends Self ? Collection<string, I, Data> : C` | The collection that the identifiers belong to. Read only. |
| `foreign` | `IdentifierForeign \| undefined` | Whether the identifier is a foreign key, and what a delete of its target does (see `IdentifierForeign`). Read only. |

## Examples

```ts
const OWNER = new IdentifierSchema({ source: STRING_ID, collection: USERS, foreign: true });
```

## Methods

- [IdentifierSchema.bind()](IdentifierSchema/bind.md): Bind a SELF identifier to the collection that its prop is in. The Collection constructor calls it, so you do not need to.
