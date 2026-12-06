# APICache.refreshWatched()

- Kind: method
- Member of: `APICache`

Trigger a refetch on every store of every endpoint that something subscribes to now (`Store.watched`).
- Use it for pull to refresh: it loads again what the page on screen shows, and nothing else.

## Signatures

```ts
refreshWatched(maxAge?: number): Promise<void>
```
