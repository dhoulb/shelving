import { RequiredError } from "../../error/RequiredError.js";
import { ValueError } from "../../error/ValueError.js";
import type { ImmutableArray } from "../../util/array.js";
import { type Data, getDataProp } from "../../util/data.js";
import type { AnyCaller } from "../../util/function.js";
import type { Identifier, Item, Items, ItemsSequence } from "../../util/item.js";
import { getQueryFilters, getQueryNearest, getQueryOrders, type Query, type QueryFilter } from "../../util/query.js";
import type { Segments } from "../../util/string.js";
import { getUpdates, type Updates, updateData } from "../../util/update.js";
import { type Collection, type DBDeclaration, type DBTable, getDBTables } from "../collection/Collection.js";
import { type DBIndex, type DBIndexKey, formatDBIndexKeys } from "../collection/DBIndex.js";
import { type DBForeignKey, getDBForeignKeys } from "../collection/IdentifierSchema.js";
import type { DBProvider } from "./DBProvider.js";
import { ThroughDBProvider } from "./ThroughDBProvider.js";

/** Items to delete, in the order they were found, by collection name and id. */
type _Deletes = Map<string, { readonly collection: Collection<string, Identifier, Data>; readonly id: Identifier }>;

// Constants.
const _EQUAL: ReadonlySet<QueryFilter["operator"]> = new Set(["is", "in", "contains", "any"]);
const _ARRAY: ReadonlySet<QueryFilter["operator"]> = new Set(["contains", "any"]);

/**
 * Database provider that checks each query against the declared indexes, with Firestore's strict rules, and checks foreign keys, before it passes the operation to its source.
 *
 * - Give it the collections and the indexes from `INDEX()`, the same list that a `DBMigrator` or `getFirestoreIndexes()` gets.
 * - A query that no declared index covers throws a `RequiredError` that names the collection, the query and the index it needs, so you can copy the index into the code.
 * - A query that filters or sorts on a key in `CollectionOptions.unindexed` throws a `RequiredError` too, unless a declared index covers it. Firestore turns off only the single-field indexes of an unindexed key.
 * - A write that gives two items the same values for the keys of a `UNIQUE()` index throws a `ValueError`. An item with a `null` or missing value in a key is not checked, as in PostgreSQL.
 * - A write that sets a `FOREIGN()` or `CASCADE()` prop to the id of an item that does not exist throws a `RequiredError`.
 * - A delete of an item that a `FOREIGN()` prop in a declared collection points at throws a `ValueError`. A delete of an item that a `CASCADE()` prop points at deletes the items that point at it too, and their own cascades.
 * - A delete reads every item it deletes before it deletes any, so a `ValueError` leaves the data as it was. The deletes are not atomic: call it in `transact()` when that matters.
 * - Use it in tests and development, to find a missing index or a broken link before you deploy. PostgreSQL does not need it: its planner picks the indexes, a query with no index is only slower, and `PostgresMigrator` makes real foreign keys. It adds a little time to each operation.
 *
 * @example const provider = new ConstraintsDBProvider(new MemoryDBProvider(), POSTS, USERS, ...INDEXES);
 * @see https://shelving.cc/db/ConstraintsDBProvider
 */
export class ConstraintsDBProvider<I extends Identifier, T extends Data> extends ThroughDBProvider<I, T> {
	/**
	 * Each declared collection by its name, with every index on its table.
	 *
	 * @see https://shelving.cc/db/ConstraintsDBProvider/tables
	 */
	readonly tables: ReadonlyMap<string, DBTable>;

	/** The foreign keys in the declared collections, by the name of the collection they point at. */
	private readonly _references: ReadonlyMap<string, ImmutableArray<DBForeignKey>>;

	constructor(source: DBProvider<I, T>, ...declarations: ImmutableArray<DBDeclaration>) {
		super(source);
		this.tables = new Map(getDBTables(declarations, ConstraintsDBProvider).map(t => [t.collection.name, t]));
		const references = new Map<string, DBForeignKey[]>();
		for (const { collection } of this.tables.values())
			for (const key of getDBForeignKeys(collection)) {
				const list = references.get(key.collection.name);
				if (list) list.push(key);
				else references.set(key.collection.name, [key]);
			}
		this._references = references;
	}

	/**
	 * Check that each `FOREIGN()` or `CASCADE()` prop in some data points at an item that exists.
	 *
	 * - A prop that is `null` or not in the data points at nothing, so it passes.
	 *
	 * @param collection The collection that the data is for.
	 * @param data The data to check, e.g. the data of a new item, or the props that an update sets.
	 * @throws `RequiredError` if a prop points at an item that does not exist.
	 * @example await provider.checkForeignKeys(POSTS, { owner: "dave" })
	 * @see https://shelving.cc/db/ConstraintsDBProvider/checkForeignKeys
	 */
	async checkForeignKeys<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		data: Data,
		caller: AnyCaller = this.checkForeignKeys,
	): Promise<void> {
		for (const { key, collection: target } of getDBForeignKeys(collection)) {
			const id = data[key];
			if (id === null || id === undefined) continue;
			if (!(await this.source.getItem(target as Collection<string, I, T>, id as I)))
				throw new RequiredError(`Foreign key "${collection.name}.${key}" must point at an item in "${target.name}"`, {
					collection: collection.name,
					key,
					received: id,
					caller,
				});
		}
	}

	/**
	 * Check that items do not break a `UNIQUE()` index on their table: no two items have the same values for its keys.
	 *
	 * - An item with a `null` or missing value in a key of the index is not checked, as in PostgreSQL.
	 * - The items are checked against each other, and against the other items in the source.
	 *
	 * @param collection The collection that the items are in.
	 * @param items The items as they will be after the write. A new item has no id yet: give it `undefined`.
	 * @throws `ValueError` if two items have the same values for the keys of a unique index.
	 * @example await provider.checkUnique(USERS, [{ id: "dave", username: "dave" }])
	 * @see https://shelving.cc/db/ConstraintsDBProvider/checkUnique
	 */
	async checkUnique<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		items: ImmutableArray<{ readonly id: II | undefined } & Data>,
		caller: AnyCaller = this.checkUnique,
	): Promise<void> {
		for (const index of this._getUniques(collection)) {
			const seen = new Set<string>();
			const ids = new Set(items.map(item => item.id));
			for (const item of items) {
				const values = index.keys.map(({ key }) => getDataProp(item, key));
				if (values.some(v => v === null || v === undefined)) continue;
				const json = JSON.stringify(values);
				const query = Object.fromEntries(index.keys.map(({ key }, i) => [key.join("."), values[i]])) as Query<Item<II, TT>>;
				const found =
					seen.has(json) ||
					(await this.source.getQuery(collection, { ...query, $limit: items.length + 1 })).some(other => !ids.has(other.id));
				if (found)
					throw new ValueError(
						`Item in "${collection.name}" must have unique ${formatDBIndexKeys(index.keys)
							.map(k => `"${k}"`)
							.join(", ")}`,
						{
							collection: collection.name,
							index: index.name,
							received: Object.fromEntries(index.keys.map(({ key }, i) => [key.join("."), values[i]])),
							caller,
						},
					);
				seen.add(json);
			}
		}
	}

	/** Does a write to a collection need checks: a foreign key or a unique index? Without them, a write passes straight to `source`, with no extra wait. */
	private _hasWriteChecks(collection: Collection<string, Identifier, Data>): boolean {
		return getDBForeignKeys(collection).length > 0 || this._getUniques(collection).length > 0;
	}

	/** Get the unique indexes on a collection's table. */
	private _getUniques(collection: Collection<string, Identifier, Data>): ImmutableArray<DBIndex> {
		return this.tables.get(collection.name)?.indexes.filter(index => index.unique) ?? [];
	}

	/** Get the items to delete for a delete of an item: the item, then each item that cascades from it. Throws if a `FOREIGN()` prop points at one. */
	private async _getDeletes(
		collection: Collection<string, Identifier, Data>,
		id: Identifier,
		deletes: _Deletes,
		caller: AnyCaller,
	): Promise<void> {
		const ref = `${collection.name}/${typeof id}/${id}`;
		if (deletes.has(ref)) return; // Reach each item one time, e.g. when two cascades lead to it.
		deletes.set(ref, { collection, id });
		for (const { table, key, foreign } of this._references.get(collection.name) ?? []) {
			const from = this.tables.get(table)?.collection;
			if (!from) continue;
			const all = await this.source.getQuery(from as Collection<string, I, T>, { [key]: id } as Query<Item<I, T>>);
			const items = all.filter(item => !deletes.has(`${table}/${typeof item.id}/${item.id}`)); // An item in this delete does not block it, e.g. an item that points at itself.
			if (!items.length) continue;
			if (foreign !== "cascade")
				throw new ValueError(`Item in "${collection.name}" cannot be deleted while items in "${table}" point at it with "${key}"`, {
					collection: collection.name,
					received: id,
					key: `${table}.${key}`,
					caller,
				});
			for (const item of items) await this._getDeletes(from, item.id, deletes, caller);
		}
	}

	/** Delete the items in a list of deletes, last first, so an item goes after the items that point at it. */
	private async _delete(deletes: _Deletes): Promise<void> {
		for (const { collection, id } of Array.from(deletes.values()).reverse())
			await this.source.deleteItem(collection as Collection<string, I, T>, id as I);
	}

	/**
	 * Check that a declared index covers a query.
	 *
	 * - A query with only equality filters (`key`, `key[]`, or a list of values) and no `$order` needs no composite index.
	 * - A query on one field (a filter or `$order`, or both, on the same key) needs no composite index.
	 * - Any other query needs an index with every equality key first (in any order), then the `$order` keys with their directions, then each range key that is not in `$order` (ascending, by name).
	 * - A nearest query (`key~`) needs a vector index on the key, after every filter key.
	 * - `$limit` does not change the index.
	 *
	 * @param collection The collection that the query is on.
	 * @param query The query to check.
	 * @throws `RequiredError` if no declared index covers the query, or the query reads a key in `CollectionOptions.unindexed` and no declared index covers it.
	 * @example provider.checkQuery(POSTS, { owner: "dave", $order: "!when" })
	 * @see https://shelving.cc/db/ConstraintsDBProvider/checkQuery
	 */
	checkQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query: Query<Item<II, TT>> | undefined,
		caller: AnyCaller = this.checkQuery,
	): void {
		if (!query) return;
		const table = this.tables.get(collection.name);
		const filters = getQueryFilters(query);
		const orders = getQueryOrders(query);
		const nearest = getQueryNearest(query, caller);

		// Keys in `unindexed` have no single-field index, so only a declared index can serve a query that reads them.
		const unindexed = table?.collection.unindexed ?? {};
		const unread = [...filters, ...orders, ...(nearest ? [nearest] : [])].map(({ key }) => key.join(".")).find(path => path in unindexed);

		// Get the keys the query needs: the equality keys (in any order), then the keys in order.
		const equal = new Map<string, DBIndexKey>();
		for (const { key, operator } of filters)
			if (_EQUAL.has(operator)) equal.set(key.join("."), { key, mode: _ARRAY.has(operator) ? "contains" : "asc" });
		const sequence: DBIndexKey[] = [];
		if (nearest) {
			for (const { key, operator } of filters) if (!_EQUAL.has(operator)) equal.set(key.join("."), { key, mode: "asc" });
			sequence.push({ key: nearest.key, mode: "asc" });
		} else {
			for (const { key, direction } of orders) if (!equal.has(key.join("."))) sequence.push({ key, mode: direction });
			const ranges = new Map<string, Segments>();
			for (const { key, operator } of filters) {
				const path = key.join(".");
				if (!_EQUAL.has(operator) && !sequence.some(s => s.key.join(".") === path)) ranges.set(path, key);
			}
			for (const [, key] of Array.from(ranges).sort(([a], [b]) => (a < b ? -1 : 1))) sequence.push({ key, mode: "asc" });

			// Queries that single-field indexes, or a merge of them, can answer, unless they read an unindexed key.
			const [first] = sequence;
			const single =
				!sequence.length ||
				(!equal.size && sequence.length === 1) ||
				(sequence.length === 1 && first?.mode === "asc" && first.key.join(".") === "id");
			if (single && !unread) return;
		}

		// Find a declared index with exactly these keys.
		if (table?.indexes.some(index => _isCovered(index, equal, sequence))) return;
		if (unread)
			throw new RequiredError(`Query on "${collection.name}" cannot read unindexed key "${unread}" without an index`, {
				collection: collection.name,
				query,
				caller,
			});
		const keys = formatDBIndexKeys([...equal.values(), ...sequence]);
		throw new RequiredError(
			`Query on "${collection.name}" needs an index: INDEX("${collection.name}", [${keys.map(k => JSON.stringify(k)).join(", ")}])`,
			{ collection: collection.name, query, index: keys, caller },
		);
	}

	override countQuery<II extends I, TT extends T>(collection: Collection<string, II, TT>, query?: Query<Item<II, TT>>): Promise<number> {
		this.checkQuery(collection, query, this.countQuery);
		return super.countQuery(collection, query);
	}

	override getQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query?: Query<Item<II, TT>>,
	): Promise<Items<II, TT>> {
		this.checkQuery(collection, query, this.getQuery);
		return super.getQuery(collection, query);
	}

	override getQuerySequence<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query?: Query<Item<II, TT>>,
	): ItemsSequence<II, TT> {
		this.checkQuery(collection, query, this.getQuerySequence);
		return super.getQuerySequence(collection, query);
	}

	/** Check the query and the foreign keys, then pass the query write through to `source`, so the source's native query write is kept. */
	override async setQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query: Query<Item<II, TT>>,
		data: TT,
	): Promise<void> {
		this.checkQuery(collection, query, this.setQuery);
		if (!this._hasWriteChecks(collection)) return this.source.setQuery(collection, query, data);
		await this.checkForeignKeys(collection, data, this.setQuery);
		if (this._getUniques(collection).length) {
			const items = await this.source.getQuery(collection, query);
			await this.checkUnique(
				collection,
				items.map(({ id }) => ({ ...data, id })),
				this.setQuery,
			);
		}
		await this.source.setQuery(collection, query, data);
	}

	/** Check the query and the foreign keys, then pass the query write through to `source`, so the source's native query write is kept. */
	override async updateQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query: Query<Item<II, TT>>,
		updates: Updates<TT>,
	): Promise<void> {
		this.checkQuery(collection, query, this.updateQuery);
		if (!this._hasWriteChecks(collection)) return this.source.updateQuery(collection, query, updates);
		await this.checkForeignKeys(collection, _getSetData(updates), this.updateQuery);
		if (this._getUniques(collection).length) {
			const items = await this.source.getQuery(collection, query);
			await this.checkUnique(
				collection,
				items.map(item => ({ ...updateData<Data>(item, updates as Updates), id: item.id })),
				this.updateQuery,
			);
		}
		await this.source.updateQuery(collection, query, updates);
	}

	/** Check the query. Pass the query write through to `source` when no foreign key points at the collection, else delete each item with its foreign key rules. */
	override async deleteQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query: Query<Item<II, TT>>,
	): Promise<void> {
		this.checkQuery(collection, query, this.deleteQuery);
		if (!this._references.has(collection.name)) return this.source.deleteQuery(collection, query);
		const deletes: _Deletes = new Map();
		for (const { id } of await this.source.getQuery(collection, query)) await this._getDeletes(collection, id, deletes, this.deleteQuery);
		await this._delete(deletes);
	}

	/** Check the foreign keys, then pass the upsert through to `source`, so the source's native upsert is kept. It has no query to check. */
	override async upsertItem<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		id: II,
		updates: Updates<Item<II, TT>>,
		data: TT,
	): Promise<void> {
		if (!this._hasWriteChecks(collection)) return this.source.upsertItem(collection, id, updates, data);
		await this.checkForeignKeys(collection, { ...data, ..._getSetData(updates) }, this.upsertItem);
		if (this._getUniques(collection).length) {
			const item = await this.source.getItem(collection, id);
			await this.checkUnique(collection, [item ? updateData(item, updates) : { ...data, id }], this.upsertItem);
		}
		await this.source.upsertItem(collection, id, updates, data);
	}

	/** Check the foreign keys and the unique indexes, then add the item. */
	override async addItem<II extends I, TT extends T>(collection: Collection<string, II, TT>, data: TT): Promise<II> {
		if (!this._hasWriteChecks(collection)) return super.addItem(collection, data);
		await this.checkForeignKeys(collection, data, this.addItem);
		await this.checkUnique(collection, [{ ...data, id: undefined }], this.addItem);
		return super.addItem(collection, data);
	}

	/** Check the foreign keys and the unique indexes, then set the item. */
	override async setItem<II extends I, TT extends T>(collection: Collection<string, II, TT>, id: II, data: TT): Promise<void> {
		if (!this._hasWriteChecks(collection)) return super.setItem(collection, id, data);
		await this.checkForeignKeys(collection, data, this.setItem);
		await this.checkUnique(collection, [{ ...data, id }], this.setItem);
		await super.setItem(collection, id, data);
	}

	/** Check the foreign keys and the unique indexes, then update the item. */
	override async updateItem<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		id: II,
		updates: Updates<Item<II, TT>>,
	): Promise<void> {
		if (!this._hasWriteChecks(collection)) return super.updateItem(collection, id, updates);
		await this.checkForeignKeys(collection, _getSetData(updates), this.updateItem);
		if (this._getUniques(collection).length) {
			const item = await this.source.getItem(collection, id);
			if (item) await this.checkUnique(collection, [updateData(item, updates)], this.updateItem);
		}
		await super.updateItem(collection, id, updates);
	}

	/** Delete the item with its foreign key rules: throw if a `FOREIGN()` prop points at it, and delete the items that a `CASCADE()` prop points at it with. */
	override async deleteItem<II extends I, TT extends T>(collection: Collection<string, II, TT>, id: II): Promise<void> {
		const deletes: _Deletes = new Map();
		await this._getDeletes(collection, id, deletes, this.deleteItem);
		await this._delete(deletes);
	}
}

/** Get the top-level props that a set of updates sets, e.g. `{ owner: "dave" }` for `{ owner: "dave", "+=count": 1 }`. */
function _getSetData(updates: Updates): Data {
	const data: { [key: string]: unknown } = {};
	for (const { action, key, value } of getUpdates(updates)) if (action === "set" && key.length === 1 && key[0]) data[key[0]] = value;
	return data;
}

/** Does an index have the equality keys first (in any order, either direction), then the sequence keys in order? */
function _isCovered(index: DBIndex, equal: ReadonlyMap<string, DBIndexKey>, sequence: ImmutableArray<DBIndexKey>): boolean {
	const { keys } = index;
	if (keys.length !== equal.size + sequence.length) return false;
	const head = keys.slice(0, equal.size);
	for (const { key, mode } of head) {
		const want = equal.get(key.join("."));
		if (!want || (want.mode === "contains") !== (mode === "contains")) return false;
	}
	if (new Set(head.map(k => k.key.join("."))).size !== equal.size) return false;
	return sequence.every((s, i) => {
		const k = keys[equal.size + i];
		return !!k && k.key.join(".") === s.key.join(".") && k.mode === s.mode;
	});
}
