# SQLProvider.reserve()

- Kind: method
- Member of: `SQLProvider`

Run a callback with a provider that sends every query on one database connection, e.g. to hold a session lock.

- The base implementation calls the callback with this provider. A provider with a pool of connections overrides it to reserve one connection, and releases it when the callback ends.

## Signatures

```ts
reserve(callback: (provider: this) => Promise<X>): Promise<X>
```
