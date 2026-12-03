# APICache.invalidateAll()

- Kind: method
- Member of: `APICache`

Invalidate all stores for an endpoint so the next read of any payload refetches.
- With no endpoint, it invalidates every store of every endpoint, for example for pull to refresh.

## Signatures

```ts
invalidateAll(endpoint?: Endpoint<PP, RR>): void
```
