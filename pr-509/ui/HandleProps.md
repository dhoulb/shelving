# HandleProps

- Kind: interface
- Import: `import { HandleProps } from "shelving/ui";`
- Extends: `ClassProps`

Props for `<Handle>` — the bar direction, the button's label, an optional `onClick`, and an optional `className`.

## Signatures

```ts
{
	vertical?: boolean | undefined;
	label?: string | undefined;
	onClick?: ((e: MouseEvent<HTMLButtonElement>) => void) | undefined;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `vertical` | `boolean \| undefined` | Draw the bar up and down, for a panel on the left or right edge. Optional. |
| `label` | `string \| undefined` | Name of the button for screen readers. Defaults to `"Close"`. |
| `onClick` | `((e: MouseEvent<HTMLButtonElement>) => void) \| undefined` | Called on a tap or a key press. Leave it out to close the `<dialog>` around the handle, the same way as the Escape key. Optional. |
