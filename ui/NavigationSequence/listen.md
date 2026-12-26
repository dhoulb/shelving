# NavigationSequence.listen()

- Kind: method
- Member of: `NavigationSequence`

Start listening to the browser (back, forward and swipe).
- Saves the state of the entry the app opened at.
- Starts each other tab again at its root when the entry was last saved longer than `expires` ago, and again each time the app comes back into view after longer than that.
- `<Navigation>` calls it once, when it mounts.

## Signatures

```ts
listen(): () => void
```
