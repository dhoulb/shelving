import { RequiredError } from "../../error/RequiredError.js";
import { UnsupportedError } from "../../error/UnsupportedError.js";
import type { Schemas } from "../../schema/Schema.js";
import { countArray, getFirst, type ImmutableArray, isArray } from "../../util/array.js";
import { awaitValues } from "../../util/async.js";
import type { Data } from "../../util/data.js";
import { awaitDispose } from "../../util/dispose.js";
import type { Identifier, Item, Items, ItemsSequence, OptionalItem, OptionalItemSequence } from "../../util/item.js";
import type { Query } from "../../util/query.js";
import { updateData, type Updates } from "../../util/update.js";
import type { Collection, CollectionIdentifier, CollectionItem } from "../collection/Collection.js";
import { type DBJoin, getDBJoins, type JoinedItem, type JoinedItems, type JoinKey } from "../collection/join.js";

/**
 * Provider with a fully asynchronous interface for database access.
 *
 * - Abstract base for every database provider; subclasses implement the storage backend (memory, SQL, remote, etc.).
 * - All operations are keyed by a `Collection`, which carries the name plus identifier and data schemas.
 * - Layered behaviour (caching, validation, logging) is added by wrapping a provider in a `Through*Provider`.
 *
 * @example
 *  const provider = new MemoryDBProvider();
 *  const id = await provider.addItem(users, { name: "Dave" });
 *
 * @see https://shelving.cc/db/DBProvider
 */
export abstract class DBProvider<I extends Identifier = Identifier, T extends Data = Data> implements AsyncDisposable {
	/**
	 * Get an item from a collection by its id, or `undefined` if it doesn't exist.
	 *
	 * @param collection Collection the item belongs to.
	 * @param id Identifier of the item to get.
	 * @returns The item, or `undefined` if no item exists with that id.
	 * @example await provider.getItem(users, 123) // Item or undefined.
	 * @see https://shelving.cc/db/DBProvider/getItem
	 */
	abstract getItem<II extends I, TT extends T>(collection: Collection<string, II, TT>, id: II): Promise<OptionalItem<II, TT>>;

	/**
	 * Get an item from a collection by its id, or throw if it doesn't exist.
	 *
	 * @param collection Collection the item belongs to.
	 * @param id Identifier of the item to get.
	 * @returns The item.
	 * @throws `RequiredError` if no item exists with that id.
	 * @example await provider.requireItem(users, 123) // Item (or throws).
	 * @see https://shelving.cc/db/DBProvider/requireItem
	 */
	async requireItem<II extends I, TT extends T>(collection: Collection<string, II, TT>, id: II): Promise<Item<II, TT>> {
		const item = await this.getItem(collection, id);
		if (!item)
			throw new RequiredError(`Item does not exist in collection "${collection.name}"`, {
				provider: this,
				collection,
				id,
				caller: this.requireItem,
			});
		return item;
	}

	/**
	 * Subscribe to live changes for a single item by its id.
	 *
	 * @param collection Collection the item belongs to.
	 * @param id Identifier of the item to subscribe to.
	 * @returns Async sequence yielding the item (or `undefined`) on every change.
	 * @example for await (const item of provider.getItemSequence(users, 123)) console.log(item);
	 * @see https://shelving.cc/db/DBProvider/getItemSequence
	 */
	abstract getItemSequence<II extends I, TT extends T>(collection: Collection<string, II, TT>, id: II): OptionalItemSequence<II, TT>;

	/**
	 * Add a new item to a collection and return its generated id.
	 *
	 * @param collection Collection to add the item to.
	 * @param data Data for the new item.
	 * @returns The generated identifier for the new item.
	 * @example await provider.addItem(users, { name: "Dave" }) // 123
	 * @see https://shelving.cc/db/DBProvider/addItem
	 */
	abstract addItem<II extends I, TT extends T>(collection: Collection<string, II, TT>, data: TT): Promise<II>;

	/**
	 * Set (insert or overwrite) the data for an item by its id.
	 *
	 * @param collection Collection the item belongs to.
	 * @param id Identifier of the item to set.
	 * @param data Full data to store for the item.
	 * @example await provider.setItem(users, 123, { name: "Dave" });
	 * @see https://shelving.cc/db/DBProvider/setItem
	 */
	abstract setItem<II extends I, TT extends T>(collection: Collection<string, II, TT>, id: II, data: TT): Promise<void>;

	/**
	 * Apply partial updates to an existing item by its id.
	 *
	 * @param collection Collection the item belongs to.
	 * @param id Identifier of the item to update.
	 * @param updates Updates to apply to the item.
	 * @example await provider.updateItem(users, 123, { name: "Dave" });
	 * @see https://shelving.cc/db/DBProvider/updateItem
	 */
	abstract updateItem<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		id: II,
		updates: Updates<Item<II, TT>>,
	): Promise<void>;

	/**
	 * Apply partial updates to an item, or create it when it is missing.
	 * - When the item exists, apply `updates` to it, the same as `updateItem()`.
	 * - When it is missing, create it from `data` with `updates` applied, so a `+=` sum on a missing field starts from `data`'s value.
	 * - Two-step by default: reads the item with `getItem()`, then calls `updateItem()` or `setItem()`. Engine providers override this with a native single write where one exists (SQL `INSERT … ON CONFLICT`, a Firestore precondition write).
	 * - Not guaranteed atomic: wrap the call in `transact()` when two writers must not race.
	 *
	 * @param collection Collection the item belongs to.
	 * @param id Identifier of the item to update or create.
	 * @param updates Updates to apply to the item.
	 * @param data Full data for the item when it is missing (before `updates` are applied).
	 * @example await provider.upsertItem(counts, "dave_sam", { "+=reactions": 1, last: Date.now() }, { reactions: 0, last: 0 });
	 * @see https://shelving.cc/db/DBProvider/upsertItem
	 */
	async upsertItem<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		id: II,
		updates: Updates<Item<II, TT>>,
		data: TT,
	): Promise<void> {
		if (await this.getItem(collection, id)) await this.updateItem(collection, id, updates);
		else await this.setItem(collection, id, updateData(data, updates as Updates<TT>));
	}

	/**
	 * Delete an item from a collection by its id.
	 *
	 * @param collection Collection the item belongs to.
	 * @param id Identifier of the item to delete.
	 * @example await provider.deleteItem(users, 123);
	 * @see https://shelving.cc/db/DBProvider/deleteItem
	 */
	abstract deleteItem<II extends I, TT extends T>(collection: Collection<string, II, TT>, id: II): Promise<void>;

	/**
	 * Count the items in a collection matching an optional query.
	 *
	 * @param collection Collection to count items in.
	 * @param query Query to filter the counted items (counts all items when omitted).
	 * @returns The number of matching items.
	 * @example await provider.countQuery(users, { age: 40 }) // 7
	 * @see https://shelving.cc/db/DBProvider/countQuery
	 */
	async countQuery<II extends I, TT extends T>(collection: Collection<string, II, TT>, query?: Query<Item<II, TT>>): Promise<number> {
		return countArray(await this.getQuery(collection, query));
	}

	/**
	 * Get the items in a collection matching an optional query.
	 *
	 * @param collection Collection to query.
	 * @param query Query to filter, sort, and limit the items (returns all items when omitted).
	 * @returns An array of matching items.
	 * @example await provider.getQuery(users, { age: 40, $order: "name" }) // Items.
	 * @see https://shelving.cc/db/DBProvider/getQuery
	 */
	abstract getQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query?: Query<Item<II, TT>>,
	): Promise<Items<II, TT>>;

	/**
	 * Subscribe to live changes for the result of a query.
	 *
	 * @param collection Collection to query.
	 * @param query Query to filter, sort, and limit the items.
	 * @returns Async sequence yielding the matching items on every change.
	 * @example for await (const items of provider.getQuerySequence(users, { age: 40 })) console.log(items);
	 * @see https://shelving.cc/db/DBProvider/getQuerySequence
	 */
	abstract getQuerySequence<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query?: Query<Item<II, TT>>,
	): ItemsSequence<II, TT>;

	/**
	 * Set (overwrite) the data for every item matching a query.
	 * - Two-step by default: resolves the query to its matching items with `getQuery()`, then sets each one concurrently with `setItem()`. Engine providers override this with a native query write where one exists (e.g. SQL `UPDATE … WHERE`).
	 * - Not guaranteed atomic: the resolve and the writes are separate steps, so wrap the call in `transact()` when atomicity matters.
	 *
	 * @param collection Collection to write to.
	 * @param query Query selecting the items to set.
	 * @param data Full data to store for each matching item.
	 * @example await provider.setQuery(users, { age: 40 }, { active: true });
	 * @see https://shelving.cc/db/DBProvider/setQuery
	 */
	async setQuery<II extends I, TT extends T>(collection: Collection<string, II, TT>, query: Query<Item<II, TT>>, data: TT): Promise<void> {
		const items = await this.getQuery(collection, query);
		await awaitValues(...items.map(({ id }) => this.setItem(collection, id, data)));
	}

	/**
	 * Apply partial updates to every item matching a query.
	 * - Two-step by default: resolves the query to its matching items with `getQuery()`, then updates each one concurrently with `updateItem()`. Engine providers override this with a native query write where one exists (e.g. SQL `UPDATE … WHERE`).
	 * - Not guaranteed atomic: the resolve and the writes are separate steps, so wrap the call in `transact()` when atomicity matters.
	 *
	 * @param collection Collection to write to.
	 * @param query Query selecting the items to update.
	 * @param updates Updates to apply to each matching item.
	 * @example await provider.updateQuery(users, { age: 40 }, { active: true });
	 * @see https://shelving.cc/db/DBProvider/updateQuery
	 */
	async updateQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query: Query<Item<II, TT>>,
		updates: Updates<TT>,
	): Promise<void> {
		const items = await this.getQuery(collection, query);
		await awaitValues(...items.map(({ id }) => this.updateItem(collection, id, updates as Updates<Item<II, TT>>)));
	}

	/**
	 * Delete every item matching a query.
	 * - Two-step by default: resolves the query to its matching items with `getQuery()`, then deletes each one concurrently with `deleteItem()`. Engine providers override this with a native query write where one exists (e.g. SQL `DELETE … WHERE`).
	 * - Not guaranteed atomic: the resolve and the writes are separate steps, so wrap the call in `transact()` when atomicity matters.
	 *
	 * @param collection Collection to delete from.
	 * @param query Query selecting the items to delete.
	 * @example await provider.deleteQuery(users, { active: false });
	 * @see https://shelving.cc/db/DBProvider/deleteQuery
	 */
	async deleteQuery<II extends I, TT extends T>(collection: Collection<string, II, TT>, query: Query<Item<II, TT>>): Promise<void> {
		const items = await this.getQuery(collection, query);
		await awaitValues(...items.map(({ id }) => this.deleteItem(collection, id)));
	}

	/**
	 * Get the first item matching a query, or `undefined` if there are none.
	 *
	 * @param collection Collection to query.
	 * @param query Query to filter and sort the items.
	 * @returns The first matching item, or `undefined` if none match.
	 * @example await provider.getFirst(users, { $order: "name" }) // Item or undefined.
	 * @see https://shelving.cc/db/DBProvider/getFirst
	 */
	async getFirst<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query: Query<Item<II, TT>>,
	): Promise<OptionalItem<II, TT>> {
		return getFirst(await this.getQuery(collection, { ...query, $limit: 1 }));
	}

	/**
	 * Get the first item matching a query, or throw if there are none.
	 *
	 * @param collection Collection to query.
	 * @param query Query to filter and sort the items.
	 * @returns The first matching item.
	 * @throws `RequiredError` if no item matches the query.
	 * @example await provider.requireFirst(users, { $order: "name" }) // Item (or throws).
	 * @see https://shelving.cc/db/DBProvider/requireFirst
	 */
	async requireFirst<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query: Query<Item<II, TT>>,
	): Promise<Item<II, TT>> {
		const first = await this.getFirst(collection, query);
		if (!first)
			throw new RequiredError(`First item does not exist in collection "${collection.name}"`, {
				provider: this,
				collection,
				query,
				caller: this.requireFirst,
			});
		return first;
	}

	/**
	 * Get the items that match a query, and the items that their identifiers point at, in one call.
	 *
	 * - Each join key is an identifier prop (`ID()` or `FOREIGN()`, or an `ARRAY()` of one), or a dotted path that follows one from an earlier key, e.g. `"challenge.badge"`.
	 * - The result is flat: the matching items, then one list of items for each key, in the order of the keys. Each list has no repeats.
	 * - A target that does not exist is left out of its list.
	 * - The base version runs `getQuery()`, then reads the targets of each key by id, 30 ids at a time. A provider can override it with a faster way, e.g. a SQL join.
	 *
	 * @param collection Collection to query.
	 * @param query Query to filter and sort the items.
	 * @param keys The join keys, in order.
	 * @returns The matching items, then the items of each join key's target collection.
	 * @throws `RequiredError` if a key is not an identifier prop, or a dotted key's parent does not come earlier.
	 * @example const [attempts, users, challenges] = await provider.getJoinedQuery(ATTEMPTS, { $limit: 20 }, ["user", "challenge"]);
	 * @see https://shelving.cc/db/DBProvider/getJoinedQuery
	 */
	async getJoinedQuery<C extends Collection<string, I, T, Schemas>, const K extends ImmutableArray<JoinKey<C>>>(
		collection: C,
		query: Query<CollectionItem<C>> | undefined,
		keys: K,
	): Promise<JoinedItems<C, K>> {
		const joins = getDBJoins(collection, keys, this.getJoinedQuery);
		const items = await this.getQuery(collection as Collection<string, I, T>, query as Query<Item<I, T>> | undefined);
		return (await this._getJoined(items, joins)) as unknown as JoinedItems<C, K>; // `as` needed: the result type follows the keys.
	}

	/**
	 * Get an item by its id, and the items that its identifiers point at, in one call.
	 *
	 * - Works like `getJoinedQuery()`, with the item (or `undefined` if it does not exist) first.
	 *
	 * @param collection Collection the item belongs to.
	 * @param id Identifier of the item to get.
	 * @param keys The join keys, in order.
	 * @returns The item or `undefined`, then the items of each join key's target collection.
	 * @throws `RequiredError` if a key is not an identifier prop, or a dotted key's parent does not come earlier.
	 * @example const [attempt, users] = await provider.getJoinedItem(ATTEMPTS, "a1", ["user"]);
	 * @see https://shelving.cc/db/DBProvider/getJoinedItem
	 */
	async getJoinedItem<C extends Collection<string, I, T, Schemas>, const K extends ImmutableArray<JoinKey<C>>>(
		collection: C,
		id: CollectionIdentifier<C>,
		keys: K,
	): Promise<JoinedItem<C, K>> {
		const joins = getDBJoins(collection, keys, this.getJoinedItem);
		const item = await this.getItem(collection as Collection<string, I, T>, id as I);
		const [, ...joined] = await this._getJoined(item ? [item] : [], joins);
		return [item, ...joined] as unknown as JoinedItem<C, K>; // `as` needed: the result type follows the keys.
	}

	/** Read the items of each join, starting each one as soon as the items that hold its ids are loaded. */
	private async _getJoined(
		items: Items<Identifier, Data>,
		joins: ImmutableArray<DBJoin>,
	): Promise<ImmutableArray<Items<Identifier, Data>>> {
		const lists: Promise<Items<Identifier, Data>>[] = [Promise.resolve(items)];
		for (const { parent, prop, collection } of joins) {
			const rows = lists[parent] as Promise<Items<Identifier, Data>>; // `as` needed: `getDBJoins()` makes sure the parent comes earlier.
			lists.push(rows.then(r => this._getTargets(collection, _getJoinIds(r, prop))));
		}
		return Promise.all(lists);
	}

	/** Read the items with some ids from a collection, 30 ids at a time (the most that Firestore allows in one `in` filter). */
	private async _getTargets(
		collection: Collection<string, Identifier, Data>,
		ids: ImmutableArray<Identifier>,
	): Promise<Items<Identifier, Data>> {
		const chunks: Promise<Items<Identifier, Data>>[] = [];
		for (let i = 0; i < ids.length; i += 30)
			chunks.push(this.getQuery(collection as Collection<string, I, T>, { id: ids.slice(i, i + 30) } as Query<Item<I, T>>));
		return (await Promise.all(chunks)).flat();
	}

	/**
	 * Run a callback as a single atomic transaction — every write made through the callback's provider is committed together, or not at all.
	 *
	 * - The callback receives a transaction-scoped `DBProvider`; reads and writes made through it belong to the transaction.
	 * - Reads see a consistent snapshot of the data from before the transaction, and do not see the transaction's own uncommitted writes.
	 * - If the callback throws, nothing is committed and the error is rethrown.
	 * - The callback may run more than once if the backend retries on contention, so it must have no side effects other than through its provider.
	 * - Portable code must not use realtime sequences or nested `transact()` calls inside a transaction — most backends throw `UnsupportedError`, though some (e.g. `MemoryDBProvider`) support them scoped to the transaction.
	 * - Not every provider supports transactions — the base implementation throws `UnsupportedError`.
	 *
	 * @param callback Function that performs the transaction's reads and writes through the provider it receives.
	 * @returns The value returned by the callback.
	 * @throws `UnsupportedError` if this provider does not support transactions.
	 * @example await provider.transact(async db => void (await db.updateItem(users, 123, { logins: { sum: 1 } })));
	 * @see https://shelving.cc/db/DBProvider/transact
	 */
	transact<X>(callback: (provider: DBProvider<I, T>) => Promise<X>): Promise<X> {
		throw new UnsupportedError(`${this.constructor.name} does not support transactions`, {
			provider: this,
			received: callback,
			caller: this.transact,
		});
	}

	// Implement `AsyncDisposable`
	async [Symbol.asyncDispose]() {
		await awaitDispose(
			// Empty by default.
		);
	}
}

/** Get the unique ids that a prop holds in some rows: one id, or an array of ids, per row. */
function _getJoinIds(rows: Items<Identifier, Data>, prop: string): ImmutableArray<Identifier> {
	const ids = new Set<Identifier>();
	for (const row of rows) {
		const value = row[prop];
		if (isArray(value)) for (const v of value) ids.add(v as Identifier);
		else if (value !== null && value !== undefined) ids.add(value as Identifier);
	}
	return Array.from(ids);
}
