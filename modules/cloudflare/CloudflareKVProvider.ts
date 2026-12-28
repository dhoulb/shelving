import type { Collection } from "../db/collection/Collection.js";
import { DBProvider } from "../db/provider/DBProvider.js";
import { UnsupportedError } from "../error/UnsupportedError.js";
import type { Data } from "../util/data.js";
import { getItem, type Item, type Items, type ItemsSequence, type OptionalItem, type OptionalItemSequence } from "../util/item.js";
import type { Query } from "../util/query.js";
import { getRandomKey } from "../util/random.js";
import type { Updates } from "../util/update.js";
import type { KVNamespace } from "./types.js";

/**
 * Cloudflare Workers KV database provider.
 *
 * Items are stored as JSON values under keys formatted as `collection:id`.
 * The `KVNamespace` object is provided by the Cloudflare Workers runtime environment.
 *
 * ### Supported
 * - Single item operations: `getItem`, `setItem`, `addItem`, `updateItem`, `deleteItem`.
 * - ID generation: `addItem()` makes a random 20-character key with `getRandomKey()`.
 *
 * ### Not supported
 * - **Realtime subscriptions:** `getItemSequence()` and `getQuerySequence()` throw `UnsupportedError`.
 *   KV has no change feed or push notification mechanism.
 * - **Updates:** `updateItem()`, `upsertItem()` and `updateQuery()` throw `UnsupportedError`.
 * - **Collection queries:** `getQuery()`, `setQuery()`, `deleteQuery()`, and `countQuery()` are not supported.
 *   KV does not expose efficient filtering, sorting, or collection scans, so this provider avoids the old "read everything and filter in memory" behavior.
 *
 * ### Performance limitations
 * - **Single-key store only:** This provider is intentionally limited to direct key reads and writes.
 *   If you need collection queries, filtering, sorting, or bulk mutations, use a different backend.
 * - **Eventual consistency:** KV is eventually consistent, so reads may briefly return stale values shortly after writes.
 *
 * @see https://shelving.cc/cloudflare/CloudflareKVProvider
 */
export class CloudflareKVProvider<I extends string = string, T extends Data = Data> extends DBProvider<I, T> {
	private readonly _kv: KVNamespace;

	constructor(kv: KVNamespace) {
		super();
		this._kv = kv;
	}

	override async getItem<II extends I, TT extends T>({ name }: Collection<string, II, TT>, id: II): Promise<OptionalItem<II, TT>> {
		const data = (await this._kv.get(_getKey(name, id), { type: "json" })) as TT | null; // `as TT` needed: KV returns unknown from JSON parse.
		if (data) return getItem(id, data);
	}

	/** Not supported — KV has no change feed, so this throws `UnsupportedError`. */
	override getItemSequence<II extends I, TT extends T>(_collection: Collection<string, II, TT>, _id: II): OptionalItemSequence<II, TT> {
		throw new UnsupportedError("CloudflareKVProvider does not support realtime subscriptions");
	}

	/** Makes a random 20-character key for the new item with `getRandomKey()`. */
	override async addItem<II extends I, TT extends T>({ name }: Collection<string, II, TT>, data: TT): Promise<II> {
		const id = getRandomKey(20) as II; // `as II` needed: TypeScript can't narrow II from string return type.
		await this._kv.put(_getKey(name, id), JSON.stringify(data));
		return id;
	}

	override async setItem<II extends I, TT extends T>({ name }: Collection<string, II, TT>, id: II, data: TT): Promise<void> {
		await this._kv.put(_getKey(name, id), JSON.stringify(data));
	}

	/** Not supported — KV cannot apply partial updates, so this throws `UnsupportedError`. */
	override async updateItem<II extends I, TT extends T>(
		_collection: Collection<string, II, TT>,
		_id: II,
		_updates: Updates<Item<II, TT>>,
	): Promise<void> {
		throw new UnsupportedError("CloudflareKVProvider does not support updates to items");
	}

	override async upsertItem<II extends I, TT extends T>(
		_collection: Collection<string, II, TT>,
		_id: II,
		_updates: Updates<Item<II, TT>>,
		_data: TT,
	): Promise<void> {
		throw new UnsupportedError("CloudflareKVProvider does not support updates to items");
	}

	override async deleteItem<II extends I, TT extends T>({ name }: Collection<string, II, TT>, id: II): Promise<void> {
		await this._kv.delete(_getKey(name, id));
	}

	/** Not supported — KV cannot filter, sort, or scan collections, so this throws `UnsupportedError`. */
	override async getQuery<II extends I, TT extends T>(
		_collection: Collection<string, II, TT>,
		_query?: Query<Item<II, TT>>,
	): Promise<Items<II, TT>> {
		throw new UnsupportedError("CloudflareKVProvider does not support querying items");
	}

	/** Not supported — KV has no change feed, so this throws `UnsupportedError`. */
	override getQuerySequence<II extends I, TT extends T>(
		_collection: Collection<string, II, TT>,
		_query?: Query<Item<II, TT>>,
	): ItemsSequence<II, TT> {
		throw new UnsupportedError("CloudflareKVProvider does not support realtime subscriptions");
	}

	/** Not supported — KV cannot run collection queries, so this throws `UnsupportedError`. */
	override async setQuery<II extends I, TT extends T>(
		_collection: Collection<string, II, TT>,
		_query: Query<Item<II, TT>>,
		_data: TT,
	): Promise<void> {
		throw new UnsupportedError("CloudflareKVProvider does not support querying items");
	}

	/** Not supported — KV supports neither updates nor collection queries, so this throws `UnsupportedError`. */
	override async updateQuery<II extends I, TT extends T>(
		_collection: Collection<string, II, TT>,
		_query: Query<Item<II, TT>>,
		_updates: Updates<TT>,
	): Promise<void> {
		throw new UnsupportedError("CloudflareKVProvider does not support updates to items");
	}

	/** Not supported — KV cannot run collection queries, so this throws `UnsupportedError`. */
	override async deleteQuery<II extends I, TT extends T>(
		_collection: Collection<string, II, TT>,
		_query: Query<Item<II, TT>>,
	): Promise<void> {
		throw new UnsupportedError("CloudflareKVProvider does not support querying items");
	}
}

function _getKey(collection: string, id: string): string {
	// Percent-encode both parts so the `:` separator is unambiguous: without this, an `id` containing `:`
	// (e.g. collection `a` + id `b:c`) collides with a different collection/id pair (collection `a:b` + id `c`).
	// Plain identifiers (letters, digits, `-`, `_`, `.`) are left unchanged, so keys for typical names/UUIDs are stable.
	return `${encodeURIComponent(collection)}:${encodeURIComponent(id)}`;
}
