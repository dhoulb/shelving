# NavigationEntryState

- Kind: interface
- Import: `import { NavigationEntryState } from "shelving/ui";`

State that `NavigationSequence` saves in `history.state` on each browser history entry.
- Each entry holds every stack as it was at that entry. So wherever the browser lands, the entry says which pages are below it, and a reload brings every stack back.

## Signatures

```ts
{
	readonly stack: AbsolutePath | null;
	readonly stacks: { readonly [stack: string]: readonly AbsolutePath[] };
	readonly position: number;
	readonly below: boolean;
	readonly scope?: string | undefined;
	readonly time: number;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `stack` | `AbsolutePath \| null` | Root path of the stack this page is in, or `null` for a floating page. Read only. |
| `stacks` | `{ readonly [stack: string]: readonly AbsolutePath[] }` | Pages in each stack, root first, by the root path of the stack (`""` for the floating stack). - Each page is a path relative to the app root, with its `?query`. Its ordinal is its place in the array. - This page is the last one in its own stack. Read only. |
| `position` | `number` | Place of this entry in the browser history. A lower position is further back. Read only. |
| `below` | `boolean` | Is the entry just before this one the page below this one in its stack? Then a back button can go back in the browser history. Read only. |
| `scope` | `string \| undefined` | Scope of the sequence that saved this entry (`NavigationSequence.scope`), or `undefined` for none. Read only. Optional. |
| `time` | `number` | When this entry was last saved, in ms since the epoch. It is saved again each time the app is hidden or closed. Read only. |
