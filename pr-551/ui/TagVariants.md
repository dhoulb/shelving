# TagVariants

- Kind: interface
- Import: `import { TagVariants } from "shelving/ui";`
- Extends: `StatusVariants`

Styling variants accepted by `<Tag>` — status, colour, and typography options.

## Signatures

```ts
{
	light?: boolean | undefined;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `light` | `boolean \| undefined` | Light styling: a pale fill with dark text, like the default `<Button>`. Use it for a quiet tag, such as a count with an icon. Optional. |
