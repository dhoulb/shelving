# ScrollComponentProps

- Kind: interface
- Import: `import { ScrollComponentProps } from "shelving/ui";`
- Extends: `ChildProps`

Props for the `Scroll` component — children plus scroll-axis variants.

## Signatures

```ts
{
	main?: boolean | undefined;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `main` | `boolean \| undefined` | Mark the main scroll area of the page: it scrolls to the top on `scrollToTop()`, or to the bottom on `scrollToBottom()` when `reverse` (defaults to `false`). Optional. |
