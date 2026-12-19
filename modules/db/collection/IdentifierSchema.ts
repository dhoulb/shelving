import type { Schema } from "../../schema/Schema.js";
import { ThroughSchema, type ThroughSchemaOptions } from "../../schema/ThroughSchema.js";
import type { ImmutableArray } from "../../util/array.js";
import type { Data } from "../../util/data.js";
import type { Identifier } from "../../util/item.js";
import { getSource } from "../../util/source.js";
import type { Collection } from "./Collection.js";
import { getDBName } from "./DBIndex.js";

/**
 * What a database does with an identifier that points at another row.
 *
 * - `true` is a foreign key. A write needs the target row to exist, and a delete of a target that rows point at fails.
 * - `"cascade"` is a foreign key that deletes the rows that point at a target when the target is deleted.
 *
 * @see https://shelving.cc/db/IdentifierForeign
 */
export type IdentifierForeign = true | "cascade";

/**
 * Allowed options for `IdentifierSchema`.
 *
 * @see https://shelving.cc/db/IdentifierSchemaOptions
 */
export interface IdentifierSchemaOptions<I extends Identifier> extends ThroughSchemaOptions<I> {
	/** The collection that the identifiers belong to. */
	readonly collection: Collection<string, I, Data>;
	/**
	 * Make the identifier a foreign key (see `IdentifierForeign`).
	 * @default undefined
	 */
	readonly foreign?: IdentifierForeign | undefined;
}

/**
 * Schema for the identifier of a row in a collection.
 *
 * - It validates with its source, the value schema of the collection's ids (e.g. `KEY` or `POSITIVE_INTEGER`).
 * - `collection` is the collection that the ids belong to. `Collection.id` is the identifier schema of the collection itself.
 * - `foreign` makes it a foreign key (see `IdentifierForeign`). A `DBMigrator` makes the foreign key, and `ConstraintsDBProvider` checks it.
 * - Make one with `ID()`, `FOREIGN()` or `CASCADE()`.
 *
 * @example const OWNER = new IdentifierSchema({ source: KEY, collection: USERS, foreign: true });
 * @see https://shelving.cc/db/IdentifierSchema
 */
export class IdentifierSchema<I extends Identifier = Identifier> extends ThroughSchema<I> {
	/**
	 * The collection that the identifiers belong to.
	 * @see https://shelving.cc/db/IdentifierSchema/collection
	 */
	readonly collection: Collection<string, I, Data>;

	/**
	 * Whether the identifier is a foreign key, and what a delete of its target does (see `IdentifierForeign`).
	 * @see https://shelving.cc/db/IdentifierSchema/foreign
	 */
	readonly foreign: IdentifierForeign | undefined;

	constructor({ collection, foreign, ...options }: IdentifierSchemaOptions<I>) {
		super(options);
		this.collection = collection;
		this.foreign = foreign;
	}
}

/**
 * Create an `IdentifierSchema` for the id of a row in a collection, with no foreign key.
 *
 * Sugar factory for `IdentifierSchema`.
 *
 * - It validates like the collection's own ids, and has the same type.
 * - Use it for a link that the database does not check, e.g. an id in a list, or an id in nested data.
 *
 * @param collection The collection that the ids belong to.
 * @example const POSTS = COLLECTION("posts", KEY, { owner: ID(USERS) });
 * @see https://shelving.cc/db/ID
 */
export function ID<I extends Identifier>(collection: Collection<string, I, Data>): IdentifierSchema<I> {
	return new IdentifierSchema({ source: collection.id.source, collection });
}

/**
 * Create an `IdentifierSchema` for a foreign key: the id of a row in a collection that must exist.
 *
 * Sugar factory for `IdentifierSchema`.
 *
 * - A write needs the target row to exist.
 * - A delete of a target that rows point at fails (`ON DELETE NO ACTION`).
 * - It validates like the collection's own ids, and has the same type.
 *
 * @param collection The collection that the ids belong to.
 * @example const POSTS = COLLECTION("posts", KEY, { owner: FOREIGN(USERS) }, { indexes: [["owner"]] });
 * @see https://shelving.cc/db/FOREIGN
 */
export function FOREIGN<I extends Identifier>(collection: Collection<string, I, Data>): IdentifierSchema<I> {
	return new IdentifierSchema({ source: collection.id.source, collection, foreign: true });
}

/**
 * Create an `IdentifierSchema` for a foreign key that deletes the row when its target is deleted.
 *
 * Sugar factory for `IdentifierSchema`.
 *
 * - A write needs the target row to exist.
 * - A delete of the target deletes the rows that point at it (`ON DELETE CASCADE`).
 * - It validates like the collection's own ids, and has the same type.
 *
 * @param collection The collection that the ids belong to.
 * @example const POSTS = COLLECTION("posts", KEY, { owner: CASCADE(USERS) }, { indexes: [["owner"]] });
 * @see https://shelving.cc/db/CASCADE
 */
export function CASCADE<I extends Identifier>(collection: Collection<string, I, Data>): IdentifierSchema<I> {
	return new IdentifierSchema({ source: collection.id.source, collection, foreign: "cascade" });
}

/**
 * Foreign key on a collection's table, as `getDBForeignKeys()` returns it.
 *
 * @see https://shelving.cc/db/DBForeignKey
 */
export interface DBForeignKey {
	/** The name of the foreign key constraint, e.g. `shelving_posts_owner_fkey`. */
	readonly name: string;
	/** The name of the table that has the foreign key. */
	readonly table: string;
	/** The prop that holds the id. */
	readonly key: string;
	/** The collection that the id points at. */
	readonly collection: Collection<string, Identifier, Data>;
	/** What a delete of the target does. */
	readonly foreign: IdentifierForeign;
}

/**
 * Get the foreign keys of a collection: each top-level prop that is a `FOREIGN()` or `CASCADE()` identifier.
 *
 * - A prop can be `NULLABLE()` or `OPTIONAL()`. A `null` value points at nothing.
 * - An id in an array or in nested data is not a foreign key. It is a link only.
 *
 * @param collection The collection to read the props of.
 * @returns One `DBForeignKey` for each foreign key prop, in prop order.
 * @example getDBForeignKeys(POSTS) // [{ name: "shelving_posts_owner_fkey", table: "posts", key: "owner", collection: USERS, foreign: true }]
 * @see https://shelving.cc/db/getDBForeignKeys
 */
export function getDBForeignKeys(collection: Collection<string, Identifier, Data>): ImmutableArray<DBForeignKey> {
	const keys: DBForeignKey[] = [];
	for (const [key, schema] of Object.entries<Schema<unknown>>(collection.props)) {
		const identifier = getSource(IdentifierSchema, schema);
		if (identifier?.foreign) {
			const { collection: target, foreign } = identifier;
			const name = getDBName(`${collection.name}_${key}_fkey`);
			keys.push({ name, table: collection.name, key, collection: target, foreign });
		}
	}
	return keys;
}
