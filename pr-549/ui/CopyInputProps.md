# CopyInputProps

- Kind: interface
- Import: `import { CopyInputProps } from "shelving/ui";`
- Extends: `InputVariants`

Props for `CopyInput`, a read-only text input with a copy button.

## Signatures

```ts
{
	name: string;
	title?: string | undefined;
	value: string;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `name` | `string` | The `name=""` prop of the input. |
| `title` | `string \| undefined` | What the value is, in lower case, for example "invite link". Names the input and the button ("Copy invite link") for screen readers, and starts the notice ("Invite link copied"). Optional. |
| `value` | `string` | The text to show and copy. |
