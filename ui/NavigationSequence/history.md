# NavigationSequence.history()

- Kind: method
- Member of: `NavigationSequence`

Get the pages in a stack, root first.
- The floating stack (`null`) has no root, so it starts with its oldest page.
- A stack that was never opened, and every stack in a server render, is empty.

## Signatures

```ts
history(stack: AbsolutePath | null = this._state.stack): readonly AbsolutePath[]
```
