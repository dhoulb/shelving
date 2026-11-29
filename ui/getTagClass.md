# getTagClass()

- Kind: function
- Import: `import { getTagClass } from "shelving/ui";`

Build the combined `className` string for a `<Tag>` from its styling variants.

- Put this class on your own element to style it as a tag without `<Tag>` (for example an animated element).

## Signatures

```ts
getTagClass(variants: TagVariants): void
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `variants` | `TagVariants` | The status, colour, typography, and `light` variants to apply. |
| `.light` | `boolean \| undefined` | Light styling: a pale fill with dark text, like the default `<Button>`. Use it for a quiet tag, such as a count with an icon. Optional. |

## Returns

| Type | Description |
| --- | --- |
| `unknown` | The merged tag `className` string. |

## Examples

```ts
getTagClass({ success: true }) // "tag … status-success"
```
