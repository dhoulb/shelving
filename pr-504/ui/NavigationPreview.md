# NavigationPreview

- Kind: interface
- Import: `import { NavigationPreview } from "shelving/ui";`

A page shown before the browser history moves to it, from `NavigationSequence.preview()`. End it with `commit()` or `cancel()`.

## Signatures

```ts
{
	readonly commit: () => void;
	readonly cancel: () => Promise<void>;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `commit` | `() => void` | Move the browser history to the page shown. Read only. |
| `cancel` | `() => Promise<void>` | Show the page from before the preview again. The promise resolves when `<Navigation>` has committed it. Read only. |
