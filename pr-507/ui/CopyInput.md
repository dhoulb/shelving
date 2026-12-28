# CopyInput

- Kind: component
- Import: `import { CopyInput } from "shelving/ui";`

Read-only text input with a button that copies its value to the clipboard.
- Focus selects the whole value, so a person can also copy it by hand.

A read-only text input with a copy button. Use it for a value that people take somewhere else, such as an invite link or a server address.

**Things to know:**

- The button copies `value` to the clipboard, then shows a notice. If the browser blocks the copy, it shows an error notice.
- Focus selects the whole value, so a person can also copy it by hand.
- The value is one line. Long text is cut off, but the button copies all of it.
- Put it in a `<Field>` to give it a visible title.
- Set `title` to what the value is, in lower case, such as "invite link". It names the input and the button ("Copy invite link") for screen readers, and starts the notice ("Invite link copied"). With no `title`, the notice is "Copied".
- For a value that people only read, use `<OutputInput>`.

## Usage

```tsx live
import { CopyInput, Field } from "shelving/ui";

<Field title="Invite by link">
	<CopyInput name="link" title="invite link" value="https://example.com/join/ac_1042" />
</Field>
```

## Styling

`CopyInput` has no hooks of its own. The input uses the shared input styles (see `getInputClass()` for the `--input-*` hooks), and the button is a `<Button>` that draws `CopyIcon`.


## Signatures

```ts
CopyInput({ name, title, value, ...props }: CopyInputProps): ReactElement
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `props` | `CopyInputProps` |  |
| `.name` | `string` | The `name=""` prop of the input. |
| `.title` | `string \| undefined` | What the value is, in lower case, for example "invite link". Names the input and the button ("Copy invite link") for screen readers, and starts the notice ("Invite link copied"). Optional. |
| `.value` | `string` | The text to show and copy. |

## Returns

| Type | Description |
| --- | --- |
| `ReactElement` | A `<Row>` with a read-only `<input>` and a copy `<Button>`. |
