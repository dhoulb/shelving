# useScrollToEvents()

- Kind: function
- Import: `import { useScrollToEvents } from "shelving/ui";`

Scroll a box to its top (or its bottom, when `reverse`) each time `scrollToTop()` (or `scrollToBottom()`) is called.
- The listener is an effect, so a page hidden in a `<RouteCache>` stops listening until it shows again.

## Signatures

```ts
useScrollToEvents(ref: RefObject<HTMLElement | null>, listen = true, reverse = false): void
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `ref` | `RefObject<HTMLElement \| null>` | The box to scroll. |
| `listen` | `unknown` | Listen for the event (for example only for the main scroll area). Defaults to `true`. |
| `reverse` | `unknown` | Listen for `scrollToBottom()` and scroll to the bottom, instead of `scrollToTop()` and the top. Defaults to `false`. |
