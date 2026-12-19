import { RequiredError } from "../../error/RequiredError.js";
import type { ImmutableArray } from "../../util/array.js";
import type { Data } from "../../util/data.js";
import type { AnyCaller } from "../../util/function.js";
import type { Identifier, Item, Items, ItemsSequence } from "../../util/item.js";
import { getQueryFilters, getQueryNearest, getQueryOrders, type Query, type QueryFilter } from "../../util/query.js";
import type { Segments } from "../../util/string.js";
import type { Updates } from "../../util/update.js";
import { type Collection, type DBDeclaration, type DBTable, getDBTables } from "../collection/Collection.js";
import { type DBIndex, type DBIndexKey, formatDBIndexKeys } from "../collection/DBIndex.js";
import type { DBProvider } from "./DBProvider.js";
import { ThroughDBProvider } from "./ThroughDBProvider.js";

// Constants.
const _EQUAL: ReadonlySet<QueryFilter["operator"]> = new Set(["is", "in", "contains", "any"]);
const _ARRAY: ReadonlySet<QueryFilter["operator"]> = new Set(["contains", "any"]);

/**
 * Database provider that checks each query against the declared indexes, with Firestore's strict rules, before it passes the query to its source.
 *
 * - Give it the collections and the indexes from `INDEX()`, the same list that a `DBMigrator` or `getFirestoreIndexes()` gets.
 * - A query that no declared index covers throws a `RequiredError` that names the collection, the query and the index it needs, so you can copy the index into the code.
 * - A query that filters or sorts on a key in `CollectionOptions.unindexed` throws a `RequiredError` too.
 * - Use it in tests and development, to find a missing index before you deploy. PostgreSQL does not need it: its planner picks the indexes, and a query with no index is only slower. It adds a little time to each query.
 * - It does not yet enforce unique indexes.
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

	constructor(source: DBProvider<I, T>, ...declarations: ImmutableArray<DBDeclaration>) {
		super(source);
		this.tables = new Map(getDBTables(declarations, ConstraintsDBProvider).map(t => [t.collection.name, t]));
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
	 * @throws `RequiredError` if no declared index covers the query, or the query reads a key in `CollectionOptions.unindexed`.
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

		// Keys in `unindexed` have no index, so no query can read them.
		const unindexed = table?.collection.unindexed ?? {};
		for (const { key } of [...filters, ...orders, ...(nearest ? [nearest] : [])]) {
			const path = key.join(".");
			if (path in unindexed)
				throw new RequiredError(`Query on "${collection.name}" cannot read unindexed key "${path}"`, {
					collection: collection.name,
					query,
					caller,
				});
		}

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

			// Queries that single-field indexes, or a merge of them, can answer.
			if (!sequence.length) return;
			if (!equal.size && sequence.length === 1) return;
			const [first] = sequence;
			if (sequence.length === 1 && first?.mode === "asc" && first.key.join(".") === "id") return;
		}

		// Find a declared index with exactly these keys.
		if (table?.indexes.some(index => _isCovered(index, equal, sequence))) return;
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

	/** Check the query, then pass the query write through to `source`, so the source's native query write is kept. */
	override async setQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query: Query<Item<II, TT>>,
		data: TT,
	): Promise<void> {
		this.checkQuery(collection, query, this.setQuery);
		await this.source.setQuery(collection, query, data);
	}

	/** Check the query, then pass the query write through to `source`, so the source's native query write is kept. */
	override async updateQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query: Query<Item<II, TT>>,
		updates: Updates<TT>,
	): Promise<void> {
		this.checkQuery(collection, query, this.updateQuery);
		await this.source.updateQuery(collection, query, updates);
	}

	/** Check the query, then pass the query write through to `source`, so the source's native query write is kept. */
	override async deleteQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query: Query<Item<II, TT>>,
	): Promise<void> {
		this.checkQuery(collection, query, this.deleteQuery);
		await this.source.deleteQuery(collection, query);
	}

	/** Pass the upsert through to `source`, so the source's native upsert is kept. It has no query to check. */
	override async upsertItem<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		id: II,
		updates: Updates<Item<II, TT>>,
		data: TT,
	): Promise<void> {
		await this.source.upsertItem(collection, id, updates, data);
	}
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
