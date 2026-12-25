# ButtonVariants

- Kind: interface
- Import: `import { ButtonVariants } from "shelving/ui";`
- Extends: `BlockVariants`

Styling variants for a `Button`: the block variants (space, padding, indent, width, typography), flex, and status, plus button-specific toggles.

## Signatures

```ts
{
	solid?: boolean | undefined;
	plain?: boolean | undefined;
	outline?: boolean | undefined;
	selected?: boolean | undefined;
	small?: boolean | undefined;
	xsmall?: boolean | undefined;
	square?: boolean | undefined;
	round?: boolean | undefined;
	full?: boolean | undefined;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `solid` | `boolean \| undefined` | Solid styling: a strong fill of the tint colour with white text. Use it for the main action. Optional. |
| `plain` | `boolean \| undefined` | Plain styling: no fill or border until hover or focus. Optional. |
| `outline` | `boolean \| undefined` | Outline styling: like `plain`, but with a border until hover or focus. Optional. |
| `selected` | `boolean \| undefined` | Whether the button is the selected one in a group, such as a set of tabs. - `true` sets `aria-pressed` (or `aria-current` on a link) and keeps the button's normal look. A `plain` or `outline` button keeps the default fill while selected, so a toggle shows that it is on. - `false` also drops the fill until hover or focus, so the selected button stands out. - `undefined` (the default) means the button is not part of a group. Optional. |
| `small` | `boolean \| undefined` | Make the button appear smaller. Optional. |
| `xsmall` | `boolean \| undefined` | Make the button as small as its content: the same tight padding on every side. Its text and icon can have their own size. Optional. |
| `square` | `boolean \| undefined` | Make the button square: as wide as it is tall, with no inline padding. Use it for an icon or a single character. Optional. |
| `round` | `boolean \| undefined` | Make the button round: like `square`, but with fully round corners, so it is a circle. Optional. |
| `full` | `boolean \| undefined` | Fill the available width instead of sizing to content (buttons are content-width by default). Optional. |
