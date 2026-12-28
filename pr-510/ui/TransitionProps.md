# TransitionProps

- Kind: interface
- Import: `import { TransitionProps } from "shelving/ui";`
- Extends: `ChildProps`

React props for `<Transition>` component.

## Signatures

```ts
{
	name?: string | undefined;
	default?: string | undefined;
	forward?: string | undefined;
	back?: string | undefined;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `name` | `string \| undefined` | Name of a part that two pages share, so it stays still while the pages slide (for example `"app-layout-nav"` for the tab bar). - Both pages have a part with this name: the old part turns into the new one in place, above the sliding pages. - Only one page has it: it is part of its page, and slides with it. - With a name and no classes, it animates nothing of its own. - Each name must be unique on one page. Optional. |
| `default` | `string \| undefined` | The default CSS class. Optional. |
| `forward` | `string \| undefined` | The CSS class to apply when the transition is moving forward. Optional. |
| `back` | `string \| undefined` | The CSS class to apply when the transition is moving backward. Optional. |
