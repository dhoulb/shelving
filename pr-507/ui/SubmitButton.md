# SubmitButton()

- Kind: function
- Import: `import { SubmitButton } from "shelving/ui";`

Submit button for a form that disables itself and shows a spinner while the form is busy.
- Defaults to full-width, solid primary styling and a "Save" label.
- While busy, the label stays in the accessibility tree but is not seen, so the button keeps its name.

## Signatures

```ts
SubmitButton({
	children = "Save",
	color = "primary",
	solid = true,
	full = true,
	className,
	...props
}: SubmitButtonProps): ReactElement
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `props` | `SubmitButtonProps` |  |

## Returns

| Type | Description |
| --- | --- |
| `ReactElement` | A `<button type="submit">` element bound to the current form. |

## Examples

```ts
<SubmitButton>Save changes</SubmitButton>
```
