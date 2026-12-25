import { NumberSchema } from "../../schema/NumberSchema.js";
import { DeferredSequence } from "../../sequence/DeferredSequence.js";
import { requireArray } from "../../util/array.js";
import type { Data } from "../../util/data.js";
import { awaitDispose } from "../../util/dispose.js";
import { isArrayEqual } from "../../util/equal.js";
import type { Identifier, Item, Items, ItemsSequence, OptionalItem, OptionalItemSequence } from "../../util/item.js";
import { getItem } from "../../util/item.js";
import { countItems } from "../../util/iterate.js";
import type { Query } from "../../util/query.js";
import { getQueryKey, queryItems, queryWritableItems } from "../../util/query.js";
import { getRandom, getRandomKey } from "../../util/random.js";
import { getSource } from "../../util/source.js";
import type { Updates } from "../../util/update.js";
import { updateData } from "../../util/update.js";
import type { Collection } from "../collection/Collection.js";
import { DBProvider } from "./DBProvider.js";
import { RecordingDBProvider } from "./RecordingDBProvider.js";

/**
 * Synchronous in-memory database provider, storing each collection in a `MemoryTable`.
 *
 * - Extremely fast (ideal as the client database that `HydratingAPIProvider` fills), but does not persist data after the process or browser window closes.
 * - Identity-preserving: `getItem()` etc. return the exact same object instance that was passed into `setItem()`.
 * - Supports live subscriptions, so it can back `ItemStore` / `QueryStore` reads.
 * - Supports transactions: `transact()` runs the callback against a snapshot clone, records its operations with `RecordingDBProvider`, and replays the recorded writes onto this provider on success — sequences and nested transactions work inside the callback, scoped to the transaction.
 *
 * @see https://shelving.cc/db/MemoryDBProvider
 */
export class MemoryDBProvider<I extends Identifier = Identifier, T extends Data = Data> extends DBProvider<I, T> {
	/** List of tables in `{ name: MemoryTable }` format. */
	protected _tables: { [K in string]?: MemoryTable<I, T> } = {};

	/**
	 * Get (or lazily create) the `MemoryTable` backing a collection.
	 *
	 * @param collection Collection to get the table for.
	 * @example provider.getTable(users) // MemoryTable
	 * @see https://shelving.cc/db/MemoryDBProvider/getTable
	 */
	getTable<II extends I, TT extends T>(collection: Collection<string, II, TT>): MemoryTable<II, TT> {
		return ((this._tables[collection.name] as MemoryTable<II, TT>) ||= this.createTable(collection));
	}

	/**
	 * Create a new `MemoryTable` for a collection (without registering it — use `getTable()` for that).
	 * - Override point for subclasses that back collections with a specialised table, e.g. `StorageDBProvider`.
	 *
	 * @param collection Collection to create a table for.
	 * @example provider.createTable(users) // MemoryTable
	 * @see https://shelving.cc/db/MemoryDBProvider/createTable
	 */
	createTable<II extends I, TT extends T>(collection: Collection<string, II, TT>): MemoryTable<II, TT> {
		return new MemoryTable<II, TT>(collection);
	}

	override async getItem<II extends I, TT extends T>(collection: Collection<string, II, TT>, id: II): Promise<OptionalItem<II, TT>> {
		return this.getTable(collection).getItem(id);
	}

	override async *getItemSequence<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		id: II,
	): OptionalItemSequence<II, TT> {
		yield* this.getTable(collection).getItemSequence(id);
	}

	override async addItem<II extends I, TT extends T>(collection: Collection<string, II, TT>, data: TT): Promise<II> {
		return this.getTable(collection).addItem(data);
	}

	override async setItem<II extends I, TT extends T>(collection: Collection<string, II, TT>, id: II, data: TT): Promise<void> {
		this.getTable(collection).setItem(id, data);
	}

	override async updateItem<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		id: II,
		updates: Updates<Item<II, TT>>,
	): Promise<void> {
		this.getTable(collection).updateItem(id, updates);
	}

	override async upsertItem<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		id: II,
		updates: Updates<Item<II, TT>>,
		data: TT,
	): Promise<void> {
		this.getTable(collection).upsertItem(id, updates, data);
	}

	override async deleteItem<II extends I, TT extends T>(collection: Collection<string, II, TT>, id: II): Promise<void> {
		this.getTable(collection).deleteItem(id);
	}

	override async countQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query?: Query<Item<II, TT>>,
	): Promise<number> {
		return this.getTable(collection).countQuery(query);
	}

	override async getQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query?: Query<Item<II, TT>>,
	): Promise<Items<II, TT>> {
		return this.getTable(collection).getQuery(query);
	}

	override async *getQuerySequence<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query?: Query<Item<II, TT>>,
	): ItemsSequence<II, TT> {
		return yield* this.getTable(collection).getQuerySequence(query);
	}

	override async setQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query: Query<Item<II, TT>>,
		data: TT,
	): Promise<void> {
		this.getTable(collection).setQuery(query, data);
	}

	override async updateQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query: Query<Item<II, TT>>,
		updates: Updates<TT>,
	): Promise<void> {
		this.getTable(collection).updateQuery(query, updates);
	}

	override async deleteQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query: Query<Item<II, TT>>,
	): Promise<void> {
		this.getTable(collection).deleteQuery(query);
	}

	/**
	 * Set (insert or overwrite) several whole items in a collection at once.
	 *
	 * @param collection Collection to write to.
	 * @param items Items (each with its own id) to store.
	 * @example provider.setItems(users, [{ id: 123, name: "Dave" }]);
	 * @see https://shelving.cc/db/MemoryDBProvider/setItems
	 */
	setItems<II extends I, TT extends T>(collection: Collection<string, II, TT>, items: Items<II, TT>): void {
		this.getTable(collection).setItems(items);
	}

	/**
	 * Clone this provider into a new plain `MemoryDBProvider` containing the same items.
	 *
	 * - Shallow: new tables and maps sharing the same (immutable) item instances, so cloning is cheap and unchanged items keep their identity.
	 * - The clone is always a plain `MemoryDBProvider` with plain `MemoryTable`s, even when called on a subclass — writes to the clone only touch its own memory, never a subclass's backing store (e.g. `StorageDBProvider` persistence).
	 *
	 * @example provider.clone() // MemoryDBProvider
	 * @see https://shelving.cc/db/MemoryDBProvider/clone
	 */
	clone(): MemoryDBProvider<I, T> {
		const clone = new MemoryDBProvider<I, T>();
		for (const [name, table] of Object.entries(this._tables)) if (table) clone._tables[name] = table.clone();
		return clone;
	}

	/**
	 * Runs the callback against a shallow clone of this provider, recording its operations with `RecordingDBProvider`, then replays the recorded writes onto this provider when the callback resolves.
	 * - If the callback throws, the clone and its recorded operations are discarded and nothing is committed.
	 * - Reads inside the callback see a snapshot from when the transaction began, plus the transaction's own writes. Realtime sequences and nested `transact()` also work inside the callback, scoped to the transaction — portable code must not rely on any of this (see `DBProvider.transact()`).
	 * - The clone is disposed when the transaction completes or fails, ending any sequences opened inside the callback.
	 * - Writes made to this provider while the callback is running are kept — the recorded writes replay on top in order (updates apply as deltas, sets and deletes overwrite), with no conflict detection; overlapping transactions replay in completion order (last write wins per item).
	 * - Query writes resolve two-step against the clone, so they commit to exactly the items they matched inside the transaction, even if concurrent writes changed which items match.
	 */
	override async transact<X>(callback: (provider: DBProvider<I, T>) => Promise<X>): Promise<X> {
		const clone = this.clone();
		try {
			const transaction = new RecordingDBProvider<I, T>(clone);
			const result = await callback(transaction);
			await transaction.replayWrites(this); // Commit the recorded writes.
			return result;
		} finally {
			await clone[Symbol.asyncDispose](); // End any sequences opened inside the callback.
		}
	}

	// Implement `AsyncDisposable`
	override async [Symbol.asyncDispose](): Promise<void> {
		await awaitDispose(
			...Object.values(this._tables), // Dispose all tables.
			super[Symbol.asyncDispose](), // Chain.
		);
	}
}

/**
 * In-memory table holding the items of a single collection for a `MemoryDBProvider`.
 *
 * - Keys items by id in a `Map`, preserving the exact object instance passed in.
 * - An internal `DeferredSequence` resolves on every change, powering the live `*Sequence` subscriptions.
 *
 * @example
 *  const table = provider.getTable(users);
 *  table.setItem(123, { name: "Dave" });
 *
 * @see https://shelving.cc/db/MemoryTable
 */
export class MemoryTable<I extends Identifier, T extends Data> implements AsyncDisposable {
	/** Actual data in this table. */
	protected readonly _data: Map<I, Item<I, T>>;

	/** Time each item was last set or deleted. */
	protected readonly _times = new Map<I, number>();

	/** Time each query (by `getQueryKey(query)`) was last marked as loaded. */
	protected readonly _queryTimes = new Map<string, number>();

	/** Deferred sequence that resolves on every change to this table — `false` for a change, or `true` once when the table is disposed and its sequences should end. */
	protected readonly _next = new DeferredSequence<boolean>();

	/**
	 * Collection this table stores the items of.
	 *
	 * @see https://shelving.cc/db/MemoryTable/collection
	 */
	readonly collection: Collection<string, I, T>;

	/** @param items Optional initial `[id, item]` entries to seed the table with. */
	constructor(collection: Collection<string, I, T>, items?: Iterable<readonly [I, Item<I, T>]>) {
		this.collection = collection;
		this._data = new Map(items);
	}

	/**
	 * Get an item by its id, or `undefined` if it doesn't exist.
	 *
	 * @param id Identifier of the item to get.
	 * @returns The item, or `undefined` if no item exists with that id.
	 * @example table.getItem(123) // Item or undefined.
	 * @see https://shelving.cc/db/MemoryTable/getItem
	 */
	getItem(id: I): OptionalItem<I, T> {
		return this._data.get(id);
	}

	/**
	 * Subscribe to all changes for this item key.
	 * - Emits the current item immediately, including `undefined` when absent.
	 * - Wakes on every table change, but only yields when this item's value actually changed.
	 *
	 * @param id Identifier of the item to subscribe to.
	 * @returns Async sequence yielding the item (or `undefined`) on every change.
	 * @example for await (const item of table.getItemSequence(123)) console.log(item);
	 * @see https://shelving.cc/db/MemoryTable/getItemSequence
	 */
	async *getItemSequence(id: I): AsyncIterable<OptionalItem<I, T>> {
		let lastValue = this.getItem(id);
		let lastLoaded = this._times.has(id);
		yield lastValue;
		while (true) {
			const done = await this._next;
			if (done) return;
			const nextValue = this.getItem(id);
			const nextLoaded = this._times.has(id);
			if (nextValue !== lastValue || nextLoaded !== lastLoaded) {
				yield nextValue;
				lastValue = nextValue;
				lastLoaded = nextLoaded;
			}
		}
	}

	/**
	 * Get the time an item was last set or deleted in this table, or `undefined` if it never was.
	 * - An item from a `HydratingAPIProvider` read has the time the request was sent.
	 * - Use it to tell an item that does not exist (a time and no item) from an item that has not loaded yet (no time).
	 *
	 * @param id Identifier of the item.
	 * @returns The time in milliseconds, or `undefined` if the item was never set or deleted.
	 * @example table.getItemTime(123) // 1700000000000
	 * @see https://shelving.cc/db/MemoryTable/getItemTime
	 */
	getItemTime(id: I): number | undefined {
		return this._times.get(id);
	}

	/**
	 * Generate a unique id for a new item in this table.
	 * - Uses a random integer in the range of the id schema for number ids (a `NumberSchema` source), otherwise a random 20-character key from `getRandomKey()`. It makes a new id until no item uses it.
	 *
	 * @returns An id that no existing item in this table uses.
	 * @example table.generateUniqueID() // "x3k9m2p4q8r7t6v5w1z0" (or a random integer)
	 * @see https://shelving.cc/db/MemoryTable/generateUniqueID
	 */
	generateUniqueID(): I {
		const num = getSource(NumberSchema, this.collection.id);
		const gen = (
			num ? () => getRandom(Math.max(num.min, Number.MIN_SAFE_INTEGER), Math.min(num.max, Number.MAX_SAFE_INTEGER)) : () => getRandomKey(20)
		) as () => I; // `as` needed: TypeScript can't narrow I from the schema check.
		let id = gen();
		while (this._data.has(id)) id = gen(); // Regenerate ID until unique.
		return id;
	}

	/**
	 * Add a new item with a freshly generated unique id.
	 *
	 * @param data Data for the new item.
	 * @returns The generated identifier for the new item.
	 * @example table.addItem({ name: "Dave" }) // 123
	 * @see https://shelving.cc/db/MemoryTable/addItem
	 */
	addItem(data: T): I {
		const id = this.generateUniqueID();
		this.setItem(id, data);
		return id;
	}

	/**
	 * Set (insert or overwrite) an item by its id.
	 * - Sets the item's time (see `getItemTime()`).
	 * - Only resolves `next` when the stored instance actually changes, or the item had no time.
	 *
	 * @param id Identifier of the item to set.
	 * @param data Full item, or data to combine with `id` into an item.
	 * @param time The time the data is from, in milliseconds.
	 * @example table.setItem(123, { name: "Dave" });
	 * @see https://shelving.cc/db/MemoryTable/setItem
	 */
	setItem(id: I, data: Item<I, T> | T, time: number = Date.now()): void {
		const item = getItem(id, data);
		const loaded = this._times.has(id);
		this._times.set(id, time);
		if (this._data.get(id) !== item) {
			this._data.set(id, item);
			this._next.resolve(false);
		} else if (!loaded) this._next.resolve(false);
	}

	/**
	 * Mirror an async sequence of item values into this table, passing each value through.
	 * - Sets the item when a value arrives, or deletes it when the value is `undefined`.
	 *
	 * @param id Identifier of the item the sequence applies to.
	 * @param sequence Source sequence of item values (or `undefined`) to mirror.
	 * @returns Async sequence yielding each value after it has been mirrored.
	 * @example for await (const item of table.setItemSequence(123, source)) console.log(item);
	 * @see https://shelving.cc/db/MemoryTable/setItemSequence
	 */
	async *setItemSequence(id: I, sequence: AsyncIterable<OptionalItem<I, T>>): AsyncIterable<OptionalItem<I, T>> {
		for await (const item of sequence) {
			item ? this.setItem(id, item) : this.deleteItem(id);
			yield item;
		}
	}

	/**
	 * Apply partial updates to an existing item by its id.
	 * - Does nothing if no item exists with that id.
	 *
	 * @param id Identifier of the item to update.
	 * @param updates Updates to apply to the item.
	 * @example table.updateItem(123, { name: "Dave" });
	 * @see https://shelving.cc/db/MemoryTable/updateItem
	 */
	updateItem(id: I, updates: Updates<Item<I, T>>): void {
		const oldItem = this._data.get(id);
		if (!oldItem) return;
		this.setItem(id, updateData(oldItem, updates));
	}

	/**
	 * Apply partial updates to an item by its id, or create it from `data` with the updates applied when it is missing.
	 *
	 * @param id Identifier of the item to update or create.
	 * @param updates Updates to apply to the item.
	 * @param data Full data for the item when it is missing (before `updates` are applied).
	 * @example table.upsertItem(123, { "+=count": 1 }, { count: 0 });
	 * @see https://shelving.cc/db/MemoryTable/upsertItem
	 */
	upsertItem(id: I, updates: Updates<Item<I, T>>, data: T): void {
		const oldItem = this._data.get(id);
		this.setItem(id, oldItem ? updateData(oldItem, updates) : updateData(data, updates as Updates<T>));
	}

	/**
	 * Delete an item by its id.
	 * - Sets the item's time (see `getItemTime()`), even when the item does not exist, so the table knows the item is missing.
	 * - Only resolves `next` when an item was actually removed, or the item had no time.
	 *
	 * @param id Identifier of the item to delete.
	 * @param time The time the item was known to be missing, in milliseconds.
	 * @example table.deleteItem(123);
	 * @see https://shelving.cc/db/MemoryTable/deleteItem
	 */
	deleteItem(id: I, time: number = Date.now()): void {
		const loaded = this._times.has(id);
		this._times.set(id, time);
		if (this._data.has(id)) {
			this._data.delete(id);
			this._next.resolve(false);
		} else if (!loaded) this._next.resolve(false);
	}

	/**
	 * Invalidate an item, so the table no longer knows anything about it.
	 * - Removes the item and its time (see `getItemTime()`), so the item counts as not loaded, not as missing.
	 * - Use it when the item may be out of date, but you do not know it was deleted, e.g. a fresh query result no longer contains it. Stores that read the item go back to loading, so the app loads it again.
	 * - Only resolves `next` when the table had the item or a time for it.
	 *
	 * @param id Identifier of the item to invalidate.
	 * @example table.invalidateItem(123);
	 * @see https://shelving.cc/db/MemoryTable/invalidateItem
	 */
	invalidateItem(id: I): void {
		const removed = this._data.delete(id);
		const forgotten = this._times.delete(id);
		if (removed || forgotten) this._next.resolve(false);
	}

	/**
	 * Count the items in this table matching an optional query.
	 *
	 * @param query Query to filter the counted items (counts all items when omitted).
	 * @returns The number of matching items.
	 * @example table.countQuery({ age: 40 }) // 7
	 * @see https://shelving.cc/db/MemoryTable/countQuery
	 */
	countQuery(query?: Query<Item<I, T>>): number {
		return query ? countItems(queryItems(this._data.values(), query)) : this._data.size;
	}

	/**
	 * Get the items in this table matching an optional query.
	 *
	 * @param query Query to filter, sort, and limit the items (returns all items when omitted).
	 * @returns An array of matching items.
	 * @example table.getQuery({ age: 40, $order: "name" }) // Items.
	 * @see https://shelving.cc/db/MemoryTable/getQuery
	 */
	getQuery(query?: Query<Item<I, T>>): Items<I, T> {
		return requireArray(query ? queryItems(this._data.values(), query) : this._data.values());
	}

	/**
	 * Subscribe to the live result of a query.
	 * - Emits the current query result immediately, even if empty.
	 * - Wakes on every table change, but only yields when the computed query result changed, or the query was first marked as loaded (see `getQueryTime()`).
	 *
	 * @param query Query to filter, sort, and limit the items.
	 * @returns Async sequence yielding the matching items on every change.
	 * @example for await (const items of table.getQuerySequence({ age: 40 })) console.log(items);
	 * @see https://shelving.cc/db/MemoryTable/getQuerySequence
	 */
	async *getQuerySequence(query?: Query<Item<I, T>>): AsyncIterable<Items<I, T>> {
		const key = getQueryKey(query);
		let lastItems = this.getQuery(query);
		let lastLoaded = this._queryTimes.has(key);
		yield lastItems;
		while (true) {
			const done = await this._next;
			if (done) return;
			const nextItems = this.getQuery(query);
			const nextLoaded = this._queryTimes.has(key);
			if (!isArrayEqual(lastItems, nextItems) || nextLoaded !== lastLoaded) {
				yield nextItems;
				lastItems = nextItems;
				lastLoaded = nextLoaded;
			}
		}
	}

	/**
	 * Get the time a query was last marked as loaded in this table, or `undefined` if it never was.
	 * - Use it to tell a query with no items (a time and no items) from a query that has not loaded yet (no time).
	 * - Queries match by `getQueryKey()`, so key order does not matter, but `{ a: 1 }` does not cover `{ a: 1, b: 2 }`.
	 *
	 * @param query The query, including its `$order` and `$limit`.
	 * @returns The time in milliseconds, or `undefined` if the query was never marked as loaded.
	 * @example table.getQueryTime({ user: "dave", $limit: 20 }) // 1700000000000
	 * @see https://shelving.cc/db/MemoryTable/getQueryTime
	 */
	getQueryTime(query?: Query<Item<I, T>>): number | undefined {
		return this._queryTimes.get(getQueryKey(query));
	}

	/**
	 * Mark a query as loaded, i.e. the items in this table are the complete answer to the query.
	 * - Set the items first (e.g. with `setItems()`), then mark the query.
	 * - Resolves `next` when the query was not marked before, so live query sequences see the change.
	 *
	 * @param query The query, including its `$order` and `$limit`.
	 * @param time The time to mark the query with, in milliseconds.
	 * @example table.setQueryTime({ user: "dave", $limit: 20 });
	 * @see https://shelving.cc/db/MemoryTable/setQueryTime
	 */
	setQueryTime(query?: Query<Item<I, T>>, time: number = Date.now()): void {
		const key = getQueryKey(query);
		const loaded = this._queryTimes.has(key);
		this._queryTimes.set(key, time);
		if (!loaded) this._next.resolve(false);
	}

	/**
	 * Set (overwrite) the data for every item matching a query.
	 *
	 * @param query Query selecting the items to set.
	 * @param data Full data to store for each matching item.
	 * @example table.setQuery({ age: 40 }, { active: true });
	 * @see https://shelving.cc/db/MemoryTable/setQuery
	 */
	setQuery(query: Query<Item<I, T>>, data: T): void {
		for (const { id } of queryWritableItems(this._data.values(), query)) this.setItem(id, data);
	}

	/**
	 * Apply partial updates to every item matching a query.
	 *
	 * @param query Query selecting the items to update.
	 * @param updates Updates to apply to each matching item.
	 * @example table.updateQuery({ age: 40 }, { active: true });
	 * @see https://shelving.cc/db/MemoryTable/updateQuery
	 */
	updateQuery(query: Query<Item<I, T>>, updates: Updates<T>): void {
		for (const { id } of queryWritableItems(this._data.values(), query)) this.updateItem(id, updates as Updates<Item<I, T>>);
	}

	deleteQuery(query: Query<Item<I, T>>): void {
		for (const { id } of queryWritableItems(this._data.values(), query)) this.deleteItem(id);
	}

	setItems(items: Items<I, T>): void {
		for (const item of items) this.setItem(item.id, item);
	}

	async *setItemsSequence(sequence: AsyncIterable<Items<I, T>>): AsyncIterable<Items<I, T>> {
		for await (const items of sequence) {
			this.setItems(items);
			yield items;
		}
	}

	/**
	 * Clone this table into a new plain `MemoryTable` containing the same items.
	 *
	 * - Shallow: a new map sharing the same (immutable) item instances, so cloning is cheap.
	 * - The clone is always a plain `MemoryTable`, even when called on a subclass — writes to the clone have no side effects (e.g. `StorageTable` persistence).
	 *
	 * @example table.clone() // MemoryTable
	 * @see https://shelving.cc/db/MemoryTable/clone
	 */
	clone(): MemoryTable<I, T> {
		return new MemoryTable<I, T>(this.collection, this._data);
	}

	// Implement `AsyncDisposable`
	async [Symbol.asyncDispose](): Promise<void> {
		await awaitDispose(
			() => this._next.resolve(true), // Wake every open sequence with doneness, so it ends.
		);
	}
}
