# NavigationSequence.listen()

- Kind: method
- Member of: `NavigationSequence`

Start listening to the browser (back, forward and swipe).
- Saves the current stack and ordinal on the current history entry, if it has none (or has one from another scope).
- Starts the stacks again when the current entry was last on screen longer than `expires` ago, and again each time the app comes back into view after longer than that.
- `<Navigation>` calls it once, when it mounts.

## Signatures

```ts
listen(): () => void
```
