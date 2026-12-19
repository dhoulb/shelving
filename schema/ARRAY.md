# ARRAY()

- Kind: function
- Import: `import { ARRAY } from "shelving/schema";`

Create a schema for a valid array with specified items.

Sugar factory for `ArraySchema`.

## Signatures

```ts
ARRAY(items: S): ArraySchema<ValidatorType<S>> & { readonly items: S }
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `items` | `S` | Schema every item in the array must conform to. |

## Returns

| Type | Description |
| --- | --- |
| `ArraySchema<ValidatorType<S>> & { readonly items: S }` |  |

## Examples

```ts
ARRAY(NUMBER) // ArraySchema<number>
```
