# testDBJoins()

- Kind: function
- Import: `import { testDBJoins } from "shelving/test";`

Register tests that filter through joins on a provider, and check that it gives the same result as `MemoryDBProvider`.

## Signatures

```ts
testDBJoins(name: string, createProvider: () => PromiseLike<DBProvider<Identifier, Data>>): void
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `name` | `string` | Name for the provider, used in the test names. |
| `createProvider` | `() => PromiseLike<DBProvider<Identifier, Data>>` | Create (or return) the provider to test, with empty tables for `JOIN_COLLECTIONS`. |
