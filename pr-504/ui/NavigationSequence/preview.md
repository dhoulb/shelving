# NavigationSequence.preview()

- Kind: method
- Member of: `NavigationSequence`

Show the page behind (or ahead of) the current one, before the browser history moves. For example, a swipe shows the page below and scrubs its slide.
- `"back"` is the page before this one in the stack. `"forward"` is the page just left by going back, while it is in memory.
- It publishes the page with that `direction`, so React runs the slide. The URL does not change until `commit()`.
- Any other move ends the preview.

## Signatures

```ts
preview(direction: NavigationDirection): NavigationPreview | undefined
```
