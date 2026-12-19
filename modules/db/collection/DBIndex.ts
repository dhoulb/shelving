import { RequiredError } from "../../error/RequiredError.js";
import type { ImmutableArray } from "../../util/array.js";
import { splitDataPath } from "../../util/data.js";
import type { AnyCaller } from "../../util/function.js";
import type { Segments } from "../../util/string.js";

// Constants.
const _INDEX_PREFIX = "shelving_";
const _INDEX_MAX_BYTES = 63; // PostgreSQL cuts identifiers to 63 bytes.
const _ENCODER = new TextEncoder();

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
