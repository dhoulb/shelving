# scrollToBottom()

- Kind: function
- Import: `import { scrollToBottom } from "shelving/ui";`

Scroll the page to the bottom.
- Sends an event that the visible `<Scroll main reverse>` box (for example a chat) listens for.
- Use it for a "go to the end" button in a chat.

## Signatures

```ts
scrollToBottom(): void
```

## Examples

```ts
<Button onClick={scrollToBottom}>Newest</Button>
```
