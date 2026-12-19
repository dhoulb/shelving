import { RequiredError } from "../../error/RequiredError.js";
import { ArraySchema } from "../../schema/ArraySchema.js";
import { DataSchema } from "../../schema/DataSchema.js";
import { DictionarySchema } from "../../schema/DictionarySchema.js";
import type { Schema, Schemas } from "../../schema/Schema.js";
import { ThroughSchema } from "../../schema/ThroughSchema.js";
import { UpdatesSchema } from "../../schema/UpdatesSchema.js";
import { type ImmutableArray, isArray } from "../../util/array.js";
import type { Data, LeafData, LeafDataPath } from "../../util/data.js";
import type { ImmutableDictionary } from "../../util/dictionary.js";
import type { AnyCaller } from "../../util/function.js";
import type { Identifier, Item, Items, OptionalItem } from "../../util/item.js";
import type { Query } from "../../util/query.js";
import type { ValidatorsType } from "../../util/validate.js";
import { CollectionItemSchema } from "./CollectionItemSchema.js";
import { CollectionItemsSchema } from "./CollectionItemsSchema.js";
import { CollectionQueryItemsSchema } from "./CollectionQueryItemsSchema.js";
import { CollectionQuerySchema } from "./CollectionQuerySchema.js";
import { type DBIndex, INDEX, UNIQUE } from "./DBIndex.js";
import { IdentifierSchema, type SelfIdentifier } from "./IdentifierSchema.js";

/**
 * Keys of an index on a collection, in order, in the same syntax as `$order` in a `Query`.
 *
 * - A key with a `!` prefix is in descending order, e.g. `"!when"`.
 * - A key with a `[]` suffix indexes each item of an array prop, for `key[]` filters, e.g. `"tags[]"`.
 *
 * @see https://shelving.cc/db/CollectionIndexKeys
 */
export type CollectionIndexKeys<T extends Data = Data> = ImmutableArray<
	| `${LeafDataPath<T>}`
	| `!${LeafDataPath<T>}`
	| { [K in LeafDataPath<T>]: LeafData<T>[K] extends ImmutableArray ? `${K}[]` : never }[LeafDataPath<T>]
>;

/**
 * Index that a collection declares in `CollectionOptions.indexes`: a list of keys, or an object with the keys and options.
 *
 * @example ["owner", "!when"]
 * @example { keys: ["username"], unique: true, why: "Find a user by username." }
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
			/** Why the index exists, e.g. the query that needs it. */
			readonly why?: string | undefined;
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
	/**
	 * Keys that no query reads, so the database does not index them, with why for each, e.g. `{ events: "No query reads it." }`.
	 * - `getFirestoreIndexes()` lists them as fields with no single-field indexes, which makes writes cheaper.
	 * - `ConstraintsDBProvider` rejects a query that filters or sorts on one of them, unless a declared index covers it.
	 * @default {}
	 */
	readonly unindexed?: { readonly [K in LeafDataPath<T>]?: string } | undefined;
}

/**
 * Declarative definition of a database collection/table.
 *
 * - Pairs a collection name with a value schema for its ids and a data schema, so providers can validate and address items.
 * - `.id` is an `IdentifierSchema` that wraps the value schema and points at the collection. Use `ID()` or `FOREIGN()` for a prop that holds the id of a row in a collection.
 * - The type parameter `P` keeps the props schemas that `COLLECTION()` was given, so types can follow an id prop to its target (see `getJoinedQuery()`).
 * - Extends `DataSchema<T>`, so the collection itself validates an item's data, while `.item` validates the complete `id + data` item.
 * - `.updates` validates an `Updates` object for the item data, and `.query` validates a `Query` on the items.
 * - `.indexes` lists the indexes that a `DBMigrator` makes on the collection's table, and `.unindexed` the keys that no query reads (see `CollectionOptions`).
 * - `.item`, `.items`, `.query` and `.queryItems` point back at the collection with `source`, so an endpoint result that uses them can hydrate a database (see `HydratingAPIProvider`).
 *
 * @example
 *  const users = new Collection("users", STRING_ID, { name: STRING, age: NUMBER });
 *  users.validate({ name: "Dave", age: 40 }); // Validates item data.
 *
 * @see https://shelving.cc/db/Collection
 */
export class Collection<
	N extends string = string,
	I extends Identifier = Identifier,
	T extends Data = Data,
	P extends Schemas = Schemas<T>,
> extends DataSchema<T> {
	declare readonly props: Schemas<T> & P;

	/**
	 * Collection name (used as the table/collection key).
	 *
	 * @see https://shelving.cc/db/Collection/name
	 */
	readonly name: N;

	/**
	 * Schema for the ids of the collection's items: an `IdentifierSchema` with the value schema as its source, and this collection as its `collection`.
	 *
	 * @see https://shelving.cc/db/Collection/id
	 */
	readonly id: IdentifierSchema<I>;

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

	/**
	 * Keys that no query reads, so the database does not index them, with why for each.
	 *
	 * @see https://shelving.cc/db/Collection/unindexed
	 */
	readonly unindexed: ImmutableDictionary<string>;

	constructor(name: N, id: Schema<I>, data: Schemas<T> | DataSchema<T>, { indexes = [], unindexed = {} }: CollectionOptions<T> = {}) {
		const dataSchema = data instanceof DataSchema ? data : new DataSchema({ props: data });
		super({ ...dataSchema, props: dataSchema.props });
		this.name = name;
		this.id = new IdentifierSchema<I>({ source: id, collection: this });
		for (const prop of Object.values<Schema<unknown>>(this.props)) _bindSelf(prop, this as Collection<string, Identifier, Data>); // Bind `SELF` and `SELF` identifiers once `this.id` exists.
		this.item = new CollectionItemSchema<I, T>(this);
		this.items = new CollectionItemsSchema<I, T>(this);
		this.updates = new UpdatesSchema<T>({ data: this });
		this.query = new CollectionQuerySchema<I, T>(this);
		this.queryItems = new CollectionQueryItemsSchema<I, T>(this);
		this.indexes = indexes.map(index => _getIndex(name, index));
		this.unindexed = unindexed as ImmutableDictionary<string>; // `as` needed: the keys are only typed for the caller.
	}

	/** Returns the collection name. */
	override toString(): string {
		return this.name;
	}
}

/**
 * Replace the placeholder id type of each `SELF` prop with the collection's own id type `I`.
 *
 * - It reads top-level props, and arrays of ids in top-level props. A `SELF` id deeper in nested data keeps the placeholder type.
 *
 * @see https://shelving.cc/db/ResolveSelf
 */
export type ResolveSelf<T extends Data, I extends Identifier> = { readonly [K in keyof T]: _ResolveSelfValue<T[K], I> };
type _ResolveSelfValue<X, I> = X extends SelfIdentifier
	? I
	: X extends ImmutableArray<infer V>
		? V extends SelfIdentifier
			? ImmutableArray<I>
			: X
		: X;

/**
 * Create a `Collection` from a name, a value schema for its ids, and a data schema.
 *
 * Sugar factory for `Collection`.
 *
 * @param name Collection name used as the table/collection key.
 * @param id Value schema for the ids, e.g. `STRING_ID` for string ids or `INTEGER_ID` for number ids.
 * @param data Data schema, or the `Schemas` props used to construct one.
 * @example COLLECTION("users", STRING_ID, { name: STRING, age: NUMBER }) // Collection<"users", string, { name: string; age: number }>
 * @example COLLECTION("posts", STRING_ID, { owner: FOREIGN(USERS), when: NUMBER }, { indexes: [["owner", "!when"]] })
 * @see https://shelving.cc/db/COLLECTION
 */
export function COLLECTION<K extends string, I extends Identifier, P extends Schemas>(
	name: K,
	id: Schema<I>,
	data: P,
	options?: CollectionOptions<NoInfer<ResolveSelf<ValidatorsType<P>, I>>>,
): Collection<K, I, ResolveSelf<ValidatorsType<P>, I>, P>;
export function COLLECTION<K extends string, I extends Identifier, T extends Data>(
	name: K,
	id: Schema<I>,
	data: DataSchema<T>,
	options?: CollectionOptions<NoInfer<T>>,
): Collection<K, I, T>;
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
 * The `Query` type for the items of a `Collection` instance.
 *
 * - Give a function that builds a query this return type, e.g. `function getPostsQuery(user: string): CollectionQuery<typeof POSTS>`. The type names the collection, so `getDBLintPlugin()` can check the query against its indexes.
 *
 * @see https://shelving.cc/db/CollectionQuery
 */
export type CollectionQuery<C extends Collection> = Query<CollectionItem<C>>;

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

/**
 * Something that declares database structure: a collection (with its own indexes), or an index outside a collection (see `INDEX()`).
 *
 * @see https://shelving.cc/db/DBDeclaration
 */
export type DBDeclaration = Collection<string, Identifier, Data> | DBIndex;

/**
 * One collection and every index on its table, as `getDBTables()` returns it.
 *
 * @see https://shelving.cc/db/DBTable
 */
export interface DBTable {
	/** The collection whose table it is. */
	readonly collection: Collection<string, Identifier, Data>;
	/** The indexes on the table: the collection's own indexes, then the indexes declared outside it, with no two of the same name. */
	readonly indexes: ImmutableArray<DBIndex>;
}

/**
 * Get each collection in a list of collections and indexes, with every index on its table.
 *
 * - An index declared outside a collection (see `INDEX()`) joins the collection with the same name as its table.
 * - The first collection with a name wins, and an index with the same name as another index is only listed one time.
 *
 * @param declarations The collections and the indexes outside them.
 * @returns One `DBTable` for each collection, in order.
 * @throws `RequiredError` if an index is on a table that no collection in the list has, because the index needs the collection's schema.
 * @example getDBTables([POSTS, USERS, INDEX("posts", ["owner", "!when"])])
 * @see https://shelving.cc/db/getDBTables
 */
export function getDBTables(declarations: ImmutableArray<DBDeclaration>, caller: AnyCaller = getDBTables): ImmutableArray<DBTable> {
	const tables = new Map<string, { collection: Collection<string, Identifier, Data>; indexes: Map<string, DBIndex> }>();
	for (const d of declarations)
		if (d instanceof Collection && !tables.has(d.name))
			tables.set(d.name, { collection: d, indexes: new Map(d.indexes.map(i => [i.name, i])) });
	for (const d of declarations) {
		if (d instanceof Collection) continue;
		const table = tables.get(d.table);
		if (!table) throw new RequiredError(`Index "${d.name}" must be on a given collection`, { received: d.table, caller });
		if (!table.indexes.has(d.name)) table.indexes.set(d.name, d);
	}
	return Array.from(tables.values(), ({ collection, indexes }) => ({ collection, indexes: Array.from(indexes.values()) }));
}

/** Get a named index from an index that a collection declares. */
function _getIndex(collection: string, index: CollectionIndex): DBIndex {
	const { keys, unique = false, why } = isArray(index) ? { keys: index, why: undefined } : index;
	return (unique ? UNIQUE : INDEX)(collection, keys, why);
}

/**
 * Bind each `SELF` or `SELF` identifier in a schema, its sources, its array and dictionary items, and its data props, to a collection.
 */
function _bindSelf(schema: Schema<unknown>, collection: Collection<string, Identifier, Data>): void {
	if (schema instanceof IdentifierSchema) schema.bind(collection);
	else if (schema instanceof ThroughSchema) _bindSelf(schema.source, collection);
	else if (schema instanceof ArraySchema || schema instanceof DictionarySchema) _bindSelf(schema.items, collection);
	else if (schema instanceof DataSchema) for (const prop of Object.values<Schema<unknown>>(schema.props)) _bindSelf(prop, collection);
}
