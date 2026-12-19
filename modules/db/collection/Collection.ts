import { RequiredError } from "../../error/RequiredError.js";
import { DataSchema } from "../../schema/DataSchema.js";
import { NumberSchema } from "../../schema/NumberSchema.js";
import type { Schema, Schemas } from "../../schema/Schema.js";
import { UpdatesSchema } from "../../schema/UpdatesSchema.js";
import { type ImmutableArray, isArray } from "../../util/array.js";
import type { Data, LeafDataPath } from "../../util/data.js";
import type { Identifier, Item, Items, OptionalItem } from "../../util/item.js";
import { getQueryOrders, type QueryOrder } from "../../util/query.js";
import { CollectionItemSchema } from "./CollectionItemSchema.js";
import { CollectionItemsSchema } from "./CollectionItemsSchema.js";
import { CollectionQueryItemsSchema } from "./CollectionQueryItemsSchema.js";
import { CollectionQuerySchema } from "./CollectionQuerySchema.js";

// Constants.
const _INDEX_PREFIX = "shelving_";
const _INDEX_MAX_BYTES = 63; // PostgreSQL cuts identifiers to 63 bytes.
const _ENCODER = new TextEncoder();

/**
 * Keys of an index on a collection, in order, in the same syntax as `$order` in a `Query`.
 *
 * - A key with a `!` prefix is in descending order, e.g. `"!when"`.
 *
 * @see https://shelving.cc/db/CollectionIndexKeys
 */
export type CollectionIndexKeys<T extends Data = Data> = ImmutableArray<`${LeafDataPath<T>}` | `!${LeafDataPath<T>}`>;

/**
 * Index that a collection declares in `CollectionOptions.indexes`: a list of keys, or an object with the keys and options.
 *
 * @example ["owner", "!when"]
 * @example { keys: ["username"], unique: true }
 * @see https://shelving.cc/db/CollectionIndex
 */
export type CollectionIndex<T extends Data = Data> =
	| CollectionIndexKeys<T>
	| {
			/** The keys of the index, in order. */
			readonly keys: CollectionIndexKeys<T>;
			/**
			 * Reject two rows with the same values in the index keys.
			 * @default false
			 */
			readonly unique?: boolean | undefined;
	  };

/**
 * Allowed options for `Collection`.
 *
 * @see https://shelving.cc/db/CollectionOptions
 */
export interface CollectionOptions<T extends Data = Data> {
	/**
	 * Indexes on the collection's table, that a `DBMigrator` makes and keeps.
	 * - An index on one `VectorSchema` prop is a vector index. `PostgresMigrator` makes it with HNSW, for nearest queries (`key~`).
	 * @default []
	 */
	readonly indexes?: ImmutableArray<CollectionIndex<T>> | undefined;
}

/**
 * Database index on one or more keys of a collection, as `Collection.indexes` holds it.
 *
 * - Declare indexes with `CollectionOptions.indexes`.
 * - The name starts with `shelving_`. A migrator only drops an index with this prefix, so it never drops an index that you made yourself.
 *
 * @see https://shelving.cc/db/DBIndex
 */
export interface DBIndex {
	/** Index name, made from the table, the keys, the directions and `unique`, e.g. `shelving_posts_owner_when_desc`. */
	readonly name: string;
	/** The keys of the index, in order, with their directions. */
	readonly orders: ImmutableArray<QueryOrder>;
	/** Whether the index rejects two rows with the same values. */
	readonly unique: boolean;
}

/**
 * Is an index name one that a collection makes, so a migrator owns it?
 *
 * - A custom `SQLMigrator` uses it in `getIndexes()`, to find the indexes it can drop.
 *
 * @param name The index name to check.
 * @see https://shelving.cc/db/isDBIndexName
 */
export function isDBIndexName(name: string): boolean {
	return name.startsWith(_INDEX_PREFIX);
}

/**
 * Default identifier schema (integer) used when a collection doesn't supply its own.
 *
 * @see https://shelving.cc/db/ID
 */
export const ID = new NumberSchema({
	step: 1,
	min: Number.MIN_SAFE_INTEGER,
	max: Number.MAX_SAFE_INTEGER,
	value: 0,
	one: "ID",
	title: "ID",
});

/**
 * Declarative definition of a database collection/table.
 *
 * - Pairs a collection name with an identifier schema and a data schema, so providers can validate and address items.
 * - Extends `DataSchema<T>`, so the collection itself validates an item's data, while `.item` validates the complete `id + data` item.
 * - `.updates` validates an `Updates` object for the item data, and `.query` validates a `Query` on the items.
 * - `.indexes` lists the indexes that a `DBMigrator` makes on the collection's table (see `CollectionOptions.indexes`).
 * - `.item`, `.items`, `.query` and `.queryItems` point back at the collection with `source`, so an endpoint result that uses them can hydrate a database (see `HydratingAPIProvider`).
 *
 * @example
 *  const users = new Collection("users", ID, { name: STRING, age: NUMBER });
 *  users.validate({ name: "Dave", age: 40 }); // Validates item data.
 *
 * @see https://shelving.cc/db/Collection
 */
export class Collection<N extends string = string, I extends Identifier = Identifier, T extends Data = Data> extends DataSchema<T> {
	/**
	 * Collection name (used as the table/collection key).
	 *
	 * @see https://shelving.cc/db/Collection/name
	 */
	readonly name: N;

	/**
	 * Schema for the identifier type.
	 *
	 * @see https://shelving.cc/db/Collection/id
	 */
	readonly id: Schema<I>;

	/**
	 * Schema for a complete item (id + data).
	 *
	 * @see https://shelving.cc/db/Collection/item
	 */
	readonly item: CollectionItemSchema<I, T>;

	/**
	 * Schema for a list of complete items (id + data).
	 *
	 * @see https://shelving.cc/db/Collection/items
	 */
	readonly items: CollectionItemsSchema<I, T>;

	/**
	 * Schema for a set of updates to the data of an item.
	 *
	 * @see https://shelving.cc/db/Collection/updates
	 */
	readonly updates: UpdatesSchema<T>;

	/**
	 * Schema for a query on the items.
	 *
	 * @see https://shelving.cc/db/Collection/query
	 */
	readonly query: CollectionQuerySchema<I, T>;

	/**
	 * Schema for a query and the complete list of items that answer it.
	 *
	 * @see https://shelving.cc/db/Collection/queryItems
	 */
	readonly queryItems: CollectionQueryItemsSchema<I, T>;

	/**
	 * Indexes on the collection's table, with their names.
	 *
	 * @see https://shelving.cc/db/Collection/indexes
	 */
	readonly indexes: ImmutableArray<DBIndex>;

	constructor(name: N, id: Schema<I>, data: Schemas<T> | DataSchema<T>, { indexes = [] }: CollectionOptions<T> = {}) {
		const dataSchema = data instanceof DataSchema ? data : new DataSchema({ props: data });
		super({ ...dataSchema, props: dataSchema.props });
		this.name = name;
		this.id = id;
		this.item = new CollectionItemSchema<I, T>(this);
		this.items = new CollectionItemsSchema<I, T>(this);
		this.updates = new UpdatesSchema<T>({ data: this });
		this.query = new CollectionQuerySchema<I, T>(this);
		this.queryItems = new CollectionQueryItemsSchema<I, T>(this);
		this.indexes = indexes.map(index => _getIndex(name, index));
	}

	/** Returns the collection name. */
	override toString(): string {
		return this.name;
	}
}

/**
 * Create a `Collection` from a name, an identifier schema, and a data schema.
 *
 * *Factory for `Collection`.*
 *
 * @param name Collection name used as the table/collection key.
 * @param id Schema for the identifier type.
 * @param data Data schema, or the `Schemas` props used to construct one.
 * @example COLLECTION("users", ID, { name: STRING, age: NUMBER }) // Collection<"users", number, { name: string; age: number }>
 * @example COLLECTION("posts", ID, { owner: STRING, when: NUMBER }, { indexes: [["owner", "!when"]] })
 * @see https://shelving.cc/db/COLLECTION
 */
export function COLLECTION<K extends string, I extends Identifier, T extends Data>(
	name: K,
	id: Schema<I>,
	data: Schemas<T> | DataSchema<T>,
	options?: CollectionOptions<NoInfer<T>>,
): Collection<K, I, T> {
	return new Collection(name, id, data, options);
}

/**
 * Extract the string name from a `Collection` instance.
 *
 * @see https://shelving.cc/db/CollectionName
 */
export type CollectionName<C extends Collection> = C extends Collection<infer N, infer _I, infer _T> ? N : never;

/**
 * Extract the `Identifier` type from a `Collection` instance.
 *
 * @see https://shelving.cc/db/CollectionIdentifier
 */
export type CollectionIdentifier<C extends Collection> = C extends Collection<infer _N, infer I, infer _T> ? I : never;

/**
 * Extract the `Data` type from a `Collection` instance.
 *
 * @see https://shelving.cc/db/CollectionData
 */
export type CollectionData<C extends Collection> = C extends Collection<infer _N, infer _I, infer T> ? T : never;

/**
 * Extract the `Item` type from a `Collection` instance.
 *
 * @see https://shelving.cc/db/CollectionItem
 */
export type CollectionItem<C extends Collection> = Item<CollectionIdentifier<C>, CollectionData<C>>;

/**
 * Extract the optional (possibly undefined) `Item` type from a `Collection` instance.
 *
 * @see https://shelving.cc/db/OptionalCollectionItem
 */
export type OptionalCollectionItem<C extends Collection> = OptionalItem<CollectionIdentifier<C>, CollectionData<C>>;

/**
 * Extract the array of `Item` types from a `Collection` instance.
 *
 * @see https://shelving.cc/db/CollectionItems
 */
export type CollectionItems<C extends Collection> = Items<CollectionIdentifier<C>, CollectionData<C>>;

/**
 * A readonly array of `Collection` instances, optionally narrowed to a standardised `Identifier` and `Data` type.
 *
 * @see https://shelving.cc/db/Collections
 */
export type Collections<I extends Identifier = Identifier, D extends Data = Data> = ImmutableArray<Collection<string, I, D>>;

/**
 * Extract the union of string collection names from a `Collections` type.
 *
 * @see https://shelving.cc/db/CollectionNames
 */
export type CollectionNames<C extends Collections> = C[number]["name"];

/**
 * Convert a `Collections` array type to a database-style object mapping in `{ name: data }` format.
 *
 * @see https://shelving.cc/db/CollectionsDatabase
 */
export type CollectionsDatabase<C extends Collections> = {
	[E in C[number] as E extends Collection<infer N, Identifier, Data> ? N : never]: E extends Collection<string, Identifier, infer T>
		? T
		: never;
};

/** Get a named index from an index that a collection declares. */
function _getIndex(collection: string, index: CollectionIndex): DBIndex {
	const { keys, unique = false } = isArray(index) ? { keys: index } : index;
	const orders = getQueryOrders<Data>({ $order: keys });
	if (!orders.length) throw new RequiredError(`Index on "${collection}" must have keys`, { received: index, caller: Collection });
	const parts = orders.map(({ key, direction }) => (direction === "desc" ? `${key.join("_")}_desc` : key.join("_")));
	const name = _getIndexName(`${_INDEX_PREFIX}${[collection, ...parts].join("_")}${unique ? "_unique" : ""}`);
	return { name, orders, unique };
}

/** Keep an index name within 63 bytes: cut a long name and add a hash of the full name, so two long names stay different. */
function _getIndexName(name: string): string {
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
