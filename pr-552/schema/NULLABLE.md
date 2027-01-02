# NULLABLE()

- Kind: function
- Import: `import { NULLABLE } from "shelving/schema";`

Create a `NullableSchema` that wraps a source schema and also allows `null`.

Sugar factory for `NullableSchema`.

## Signatures

```ts
NULLABLE(source: S): NullableSchema<ValidatorType<S>> & { readonly source: S }
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `source` | `S` | Source schema to wrap. |

## Returns

| Type | Description |
| --- | --- |
| `NullableSchema<ValidatorType<S>> & { readonly source: S }` |  |

## Examples

```ts
NULLABLE(STRING).validate(""); // Returns null
```
