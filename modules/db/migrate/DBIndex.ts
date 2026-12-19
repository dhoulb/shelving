import { RequiredError } from "../../error/RequiredError.js";
import type { ImmutableArray } from "../../util/array.js";
import type { Data, LeafDataPath } from "../../util/data.js";
import type { Identifier } from "../../util/item.js";
import { getQueryOrders, type QueryOrder } from "../../util/query.js";
import type { Collection } from "../collection/Collection.js";

// Constants.
const _PREFIX = "shelving_";
const _MAX_BYTES = 63; // PostgreSQL cuts identifiers to 63 bytes.
const _ENCODER = new TextEncoder();

/**
 * Allowed options for `INDEX()`.
 *
 * @see https://shelving.cc/db/DBIndexOptions
 */
export interface DBIndexOptions {
	/**
	 * Reject two rows with the same values in the index keys.
	 * @default false
	 */
	readonly unique?: boolean | undefined;
}

/**
 * Database index on one or more keys of a collection, that a `DBMigrator` makes and keeps.
 *
 * - Make one with `INDEX()`.
 * - The name starts with `shelving_`. A migrator only drops an index with this prefix, so it never drops an index that you made yourself.
 *
 * @see https://shelving.cc/db/DBIndex
 */
export interface DBIndex {
	/** Index name, made from the table, the keys, the directions and `unique`, e.g. `shelving_posts_owner_when_desc`. */
	readonly name: string;
	/** The collection whose table the index is on. */
	readonly collection: Collection<string, Identifier, Data>;
	/** The keys of the index, in order, with their directions. */
	readonly orders: ImmutableArray<QueryOrder>;
	/** Whether the index rejects two rows with the same values. */
	readonly unique: boolean;
}

/**
 * Something that `DBMigrator.migrate()` makes: the table for a collection, or an index.
 *
 * @see https://shelving.cc/db/DBMigratorItem
 */
export type DBMigratorItem = Collection<string, Identifier, Data> | DBIndex;

/**
 * Is an unknown value a `DBIndex`?
 *
 * @param value The value to check.
 * @see https://shelving.cc/db/isDBIndex
 */
export function isDBIndex(value: unknown): value is DBIndex {
	return typeof value === "object" && !!value && "name" in value && "collection" in value && "orders" in value;
}

/**
 * Define an index on a collection, with keys in the same syntax as `$order` in a `Query`.
 *
 * - A key with a `!` prefix is in descending order, e.g. `"!when"`.
 * - Give the index to `DBMigrator.migrate()` with the collections, e.g. `migrator.migrate(POSTS, INDEX(POSTS, ["owner", "!when"]))`.
 * - An index on one `VectorSchema` prop is a vector index. `PostgresMigrator` makes it with HNSW, for nearest queries (`key~`).
 *
 * @param collection The collection whose table the index is on.
 * @param keys The keys of the index, in order.
 * @returns The index definition.
 * @throws `RequiredError` if there are no keys.
 * @example INDEX(POSTS, ["owner", "!when"], { unique: true })
 * @see https://shelving.cc/db/INDEX
 */
export function INDEX<T extends Data>(
	collection: Collection<string, Identifier, T>,
	keys: ImmutableArray<`${LeafDataPath<T>}` | `!${LeafDataPath<T>}`>,
	{ unique = false }: DBIndexOptions = {},
): DBIndex {
	const orders = getQueryOrders<Data>({ $order: keys });
	if (!orders.length) throw new RequiredError("Index must have keys", { received: keys, caller: INDEX });
	const parts = orders.map(({ key, direction }) => (direction === "desc" ? `${key.join("_")}_desc` : key.join("_")));
	const name = _getName(`${_PREFIX}${[collection.name, ...parts].join("_")}${unique ? "_unique" : ""}`);
	return { name, collection: collection as Collection<string, Identifier, Data>, orders, unique }; // `as` needed: `T` is only for the keys.
}

/**
 * Is an index name one that `INDEX()` makes, so a migrator owns it?
 *
 * @param name The index name to check.
 * @see https://shelving.cc/db/isDBIndexName
 */
export function isDBIndexName(name: string): boolean {
	return name.startsWith(_PREFIX);
}

/** Keep a name within 63 bytes: cut a long name and add a hash of the full name, so two long names stay different. */
function _getName(name: string): string {
	if (_ENCODER.encode(name).length <= _MAX_BYTES) return name;
	const hash = `_${_hash(name)}`;
	let cut = name;
	while (_ENCODER.encode(cut).length > _MAX_BYTES - hash.length) cut = cut.slice(0, -1);
	return `${cut}${hash}`;
}

/** Get the FNV-1a 32-bit hash of a string, as 8 hex characters. */
function _hash(str: string): string {
	let hash = 0x811c9dc5;
	for (let i = 0; i < str.length; i++) hash = Math.imul(hash ^ str.charCodeAt(i), 0x01000193);
	return (hash >>> 0).toString(16).padStart(8, "0");
}
