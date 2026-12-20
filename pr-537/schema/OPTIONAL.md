# OPTIONAL()

- Kind: function
- Import: `import { OPTIONAL } from "shelving/schema";`

Create an `OptionalSchema` that wraps a source schema and also allows `undefined`.

Sugar factory for `OptionalSchema`.

## Signatures

```ts
OPTIONAL(source: S): OptionalSchema<ValidatorType<S>> & { readonly source: S }
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `source` | `S` | Source schema to wrap. |

## Returns

| Type | Description |
| --- | --- |
| `OptionalSchema<ValidatorType<S>> & { readonly source: S }` |  |

## Examples

```ts
OPTIONAL(STRING).validate(undefined); // Returns undefined
```
