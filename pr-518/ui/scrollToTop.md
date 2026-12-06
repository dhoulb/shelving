# scrollToTop()

- Kind: function
- Import: `import { scrollToTop } from "shelving/ui";`

Scroll the page to the top.
- Scrolls the window, and sends an event that the visible `<Scroll main>` box listens for.
- A `<Scroll main reverse>` box (for example a chat) ignores it, and listens for `scrollToBottom()` instead.
- Use it for a tap on the status bar, or a tap on the current tab.

## Signatures

```ts
scrollToTop(): void
```

## Examples

```ts
window.addEventListener("statusTap", scrollToTop);
```
