# ThroughDBProvider

- Kind: class
- Import: `import { ThroughDBProvider } from "shelving/db";`
- Extends: `DBProvider<I, T>`
- Implements: `Sourceable<DBProvider<I, T>>`

Database provider that passes every core operation straight through to a wrapped `source` provider.

- Base for the layered `Through*Provider` family (validation, caching, logging, change tracking); subclasses override individual methods to add behaviour and call `super` to delegate.
- Only the core operations delegate to `source` — derived reads (`DBProvider.requireItem()`, `DBProvider.getFirst()`, `DBProvider.requireFirst()`, `DBProvider.getJoinQuery()`, `DBProvider.getJoinItem()`) and two-step query writes are inherited from `DBProvider`, so they route through this provider's own overridden methods and wrapper behaviour applies to everything they do. Wrappers that don't need per-item behaviour override the query writes to pass through to `source` directly.
- Exposes `source` and implements `Sourceable`, so wrapped providers can be discovered with `getSource()` / `requireSource()`.

The identity pass-through base for wrapping providers. `ThroughDBProvider` takes a `source` provider and delegates every method to it. Extend it to intercept only the methods you care about — timing, metrics, access control — without reimplementing the rest.

`ValidationDBProvider`, `DebugDBProvider`, and `RecordingDBProvider` are all `ThroughDBProvider` subclasses.

## Usage

Override only the methods you need and call `super` to delegate the rest:

```ts
import { ThroughDBProvider } from "shelving/db";

class TimingDBProvider extends ThroughDBProvider {
	override async getItem(collection, id) {
		const t = performance.now();
		const result = await super.getItem(collection, id);
		console.log(`getItem took ${performance.now() - t}ms`);
		return result;
	}
}
```

## Query writes: passthrough vs two-step

A query write (`setQuery`, `updateQuery`, `deleteQuery`) can be implemented with one of two strategies:

- **Passthrough** — forward the query write to `source` in a single call, so the underlying engine executes it natively (e.g. one SQL `UPDATE … WHERE`). Wrapper behaviour applies to the operation, but not to the individual items it changes.
- **Two-step** — resolve the query to its matching items with `getQuery()`, then write each item through the wrapper's own `setItem()` / `updateItem()` / `deleteItem()`, so every implied write flows through the wrapper's overrides.

Two-step is the `DBProvider` default, and `ThroughDBProvider` deliberately inherits it rather than passing the query through — the same theory as `transact()` below: a wrapper's behaviour should apply to everything that happens through it. `RecordingDBProvider` relies on this to record exactly which items a query write changed. Wrappers that don't need per-item behaviour override the query writes back to passthrough (calling `source` directly) to keep the engine's native efficiency and atomicity — `ValidationDBProvider` (validates the query write's inputs up front) and `DebugDBProvider` (logs the operation the caller made) both do this.

`DBProvider.upsertItem()` works the same way: its default reads the item, then calls `updateItem()` or `setItem()`, and `ThroughDBProvider` inherits that, so `RecordingDBProvider` records the read and the write it chose. `ValidationDBProvider` and `DebugDBProvider` pass it through to `source`, so an engine's native upsert (SQL `INSERT … ON CONFLICT`, a Firestore precondition write) is kept.

The derived reads (`DBProvider.requireItem()`, `DBProvider.getFirst()`, `DBProvider.requireFirst()`) are inherited the same way, so they route through the wrapper's own `getItem()` / `getQuery()` — e.g. `requireItem()` through a `ValidationDBProvider` returns validated data. Joins do too, except that `ValidationDBProvider` passes the whole join to `source` and validates each list, so an engine's one-statement join is kept. Only the core operations delegate directly to `source`.

The per-item writes run concurrently (via `awaitValues()`, which settles every write before rejecting), so a two-step batch over a remote source costs one round-trip of latency rather than one per item — though the order the individual writes complete in (and appear in a `RecordingDBProvider` log) is not guaranteed within the batch. The resolve and the writes are separate steps, so a two-step query write is only atomic when it runs inside `transact()`.

## Transactions

`ThroughDBProvider.transact()` keeps the wrapper's behaviour inside the transaction: the callback receives a copy of the wrapping provider whose `source` is swapped for the source's transaction provider, so overridden methods (validation, timing, logging, etc.) still apply to every read and write in the callback. Subclasses get this for free — `TimingDBProvider` above times operations inside transactions without any extra code.

The copy is made by the `cloneWith()` method and shares the wrapper's prototype and state. Override `cloneWith()` if a subclass holds per-instance mutable state that must not be shared with transaction copies — `RecordingDBProvider` does this to give each transaction its own log, so only a committed transaction's operations are merged into the main `operations` log.


## Signatures

```ts
new ThroughDBProvider<I, T>(source: DBProvider<I, T>)
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `source` | `DBProvider<I, T>` |  |

## Returns

| Type | Description |
| --- | --- |
| `ThroughDBProvider<I, T>` |  |

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `source` | `DBProvider<I, T>` | The wrapped source provider that every operation is delegated to. Read only. |

## Methods

- [ThroughDBProvider.cloneWith()](ThroughDBProvider/cloneWith.md): Clone this provider with different source.
