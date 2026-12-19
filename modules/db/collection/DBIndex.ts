import { RequiredError } from "../../error/RequiredError.js";
import type { ImmutableArray } from "../../util/array.js";
import { splitDataPath } from "../../util/data.js";
import type { AnyCaller } from "../../util/function.js";
import { getQueryFilters, getQueryNearest, getQueryOrders, type Query, type QueryFilter } from "../../util/query.js";
import type { Segments } from "../../util/string.js";

// Constants.
const _INDEX_PREFIX = "shelving_";
const _INDEX_MAX_BYTES = 63; // PostgreSQL cuts identifiers to 63 bytes.
const _ENCODER = new TextEncoder();
const _EQUAL: ReadonlySet<QueryFilter["operator"]> = new Set(["is", "in", "contains", "any"]);
const _ARRAY: ReadonlySet<QueryFilter["operator"]> = new Set(["contains", "any"]);

/**
 * One key of a `DBIndex`, with its mode.
 *
 * - `asc` and `desc` are the sort direction of the key.
 * - `contains` indexes each item of an array, for `key[]` filters in a query (Firestore calls this `array-contains`).
 *
 * @see https://shelving.cc/db/DBIndexKey
 */
export type DBIndexKey = {
	readonly key: Segments;
	readonly mode: "asc" | "desc" | "contains";
};

/**
 * Database index on one or more keys of a table.
 *
 * - Declare an index on a collection with `CollectionOptions.indexes`, or outside a collection with `INDEX()` or `UNIQUE()`.
 * - The name starts with `shelving_`. A migrator only drops an index with this prefix, so it never drops an index that you made yourself.
 * - An index has the same name when you declare it on a collection or outside it.
 *
 * @see https://shelving.cc/db/DBIndex
 */
export interface DBIndex {
	/** Index name, made from the table, the keys, their modes and `unique`, e.g. `shelving_posts_owner_when_desc`. */
	readonly name: string;
	/** Name of the table (the collection name) that the index is on. */
	readonly table: string;
	/** The keys of the index, in order, with their modes. */
	readonly keys: ImmutableArray<DBIndexKey>;
	/** Whether the index rejects two rows with the same values. */
	readonly unique: boolean;
	/** Why the index exists, e.g. the query that needs it. */
	readonly why?: string | undefined;
}

/**
 * Declare an index outside a collection, on the table of a collection with this name.
 *
 * - Write the keys in the same syntax as `$order` in a `Query`: a `!` prefix makes a key descending, e.g. `"!when"`.
 * - A `[]` suffix indexes each item of an array prop, for `key[]` filters, e.g. `"tags[]"`.
 * - Give the index to `DBMigrator.migrate()`, `getFirestoreIndexes()` or `ConstraintsDBProvider` with the collections. The collection for the table must be in the same list.
 * - To declare an index on the collection itself, use `CollectionOptions.indexes`. The name is the same.
 *
 * @param table The name of the collection whose table the index is on.
 * @param keys The keys of the index, in order.
 * @param why Why the index exists, e.g. the query that needs it.
 * @returns The index.
 * @throws `RequiredError` if there are no keys, or a key is not valid.
 * @example INDEX("posts", ["owner", "!when"], "The posts of a user, newest first.")
 * @see https://shelving.cc/db/INDEX
 */
export function INDEX(table: string, keys: ImmutableArray<string>, why?: string): DBIndex {
	return _createIndex(table, keys, false, why, INDEX);
}

/**
 * Declare a unique index outside a collection, on the table of a collection with this name.
 *
 * - The same as `INDEX()`, but the index rejects two rows with the same values in the keys.
 *
 * @param table The name of the collection whose table the index is on.
 * @param keys The keys of the index, in order.
 * @param why Why the index exists.
 * @returns The index.
 * @throws `RequiredError` if there are no keys, or a key is not valid.
 * @example UNIQUE("users", ["username"])
 * @see https://shelving.cc/db/UNIQUE
 */
export function UNIQUE(table: string, keys: ImmutableArray<string>, why?: string): DBIndex {
	return _createIndex(table, keys, true, why, UNIQUE);
}

/**
 * Format the keys of an index back into the `$order` syntax, e.g. `["owner", "!when", "tags[]"]`.
 *
 * @param keys The keys of an index.
 * @returns The keys as strings.
 * @example formatDBIndexKeys(POSTS.indexes[0].keys) // ["owner", "!when"]
 * @see https://shelving.cc/db/formatDBIndexKeys
 */
export function formatDBIndexKeys(keys: ImmutableArray<DBIndexKey>): ImmutableArray<string> {
	return keys.map(({ key, mode }) => {
		const path = key.join(".");
		return mode === "desc" ? `!${path}` : mode === "contains" ? `${path}[]` : path;
	});
}

/**
 * The index that a query needs: its equality keys, in any order, then its sequence keys, in order.
 *
 * @see https://shelving.cc/db/DBQueryIndex
 */
export interface DBQueryIndex {
	/** The keys of the equality filters (`key`, `key[]`, or a list of values). An index can have them in any order. */
	readonly equal: ImmutableArray<DBIndexKey>;
	/** The `$order` keys with their directions, then each range key that is not in `$order` (ascending, by name), or the key of a nearest sort. */
	readonly sequence: ImmutableArray<DBIndexKey>;
}

/**
 * Get the index that a query needs, or `undefined` if it needs none.
 *
 * - A query needs no index when it reads the whole table (no filters and no `$order`), or the table by `id`: an `id` equality filter, or only `$order: "id"`.
 * - A sort by `id` (ascending) after the other keys adds no key, e.g. `{ owner, "id>": after, $order: "id" }` needs `["owner"]`. Firestore ends every index with the id.
 * - Any other query needs an index, also a query on one key. PostgreSQL makes no index for a key on its own, so every index is declared.
 * - With a nearest sort (`key~`), every filter key is an equality key, and the sequence is the vector key.
 * - `$limit` does not change the index.
 *
 * @param query The query to read.
 * @param caller The function to name in an error.
 * @throws `RequiredError` if the query is not valid, e.g. a filter is `undefined`.
 * @example getDBQueryIndex({ owner: "dave", $order: "!when" }) // { equal: [owner], sequence: [!when] }
 * @see https://shelving.cc/db/getDBQueryIndex
 */
export function getDBQueryIndex(query: Query, caller: AnyCaller = getDBQueryIndex): DBQueryIndex | undefined {
	const filters = getQueryFilters(query, caller);
	const orders = getQueryOrders(query);
	const nearest = getQueryNearest(query, caller);
	const equal = new Map<string, DBIndexKey>();
	for (const { key, operator } of filters)
		if (_EQUAL.has(operator)) equal.set(key.join("."), { key, mode: _ARRAY.has(operator) ? "contains" : "asc" });
	if (equal.has("id")) return undefined; // The primary key finds the rows.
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
		// Firestore ends every index with the id, so a sort by `id` after the other keys needs no key of its own.
		const last = sequence.at(-1);
		if (last?.mode === "asc" && last.key.join(".") === "id") sequence.pop();
		if (!equal.size && !sequence.length) return undefined; // The whole table, or the table by id.
	}
	return { equal: Array.from(equal.values()), sequence };
}

/**
 * Does one of a list of indexes serve the index that a query needs?
 *
 * - An index with exactly the needed keys serves it: the equality keys first, in any order, then the sequence keys, in order, with the same modes.
 * - A longer index also serves a query with only equality keys, or with only one sequence key, when its first keys are the needed keys. A query on one key can read the index in either direction.
 * - Both rules work in PostgreSQL and in Firestore. Firestore serves the longer-index cases with its single-field indexes, so the keys must not be in `CollectionOptions.unindexed`: give `exact` to allow only the first rule.
 *
 * @param indexes The indexes on the table.
 * @param need The index that the query needs, from `getDBQueryIndex()`.
 * @param exact Whether only an index with exactly the needed keys serves it.
 * @example isDBQueryIndexed(POSTS.indexes, getDBQueryIndex({ owner: "dave" })) // true with an index on ["owner", "!when"]
 * @see https://shelving.cc/db/isDBQueryIndexed
 */
export function isDBQueryIndexed(indexes: ImmutableArray<DBIndex>, need: DBQueryIndex, exact = false): boolean {
	const { equal, sequence } = need;
	const prefix = !exact && (!sequence.length || (!equal.length && sequence.length === 1));
	return indexes.some(({ keys }) => {
		if (keys.length < equal.length + sequence.length || (!prefix && keys.length !== equal.length + sequence.length)) return false;
		const head = keys.slice(0, equal.length);
		for (const want of equal) {
			const path = want.key.join(".");
			if (!head.some(k => k.key.join(".") === path && (k.mode === "contains") === (want.mode === "contains"))) return false;
		}
		const single = prefix && sequence.length === 1 && !equal.length;
		return sequence.every((want, i) => {
			const k = keys[equal.length + i];
			return !!k && k.key.join(".") === want.key.join(".") && (k.mode === want.mode || (single && k.mode !== "contains"));
		});
	});
}

/**
 * Is an unknown value a `DBIndex`?
 *
 * @param value The value to check.
 * @see https://shelving.cc/db/isDBIndex
 */
export function isDBIndex(value: unknown): value is DBIndex {
	return typeof value === "object" && !!value && "name" in value && "table" in value && "keys" in value && "unique" in value;
}

/**
 * Is an index or constraint name one that shelving makes, so a migrator owns it?
 *
 * - A custom `SQLMigrator` uses it in `getIndexes()`, to find the indexes it can drop.
 *
 * @param name The index or constraint name to check.
 * @see https://shelving.cc/db/isDBIndexName
 */
export function isDBIndexName(name: string): boolean {
	return name.startsWith(_INDEX_PREFIX);
}

/** Create a named index. `INDEX()`, `UNIQUE()` and `Collection` all use it, so an index has the same name in each place. */
function _createIndex(table: string, keys: ImmutableArray<string>, unique: boolean, why: string | undefined, caller: AnyCaller): DBIndex {
	if (!keys.length) throw new RequiredError(`Index on "${table}" must have keys`, { received: keys, caller });
	const parsed = keys.map(k => _getIndexKey(table, k, caller));
	const parts = parsed.map(({ key, mode }) => (mode === "asc" ? key.join("_") : `${key.join("_")}_${mode}`));
	const name = getDBName(`${[table, ...parts].join("_")}${unique ? "_unique" : ""}`);
	return why === undefined ? { name, table, keys: parsed, unique } : { name, table, keys: parsed, unique, why };
}

/** Parse one index key in `$order` syntax, with a `[]` suffix for an array. */
function _getIndexKey(table: string, raw: string, caller: AnyCaller): DBIndexKey {
	const desc = raw.startsWith("!");
	const contains = raw.endsWith("[]");
	const path = raw.slice(desc ? 1 : 0, contains ? -2 : undefined);
	if (!path || (desc && contains)) throw new RequiredError(`Index on "${table}" has invalid key "${raw}"`, { received: raw, caller });
	return { key: splitDataPath(path), mode: desc ? "desc" : contains ? "contains" : "asc" };
}

/**
 * Get the name of an index or constraint that shelving makes, with the `shelving_` prefix, so a migrator knows that it owns it.
 *
 * - A name longer than 63 bytes (the PostgreSQL limit) is cut, and gets a hash of the full name, so two long names stay different.
 *
 * @param unprefixed The name with no prefix, e.g. `posts_owner_fkey`.
 * @returns The full name, e.g. `shelving_posts_owner_fkey`.
 * @example getDBName("posts_owner_fkey") // "shelving_posts_owner_fkey"
 * @see https://shelving.cc/db/getDBName
 */
export function getDBName(unprefixed: string): string {
	const name = `${_INDEX_PREFIX}${unprefixed}`;
	if (_ENCODER.encode(name).length <= _INDEX_MAX_BYTES) return name;
	const hash = `_${_hash(name)}`;
	let cut = name;
	while (_ENCODER.encode(cut).length > _INDEX_MAX_BYTES - hash.length) cut = cut.slice(0, -1);
	return `${cut}${hash}`;
}

/** Get the FNV-1a 32-bit hash of a string, as 8 hex characters. */
function _hash(str: string): string {
	let hash = 0x811c9dc5;
	for (let i = 0; i < str.length; i++) hash = Math.imul(hash ^ str.charCodeAt(i), 0x01000193);
	return (hash >>> 0).toString(16).padStart(8, "0");
}
