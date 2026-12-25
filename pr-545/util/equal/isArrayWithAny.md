# isArrayWithAny()

- Kind: function
- Import: `import { isArrayWithAny } from "shelving/util/equal";`

Is unknown value `left` an array that includes any item of `right`?

## Signatures

```ts
isArrayWithAny(left: unknown, right: ImmutableArray<T>): left is ImmutableArray<T>
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `left` | `unknown` | The value to check and narrow. |
| `right` | `ImmutableArray<T>` | The items to look for. An empty array matches nothing. |

## Returns

| Type | Description |
| --- | --- |
| `left is ImmutableArray<T>` | `true` if `left` is an array containing one or more items of `right`. |

## Examples

```ts
isArrayWithAny(["x", "y"], ["y", "z"]); // true
```
