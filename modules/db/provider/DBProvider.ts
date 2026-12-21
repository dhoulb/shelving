import { RequiredError } from "../../error/RequiredError.js";
import { UnsupportedError } from "../../error/UnsupportedError.js";
import type { Schemas } from "../../schema/Schema.js";
import { countArray, getFirst, type ImmutableArray, isArray, limitArray } from "../../util/array.js";
import { awaitValues } from "../../util/async.js";
import type { Data } from "../../util/data.js";
import { awaitDispose } from "../../util/dispose.js";
import type { Identifier, Item, Items, ItemsSequence, OptionalItem, OptionalItemSequence } from "../../util/item.js";
import type { Query } from "../../util/query.js";
import { updateData, type Updates } from "../../util/update.js";
import type { Collection, CollectionIdentifier } from "../collection/Collection.js";
import {
	type CheckedJoins,
	type DBJoin,
	type DBJoinStep,
	getDBJoins,
	type JoinItem,
	type JoinItems,
	type JoinQuery,
	type Joins,
} from "../collection/join.js";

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
	 * Get the items that match a query, and the items of its joins, in one call.
	 *
	 * - `$join` names each join by an alias. A forward join is a path of identifier props, e.g. `"user"` or `"challenge.badge"`. A reverse join is `[collection, prop]` or `[collection, prop, path]`: the items of another collection that point at the base items (see `ReverseJoin`).
	 * - A filter key can start with an alias and a dot, e.g. `"user.status": "active"` or `"!member.role": "banned"`. An item matches when at least one item of that join matches every filter on that alias.
	 * - The result names each list: `items` for the matching items, and one list for each alias. Each list has no repeats. A filtered join's list holds only its matching items.
	 * - A target that does not exist is left out of its list. An item whose filtered join has no matching item is left out of `items`.
	 * - The base version reads step by step: the base items, then the items of each join by id or by prop, 30 values at a time. With filters through joins, it reads every base item that matches the base filters, then filters and limits them. A provider can override it with a faster way, e.g. one SQL query.
	 *
	 * @param collection Collection to query.
	 * @param query Query on the collection, with its joins in `$join`, and filters through them.
	 * @returns The matching items in `items`, and the items of each join by its alias.
	 * @throws `RequiredError` if a join does not follow an identifier prop.
	 * @throws `ValueError` if an alias is not allowed (see `getDBJoins()`).
	 * @see https://shelving.cc/db/DBProvider/getJoinQuery
	 */
	async getJoinQuery<C extends Collection<string, I, T, Schemas>, const J extends Joins<C>>(
		collection: C,
		query: JoinQuery<C, J>,
	): Promise<JoinItems<C, J>> {
		const { query: base, joins } = getDBJoins(collection, query.$join, query as Query, this.getJoinQuery);
		return (await this._getJoined(collection, base, joins)) as unknown as JoinItems<C, J>; // `as` needed: the result type follows the joins.
	}

	/**
	 * Get an item by its id, and the items of its joins, in one call.
	 *
	 * - Works like `getJoinQuery()`, with no filters, and the item (or `undefined` if it does not exist) in `item`.
	 *
	 * @param collection Collection the item belongs to.
	 * @param id Identifier of the item to get.
	 * @param joins The joins, by alias.
	 * @returns The item or `undefined` in `item`, and the items of each join by its alias.
	 * @throws `RequiredError` if a join does not follow an identifier prop.
	 * @throws `ValueError` if an alias is not allowed (see `getDBJoins()`).
	 * @see https://shelving.cc/db/DBProvider/getJoinItem
	 */
	async getJoinItem<C extends Collection<string, I, T, Schemas>, const J extends Joins<C>>(
		collection: C,
		id: CollectionIdentifier<C>,
		joins: J & NoInfer<CheckedJoins<J>>,
	): Promise<JoinItem<C, J>> {
		const { joins: list } = getDBJoins(collection, joins, {}, this.getJoinItem);
		const { items, ...lists } = await this._getJoined(collection, { id, $limit: 1 }, list);
		return { item: items[0], ...lists } as unknown as JoinItem<C, J>; // `as` needed: the result type follows the joins.
	}

	/**
	 * Get the items that match a query and its joins, and the items of each join by alias.
	 * - The base version reads step by step. A provider that can join overrides it, e.g. to run one SQL statement.
	 */
	protected async _getJoined(
		collection: Collection<string, Identifier, Data>,
		query: Query,
		joins: ImmutableArray<DBJoin>,
	): Promise<Joined> {
		const typed = collection as Collection<string, I, T>;
		const filtered = joins.filter(isJoinFiltered);
		if (!filtered.length) {
			const items = await this.getQuery(typed, query as Query<Item<I, T>>);
			return { items, ...(await this._getJoinLists(items, joins)) };
		}
		const { $limit, ...unlimited } = query;
		const all = await this.getQuery(typed, unlimited as Query<Item<I, T>>);
		const links = await Promise.all(filtered.map(join => this._getJoinLinks(all, join, new Map())));
		const items = limitArray(
			all.filter(item => links.every(link => link.get(item)?.length)),
			$limit ?? Number.POSITIVE_INFINITY,
		);
		const known = new Map(filtered.map((join, n) => [join, links[n] as Map<Data, Items<Identifier, Data>>]));
		return { items, ...(await this._getJoinLists(items, joins, known)) };
	}

	/** Get the list of items of each join for some base items, by alias, using links that are already known. */
	protected async _getJoinLists(
		items: Items<Identifier, Data>,
		joins: ImmutableArray<DBJoin>,
		known: Map<DBJoin, Map<Data, Items<Identifier, Data>>> = new Map(),
	): Promise<{ [alias: string]: Items<Identifier, Data> }> {
		const steps = new Map<string, Promise<Map<Identifier, Item<Identifier, Data>>>>();
		const lists = await Promise.all(
			joins.map(async join => {
				const links = known.get(join) ?? (await this._getJoinLinks(items, join, steps));
				const list = new Set<Item<Identifier, Data>>();
				for (const item of items) for (const linked of links.get(item) ?? []) list.add(linked);
				return [join.alias, Array.from(list)] as const;
			}),
		);
		return Object.fromEntries(lists);
	}

	/** Get the items of one join that each base item links to. */
	private async _getJoinLinks(
		items: Items<Identifier, Data>,
		{ path, reverse, collection, query }: DBJoin,
		steps: Map<string, Promise<Map<Identifier, Item<Identifier, Data>>>>,
	): Promise<Map<Data, Items<Identifier, Data>>> {
		// Walk each step that needs reading: every step of a forward join but the last, which takes the join's filters, and every step of a reverse join but the last, whose ids it matches.
		let rows = new Map<Data, Items<Identifier, Data>>(items.map(item => [item, [item]]));
		const walk = path.slice(0, -1);
		for (let n = 0; n < walk.length; n++) {
			const { prop, collection: target } = walk[n] as DBJoinStep;
			const key = walk
				.slice(0, n + 1)
				.map(s => s.prop)
				.join(".");
			const ids = _getJoinIds(Array.from(rows.values()).flat(), prop);
			const read = steps.get(key) ?? this._getJoinTargets(target, ids, {});
			steps.set(key, read);
			const found = await read;
			rows = new Map(Array.from(rows, ([item, from]) => [item, _getJoinIds(from, prop).flatMap(id => found.get(id) ?? [])]));
		}
		const last = path.at(-1);
		if (!reverse) {
			// Forward: read the last step's targets, with the join's filters.
			if (!last) return new Map();
			const ids = _getJoinIds(Array.from(rows.values()).flat(), last.prop);
			const filtered = Object.keys(query).length > 0;
			const key = path.map(s => s.prop).join(".");
			const read = (!filtered && steps.get(key)) || this._getJoinTargets(collection, ids, query);
			if (!filtered) steps.set(key, read);
			const found = await read;
			return new Map(Array.from(rows, ([item, from]) => [item, _getJoinIds(from, last.prop).flatMap(id => found.get(id) ?? [])]));
		}
		// Reverse: match the last step's ids (or the base items' ids) against the prop of the other collection.
		const values = new Map(Array.from(rows, ([item, from]) => [item, last ? _getJoinIds(from, last.prop) : from.map(row => row.id)]));
		const matches = await this._getJoinMatches(
			collection,
			reverse.prop,
			reverse.array,
			Array.from(new Set(Array.from(values.values()).flat())),
			query,
		);
		return new Map(Array.from(values, ([item, ids]) => [item, Array.from(new Set(ids.flatMap(id => matches.get(id) ?? [])))]));
	}

	/** Read the items with some ids from a collection, 30 ids at a time (the most that Firestore allows in one `in` filter). */
	private async _getJoinTargets(
		collection: Collection<string, Identifier, Data>,
		ids: ImmutableArray<Identifier>,
		query: Query,
	): Promise<Map<Identifier, Item<Identifier, Data>>> {
		const chunks: Promise<Items<Identifier, Data>>[] = [];
		for (let i = 0; i < ids.length; i += 30)
			chunks.push(this.getQuery(collection as Collection<string, I, T>, { ...query, id: ids.slice(i, i + 30) } as Query<Item<I, T>>));
		return new Map((await Promise.all(chunks)).flat().map(item => [item.id, item]));
	}

	/** Read the items of a collection whose prop holds some values, 30 values at a time, by value. */
	private async _getJoinMatches(
		collection: Collection<string, Identifier, Data>,
		prop: string,
		array: boolean,
		values: ImmutableArray<Identifier>,
		query: Query,
	): Promise<Map<Identifier, Items<Identifier, Data>>> {
		const chunks: Promise<Items<Identifier, Data>>[] = [];
		for (let i = 0; i < values.length; i += 30)
			chunks.push(
				this.getQuery(
					collection as Collection<string, I, T>,
					{ ...query, [array ? `${prop}[]` : prop]: values.slice(i, i + 30) } as Query<Item<I, T>>,
				),
			);
		const matches = new Map<Identifier, Item<Identifier, Data>[]>();
		const wanted = new Set(values);
		for (const item of (await Promise.all(chunks)).flat())
			for (const id of _getJoinIds([item], prop))
				if (wanted.has(id)) {
					const list = matches.get(id);
					if (list) list.push(item);
					else matches.set(id, [item]);
				}
		return matches;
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

/** The items of a joined query, and the items of each join by alias. */
export type Joined = { readonly items: Items<Identifier, Data>; readonly [alias: string]: Items<Identifier, Data> };

/** Does a query filter through a join? */
export function isJoinFiltered({ query }: DBJoin): boolean {
	return Object.keys(query).length > 0;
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
