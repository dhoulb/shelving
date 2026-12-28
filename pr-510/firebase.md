# shelving/firebase

- Kind: module
- Import: `import { … } from "shelving/firebase";`

`FirestoreProvider` — a Cloud Firestore `DBProvider` that talks directly to the [Firestore REST API](https://docs.cloud.google.com/firestore/docs/reference/rest) using `fetch`.

- **Zero dependencies.** No `firebase` or `@google-cloud/firestore` SDK, no gRPC — it runs anywhere `fetch` runs: Node.js, Bun, Cloudflare Workers, Deno, and other edge runtimes.
- **Transactions.** `DBProvider.transact()` is fully supported: reads (including queries and counts) see one consistent snapshot, writes buffer and commit atomically, and contended commits retry automatically.
- **Joins work, but slowly.** `DBProvider.getJoinQuery()` and `DBProvider.getJoinItem()` run, because Firestore uses the base version in `DBProvider`. But Firestore has no joins, so every join is extra reads, and a filter through a join can read a whole collection (see below).
- **No realtime.** `DBProvider.getItemSequence()` and `DBProvider.getQuerySequence()` throw `UnsupportedError` — the `:listen` endpoint needs a streaming session the plain REST API can't provide.

## Usage

```ts
import { FirestoreProvider } from "shelving/firebase";

const provider = new FirestoreProvider({
	project: "my-project",
	token: () => auth.getAccessToken(), // e.g. from `google-auth-library`
});

const id = await provider.addItem(POSTS, { title: "Hello", body: "First post.", published: false });

await provider.transact(async db => {
	const post = await db.requireItem(POSTS, id);
	await db.updateItem(POSTS, id, { published: true, "+=views": 1 });
});
```

### Options

- `project` — Google Cloud project id (required).
- `database` — Firestore database id (defaults to `"(default)"`).
- `token` — callback returning an OAuth2 access token for each request. Use `google-auth-library`, or any code that can mint a token for the `https://www.googleapis.com/auth/datastore` scope. Omit for the emulator.
- `host` — base URL of the Firestore API (defaults to `https://firestore.googleapis.com`). Point it at the emulator in tests.
- `fetch` — custom fetch implementation (defaults to the global `fetch`).

### With the Firestore emulator

```ts
const provider = new FirestoreProvider({
	project: "demo-project",
	host: `http://${process.env.FIRESTORE_EMULATOR_HOST}`,
});
```

## Index config from code

`getFirestoreIndexes()` makes Firestore's index config from the same collections and indexes that a `DBMigrator` reads: `CollectionOptions.indexes`, `CollectionOptions.unindexed`, and `INDEX()`. It returns plain data, so a script can save it as JSON for Terraform or another deploy tool.

```ts
import { getFirestoreIndexes } from "shelving/firebase";

const { indexes, fields } = getFirestoreIndexes(USERS, POSTS, SEARCH, ...INDEXES);
await Bun.write("infra/firestore-indexes.json", JSON.stringify(indexes, null, "\t"));
await Bun.write("infra/firestore-fields.json", JSON.stringify(fields, null, "\t"));
```

- Each index is `{ name, why, collection, fields }`. Each field is `{ field, order: "ASCENDING" | "DESCENDING" }`, `{ field, array: "CONTAINS" }` (from a `"key[]"` key) or `{ field, vector: size }` (from a `VectorSchema` prop). The `id` key is `__name__`, and a nested key is a dotted path.
- Firestore makes a single-field index for each field on its own, so an index with one key is left out. An index on a vector is always kept.
- Firestore adds `__name__` before a vector field, so the config lists it too. Then a plan does not want to replace the index each time.
- `fields` lists the fields with their single-field indexes turned off, as `{ collection, field, why }`, which makes writes cheaper. Every query has a declared index (see `ConstraintsDBProvider`), so a prop that no declared index reads needs none. The list has each key in `CollectionOptions.unindexed`, each prop in no declared index that is costly to index (an array, a dictionary, a data object, a vector, or a string with no `max` or a `max` over 500), and every prop of a table with no declared index.
- It throws `UnsupportedError` for an index that Firestore can not make: a unique index, two `key[]` keys, two vectors, a vector that is not the last key or has a direction, or a vector bigger than 2048.
- Firestore has no foreign keys. A `FOREIGN()` prop is a link only: check it in tests with `ConstraintsDBProvider`, and delete the rows that point at a deleted item in code.
- Use `ConstraintsDBProvider` from `shelving/db` in tests, to check that each query has an index before you deploy.

## Behaviour notes

- **Ids**: `DBProvider.addItem()` generates a random 20-character id client-side and commits with an `exists: false` precondition, so it fails rather than overwriting on the (vanishingly unlikely) collision.
- **Updates**: `DBProvider.updateItem()` uses an update mask plus field transforms — `+=` maps to `increment`, `+[]` to `appendMissingElements`, `-[]` to `removeAllFromArray` — and fails if the item does not exist.
- **Upserts**: `DBProvider.upsertItem()` reads nothing. It sends the update with an `exists: true` precondition, creates the document with `exists: false` when it is missing, and sends the update again if another writer created it first. So an upsert of an existing document is one write. Inside `transact()` it reads first, because writes only fail at commit.
- **Query writes**: `setQuery()` / `updateQuery()` / `deleteQuery()` read the matching document names (a `__name__`-only query) then commit writes in batches of 500.
- **Values**: safe integers store as Firestore integers, other finite numbers as doubles; integers beyond `Number.MAX_SAFE_INTEGER` lose precision when read back. Foreign types written by other clients (timestamps, references, bytes) read back as their string form. Data read from Firestore is unvalidated — wrap the provider in `ValidationDBProvider` to guarantee types.
- **Vectors**: a `Float32Array` (`VectorArray`) stores as a Firestore vector, with every number as a double, and reads back as a `Float32Array`. A `key~` query sends `findNearest` with `DOT_PRODUCT` distance and the query `$limit`. Firestore needs a vector index on the prop, plus any equality filter used with it.
- **Joins**: Firestore has no joins, so `DBProvider.getJoinQuery()` and `DBProvider.getJoinItem()` use the base version in `DBProvider`, which is correct but very slow and costly here:
  - Each join is one more round trip, and reads its items 30 ids at a time (the most that one `in` filter allows). Every item read is a billed read.
  - A filter through a join (e.g. `"user.status": "active"`) reads **every** item that matches the base filters, with no `$limit`, then filters and limits them in code. On a big collection that is thousands of billed reads for one page of results.
  - So use joins with no filters only, on small result sets. For a filter through a join, keep a copy of the field on the item instead (e.g. an `attempt.squads` array), and query that. Give `getDBLintPlugin(COLLECTIONS, { joinFilters: false })` so the lint rule reports each filter through a join (see the [Joins guide](https://shelving.cc/guides/joins)).
- **Transactions**: retried up to 5 times with jittered exponential backoff on contention (`ABORTED`), so `transact()` callbacks must have no side effects other than through their provider. Firestore limits a transaction to 270 seconds with a 60-second idle timeout.

## Testing

Unit tests (value codec and request protocol) run offline in the normal test suite. The universal `DBProvider` contract suite runs against the real Firestore emulator via its own command (excluded from `bun run test`; run in CI on every PR and release):

```sh
bun run firebase
```

This wraps `bun test ./modules/firebase` in `firebase emulators:exec`, which starts the emulator (requires Java 21+), sets `FIRESTORE_EMULATOR_HOST`, and shuts it down afterwards. Without that env var the emulator-backed tests don't register, so the offline suite stays green.

`firebase.json` pins the emulator to `127.0.0.1` (not `localhost`, whose IPv6-first resolution depends on client fallback behaviour) and to port `8981` rather than the default `8080`. The port matters on macOS: when Screen Time's "Web content" filtering is enabled, Apple's `webfilterproxyd` transparently proxies loopback connections on well-known HTTP ports (including `8080`). The emulator's REST front-end opens an internal loopback connection back to its own port for every data request; the filter captures that connection and cannot relay it, so every read and write hangs forever (or resets, e.g. the historical `ECONNRESET` from `fetch` on `localhost:8080`). Ports outside the filter's watch list, like `8981`, are untouched.


## Functions

- [getFirestoreIndexes()](firebase/getFirestoreIndexes.md): Get the Firestore index config for a set of collections and indexes, as plain data you can save as JSON (e.g. for Terraform).
- [toFirestoreValue()](firebase/toFirestoreValue.md): Convert a data value to its Firestore REST API JSON representation.
- [toFirestoreVector()](firebase/toFirestoreVector.md): Convert a VectorArray to a Firestore vector value, for a vector field or a findNearest query.
- [toFirestoreFields()](firebase/toFirestoreFields.md): Convert a data object to Firestore REST API document fields.
- [toDataValue()](firebase/toDataValue.md): Convert a Firestore REST API JSON value back to a data value.
- [toData()](firebase/toData.md): Convert Firestore REST API document fields back to a data object.

## Classes

- [FirestoreProvider](firebase/FirestoreProvider.md): Cloud Firestore database provider that talks to the Firestore REST API using fetch, implementing the DBProvider abstraction.

## Interfaces

- [FirestoreProviderOptions](firebase/FirestoreProviderOptions.md): Options for FirestoreProvider.
- [FirestoreIndex](firebase/FirestoreIndex.md): Firestore composite index, as getFirestoreIndexes() returns it.
- [FirestoreExemption](firebase/FirestoreExemption.md): Firestore field with its single-field indexes turned off, as getFirestoreIndexes() returns it.
- [FirestoreIndexConfig](firebase/FirestoreIndexConfig.md): Firestore index config, as getFirestoreIndexes() returns it.

## Types

- [FirestoreIndexField](firebase/FirestoreIndexField.md): One field of a Firestore composite index, as getFirestoreIndexes() returns it.
- [FirestoreValue](firebase/FirestoreValue.md): JSON representation of a single value in the Firestore REST API.
- [FirestoreFields](firebase/FirestoreFields.md): JSON representation of the fields of a Firestore document in the Firestore REST API.
