# CardProps

- Kind: interface
- Import: `import { CardProps } from "shelving/ui";`
- Extends: `ClickableProps`

Props for `Card` — combines `ClickableProps` (for navigable cards) with colour, status, padding, space, typography, width, and shadow variants.

## Signatures

```ts
{
	as?: BlockElement | undefined;
	title?: string | undefined;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `as` | `BlockElement \| undefined` | Element this `<Card>` renders as, e.g. "header" to output a "<header>" Defaults to `"article"`. |
| `title` | `string \| undefined` | Name of the card's link when `href` or `onClick` is set. The overlay holds it as hidden text, so screen readers read it, and it shows on hover. Use the card's own heading text. Defaults to `"Open"`. |
