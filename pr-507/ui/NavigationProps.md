# NavigationProps

- Kind: interface
- Import: `import { NavigationProps } from "shelving/ui";`
- Extends: `PossibleMeta`

Props for `<Navigation>`: the initial `Meta` (url, root and stack), the `stacks`, and optional `children`.

## Signatures

```ts
{
	readonly stacks?: readonly AbsolutePath[] | undefined;
	readonly stack?: AbsolutePath | null | undefined;
	readonly scope?: string | undefined;
	readonly expires?: number | undefined;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `stacks` | `readonly AbsolutePath[] \| undefined` | Root path of each stack, in tab order, for an app with a tab bar (for example `["/home", "/discover", "/profile"]`). - Each stack keeps its own pages, so each tab remembers where you left it, and a back button goes back within its tab. - A page outside these stacks is floating: its stack is `null`, and no tab is selected. - With no stacks, every page floats. Read only. Optional. |
| `stack` | `AbsolutePath \| null \| undefined` | Stack of the page the app opens at (for example `"/home"`), like `url` and `root`. - Read from this prop, else from the surrounding `<Meta>`, else `null` (floating). - Used only when the opening history entry has no saved stack. A reload keeps the stack it had. Read only. Optional. |
| `scope` | `string \| undefined` | Scope saved on each history entry (`NavigationSequence.scope`), for example the signed-in account's id, or `undefined` for none. - Required with `stacks`, so an app with tabs cannot forget it. - The stacks use only the state saved with the same scope. So after a log out, or a log in as another account, each tab starts again at its root, and never opens a page the old account saw. - The browser keeps its history, so its own back button can still go to an older entry. Read only. Optional. |
| `expires` | `number \| undefined` | How long the app can be away (hidden or closed), in ms, before each other tab starts again at its root (`NavigationSequence.expires`). Read only. Defaults to `HOUR`. |
