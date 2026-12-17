# NavigationSequence.redirect()

- Kind: method
- Member of: `NavigationSequence`

Go to a new page in place of the current one: it slides forward, and the current history entry changes to the new URL.
- Use it after a form makes or deletes something, so back skips the form (for example `/squads/new` to the new squad).
- The new page takes the place of the old one in the stack, but mounts fresh, so `<RouteCache>` slides it in. Back goes to the page before the old one.
- Use `replace()` instead for the same page at another URL (a canonical URL, an in-page tab), so the page stays mounted.
- Without the Navigation API it is the same as `replace()`.

## Signatures

```ts
redirect(possible: PossibleURL): void
```
