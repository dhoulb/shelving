# NavigationEntryState

- Kind: interface
- Import: `import { NavigationEntryState } from "shelving/ui";`

State that `NavigationSequence` saves on each browser history entry.

## Signatures

```ts
{
	readonly stack: AbsolutePath | null;
	readonly ordinal: number;
	readonly scope?: string | undefined;
	readonly time?: number | undefined;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `stack` | `AbsolutePath \| null` | Root path of the stack this page is in, or `null` for a floating page. Read only. |
| `ordinal` | `number` | Position of this page in its stack, where `0` is the root. Read only. |
| `scope` | `string \| undefined` | Scope of the sequence that saved this entry (`NavigationSequence.scope`), or `undefined` for none. Read only. Optional. |
| `time` | `number \| undefined` | When this entry was last saved or last on screen, in ms since the epoch. Read only. Optional. |
