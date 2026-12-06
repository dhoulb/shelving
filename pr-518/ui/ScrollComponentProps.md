# ScrollComponentProps

- Kind: interface
- Import: `import { ScrollComponentProps } from "shelving/ui";`
- Extends: `ChildProps`

Props for the `Scroll` component — children plus scroll-axis variants.

## Signatures

```ts
{
	main?: boolean | undefined;
	onPull?: (() => Promise<void> | void) | undefined;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `main` | `boolean \| undefined` | Mark the main scroll area of the page: the root (`<html>`) stops scrolling while it shows, and it scrolls to the top on `scrollToTop()`, or to the bottom on `scrollToBottom()` when `reverse` (defaults to `false`). Optional. |
| `onPull` | `(() => Promise<void> \| void) \| undefined` | Call this when a person pulls the box down from the top and lets go, for example to load the page again. A spinner shows until it settles, then a tick. Optional. |
