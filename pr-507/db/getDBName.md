# getDBName()

- Kind: function
- Import: `import { getDBName } from "shelving/db";`

Get the name of an index or constraint that shelving makes, with the `shelving_` prefix, so a migrator knows that it owns it.

- A name longer than 63 bytes (the PostgreSQL limit) is cut, and gets a hash of the full name, so two long names stay different.

## Signatures

```ts
getDBName(unprefixed: string): string
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `unprefixed` | `string` | The name with no prefix, e.g. `posts_owner_fkey`. |

## Returns

| Type | Description |
| --- | --- |
| `string` | The full name, e.g. `shelving_posts_owner_fkey`. |

## Examples

```ts
getDBName("posts_owner_fkey") // "shelving_posts_owner_fkey"
```
