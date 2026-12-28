# ClickableProps

- Kind: interface
- Import: `import { ClickableProps } from "shelving/ui";`
- Extends: `OptionalChildProps`

Props for a thing that can be clicked — either has a string `href` link or an `onClick` callback handler.

## Signatures

```ts
{
	disabled?: boolean | undefined;
	href?: ImmutableURI | Path | URIString | undefined;
	onClick?: ClickableCallback | undefined;
	onSecondary?: SecondaryCallback | undefined;
	target?: string | undefined;
	download?: string | undefined;
	title?: string | undefined;
	selected?: boolean | undefined;
	expanded?: boolean | undefined;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `disabled` | `boolean \| undefined` | Whether the clickable is currently disabled. Optional. |
| `href` | `ImmutableURI \| Path \| URIString \| undefined` | If present then render this element as an `<a>` link (takes precidence over `onClick`). Optional. |
| `onClick` | `ClickableCallback \| undefined` | If present then render this element as a `<button>` Optional. |
| `onSecondary` | `SecondaryCallback \| undefined` | If present then call this on a right click or a long press, for example to open a menu (see `useSecondary()`). A short tap or click still runs `onClick` or follows `href`. Optional. |
| `target` | `string \| undefined` | Target, e.g. `_blank` Optional. |
| `download` | `string \| undefined` | If `href` is present then this is the suggested filename for downloading. Optional. |
| `title` | `string \| undefined` | Title shown on hover. Optional. |
| `selected` | `boolean \| undefined` | Whether this is the selected item in a group. Sets `aria-pressed` on a `<button>`, or `aria-current` on an `<a>`. Optional. |
| `expanded` | `boolean \| undefined` | Whether the content this `<button>` controls (for example a popover) is open. Sets `aria-expanded` on a `<button>`. Optional. |
