# EndpointCache.refreshWatched()

- Kind: method
- Member of: `EndpointCache`

Trigger a refetch on every store that something subscribes to now (`Store.watched`), for example the stores the page on screen shows.

## Signatures

```ts
refreshWatched(maxAge?: number): Promise<void>
```
