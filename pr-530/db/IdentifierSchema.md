# IdentifierSchema

- Kind: class
- Import: `import { IdentifierSchema } from "shelving/db";`
- Extends: `ThroughSchema<I>`

Schema for the identifier of a row in a collection.

- It validates with its source, the value schema of the collection's ids (e.g. `KEY` or `POSITIVE_INTEGER`).
- `collection` is the collection that the ids belong to. `Collection.id` is the identifier schema of the collection itself.
- `foreign` makes it a foreign key (see `IdentifierForeign`). A `DBMigrator` makes the foreign key, and `ConstraintsDBProvider` checks it.
- Make one with `ID()`, `FOREIGN()` or `CASCADE()`.

## Signatures

```ts
new IdentifierSchema<I>({ collection, foreign, ...options }: IdentifierSchemaOptions<I>)
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `options` | `IdentifierSchemaOptions<I>` |  |
| `.collection` | `Collection<string, I, Data>` | The collection that the identifiers belong to. Read only. |
| `.foreign` | `IdentifierForeign \| undefined` | Make the identifier a foreign key (see `IdentifierForeign`). Read only. Defaults to `undefined`. |

## Returns

| Type | Description |
| --- | --- |
| `IdentifierSchema<I>` |  |

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `collection` | `Collection<string, I, Data>` | The collection that the identifiers belong to. Read only. |
| `foreign` | `IdentifierForeign \| undefined` | Whether the identifier is a foreign key, and what a delete of its target does (see `IdentifierForeign`). Read only. |

## Examples

```ts
const OWNER = new IdentifierSchema({ source: KEY, collection: USERS, foreign: true });
```
