# ButtonClickable()

- Kind: function
- Import: `import { ButtonClickable } from "shelving/ui";`

Render a `<button>` element that runs its `onClick` handler through a `BusyStore` and shows a loading spinner while busy.
- Notifies the user of the handler's returned value (success) or thrown value (error).
- Disabled and ignores clicks while a previous click is still pending.
- While busy, the label stays in the accessibility tree but is not seen, so the button keeps its name.

## Signatures

```ts
ButtonClickable({
	onClick,
	disabled = !onClick,
	title,
	selected,
	expanded,
	children = "Click",
	className,
	onSecondary,
}: StylableClickableProps): ReactElement
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `props` | `StylableClickableProps` |  |

## Returns

| Type | Description |
| --- | --- |
| `ReactElement` |  |

## Examples

```ts
<ButtonClickable onClick={save} className="btn">Save</ButtonClickable>
```
