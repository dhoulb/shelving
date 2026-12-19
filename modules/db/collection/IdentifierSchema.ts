import { UnexpectedError } from "../../error/UnexpectedError.js";
import { NumberSchema } from "../../schema/NumberSchema.js";
import { Schema } from "../../schema/Schema.js";
import { StringSchema } from "../../schema/StringSchema.js";
import { ThroughSchema, type ThroughSchemaOptions } from "../../schema/ThroughSchema.js";
import type { ImmutableArray } from "../../util/array.js";
import type { Data } from "../../util/data.js";
import type { Identifier } from "../../util/item.js";
import { getSource } from "../../util/source.js";
import type { Collection } from "./Collection.js";
import { getDBName } from "./DBIndex.js";

/**
 * Schema for a string id: 1 to 36 characters of a-z, A-Z, 0-9 and `-`.
 *
 * - It rejects other characters. It does not remove them, because a changed id points at a different row.
 * - `addItem()` makes string ids with `getRandomKey(20)` on every provider.
 * - A slug fits, and so does a UUID with its hyphens (36 characters).
 *
 * @example const USERS = COLLECTION("users", STRING_ID, { name: STRING });
 * @see https://shelving.cc/db/STRING_ID
 */
export const STRING_ID = new StringSchema({ one: "ID", title: "ID", min: 1, max: 36, match: /^[a-zA-Z0-9-]+$/ });

/**
 * Schema for an integer id: a whole number from 1 to 2,147,483,647.
 *
 * - The maximum is the maximum of a PostgreSQL `integer`, so the id fits the identity column that `PostgresMigrator` makes.
 * - `addItem()` gets the id from the database, or makes a random one in memory.
 *
 * @example const ORDERS = COLLECTION("orders", INTEGER_ID, { total: NUMBER });
 * @see https://shelving.cc/db/INTEGER_ID
 */
export const INTEGER_ID = new NumberSchema({ one: "ID", title: "ID", step: 1, min: 1, max: 2147483647 });

/**
 * Constant for "this collection" in a `STRING_ID` collection, for a prop that holds the id of a row in the same collection, e.g. `ID(STRING_SELF)` for a parent.
 *
 * - Use it in `ID()`, `FOREIGN()` or `CASCADE()`. A collection does not exist yet when its own props are made, so it can not name itself.
 * - The `Collection` constructor binds it to itself. It throws if the collection's ids are numbers: use `INTEGER_SELF` there.
 *
 * @example const FOLDERS = COLLECTION("folders", STRING_ID, { parent: NULLABLE(CASCADE(STRING_SELF)) });
 * @see https://shelving.cc/db/STRING_SELF
 */
export const STRING_SELF: unique symbol = Symbol("STRING_SELF");

/**
 * Constant for "this collection" in an `INTEGER_ID` collection, for a prop that holds the id of a row in the same collection, e.g. `ID(INTEGER_SELF)` for a parent.
 *
 * - Use it in `ID()`, `FOREIGN()` or `CASCADE()`. A collection does not exist yet when its own props are made, so it can not name itself.
 * - The `Collection` constructor binds it to itself. It throws if the collection's ids are strings: use `STRING_SELF` there.
 *
 * @example const ORDERS = COLLECTION("orders", INTEGER_ID, { replaces: NULLABLE(ID(INTEGER_SELF)) });
 * @see https://shelving.cc/db/INTEGER_SELF
 */
export const INTEGER_SELF: unique symbol = Symbol("INTEGER_SELF");

/**
 * Constant for "this collection": `STRING_SELF` or `INTEGER_SELF`.
 *
 * @see https://shelving.cc/db/Self
 */
export type Self = typeof STRING_SELF | typeof INTEGER_SELF;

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
export interface IdentifierSchemaOptions<I extends Identifier> extends Omit<ThroughSchemaOptions<I>, "source"> {
	/** The value schema of the collection's ids. Leave it out for `STRING_SELF` and `INTEGER_SELF`: the collection gives it when it binds the identifier. */
	readonly source?: Schema<I> | undefined;
	/** The collection that the identifiers belong to, or `STRING_SELF` / `INTEGER_SELF` for the collection that the prop is in. */
	readonly collection: Collection<string, I, Data> | Self;
	/**
	 * Make the identifier a foreign key (see `IdentifierForeign`).
	 * @default undefined
	 */
	readonly foreign?: IdentifierForeign | undefined;
}

/**
 * Schema for the identifier of a row in a collection.
 *
 * - It validates with its source, the value schema of the collection's ids (e.g. `STRING_ID` or `INTEGER_ID`).
 * - `collection` is the collection that the ids belong to. `Collection.id` is the identifier schema of the collection itself.
 * - `foreign` makes it a foreign key (see `IdentifierForeign`). A `DBMigrator` makes the foreign key, and `ConstraintsDBProvider` checks it.
 * - Make one with `ID()`, `FOREIGN()` or `CASCADE()`. Use `STRING_SELF` or `INTEGER_SELF` for the collection that the prop is in.
 *
 * @example const OWNER = new IdentifierSchema({ source: STRING_ID, collection: USERS, foreign: true });
 * @see https://shelving.cc/db/IdentifierSchema
 */
export class IdentifierSchema<I extends Identifier = Identifier> extends ThroughSchema<I> {
	/**
	 * The collection that the identifiers belong to.
	 * @see https://shelving.cc/db/IdentifierSchema/collection
	 */
	get collection(): Collection<string, I, Data> {
		if (!this._collection)
			throw new UnexpectedError("STRING_SELF or INTEGER_SELF identifier is not in a collection", { caller: this.validate });
		return this._collection;
	}
	private _collection: Collection<string, I, Data> | undefined;
	private readonly _self: Self | undefined;

	/**
	 * Whether the identifier is a foreign key, and what a delete of its target does (see `IdentifierForeign`).
	 * @see https://shelving.cc/db/IdentifierSchema/foreign
	 */
	readonly foreign: IdentifierForeign | undefined;

	constructor({ collection, foreign, source, ...options }: IdentifierSchemaOptions<I>) {
		// A `STRING_SELF` or `INTEGER_SELF` identifier has no source until its collection binds it, so its source is a placeholder until then.
		const self = collection === STRING_SELF || collection === INTEGER_SELF ? collection : undefined;
		super({ ...options, source: source ?? (self ? UNBOUND : _noSource()) });
		this._collection = self ? undefined : (collection as Collection<string, I, Data>); // `as` needed: TypeScript does not narrow from `self`.
		this._self = self;
		this.foreign = foreign;
	}

	/**
	 * Bind a `STRING_SELF` or `INTEGER_SELF` identifier to the collection that its prop is in. The `Collection` constructor calls it, so you do not need to.
	 * @see https://shelving.cc/db/IdentifierSchema/bind
	 */
	bind(collection: Collection<string, I, Data>): void {
		if (this._collection) return;
		const integer = !!getSource(NumberSchema, collection.id);
		if (integer !== (this._self === INTEGER_SELF))
			throw new UnexpectedError(
				`Collection "${collection.name}" has ${integer ? "integer" : "string"} ids, so use ${integer ? "INTEGER_SELF" : "STRING_SELF"}`,
				{
					received: this._self?.description,
					caller: this.bind,
				},
			);
		this._collection = collection;
		(this as { source: Schema<I> }).source = collection.id.source; // `as` needed: `source` is set one time, before any validation.
	}
}

/** Placeholder source of a `STRING_SELF` or `INTEGER_SELF` identifier that is not in a collection yet. */
class UnboundSchema extends Schema<never> {
	validate(): never {
		throw new UnexpectedError("STRING_SELF or INTEGER_SELF identifier is not in a collection", { caller: this.validate });
	}
}
const UNBOUND = new UnboundSchema({});

function _noSource(): never {
	throw new UnexpectedError("IdentifierSchema needs a source");
}

/**
 * Create an `IdentifierSchema` for the id of a row in a collection, with no foreign key.
 *
 * Sugar factory for `IdentifierSchema`.
 *
 * - It validates like the collection's own ids, and has the same type.
 * - Use it for a link that the database does not check, e.g. an id in a list, or an id in nested data.
 *
 * @param collection The collection that the ids belong to, or `STRING_SELF` / `INTEGER_SELF` for the collection that the prop is in.
 * @example const POSTS = COLLECTION("posts", STRING_ID, { owner: ID(USERS) });
 * @see https://shelving.cc/db/ID
 */
export function ID(collection: typeof STRING_SELF): IdentifierSchema<string>;
export function ID(collection: typeof INTEGER_SELF): IdentifierSchema<number>;
export function ID<I extends Identifier>(collection: Collection<string, I, Data>): IdentifierSchema<I>;
export function ID(collection: Collection<string, Identifier, Data> | Self): IdentifierSchema<Identifier> {
	return new IdentifierSchema({ source: typeof collection === "symbol" ? undefined : collection.id.source, collection });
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
 * @param collection The collection that the ids belong to, or `STRING_SELF` / `INTEGER_SELF` for the collection that the prop is in.
 * @example const POSTS = COLLECTION("posts", STRING_ID, { owner: FOREIGN(USERS) }, { indexes: [["owner"]] });
 * @see https://shelving.cc/db/FOREIGN
 */
export function FOREIGN(collection: typeof STRING_SELF): IdentifierSchema<string>;
export function FOREIGN(collection: typeof INTEGER_SELF): IdentifierSchema<number>;
export function FOREIGN<I extends Identifier>(collection: Collection<string, I, Data>): IdentifierSchema<I>;
export function FOREIGN(collection: Collection<string, Identifier, Data> | Self): IdentifierSchema<Identifier> {
	return new IdentifierSchema({ source: typeof collection === "symbol" ? undefined : collection.id.source, collection, foreign: true });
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
 * @param collection The collection that the ids belong to, or `STRING_SELF` / `INTEGER_SELF` for the collection that the prop is in.
 * @example const POSTS = COLLECTION("posts", STRING_ID, { owner: CASCADE(USERS) }, { indexes: [["owner"]] });
 * @see https://shelving.cc/db/CASCADE
 */
export function CASCADE(collection: typeof STRING_SELF): IdentifierSchema<string>;
export function CASCADE(collection: typeof INTEGER_SELF): IdentifierSchema<number>;
export function CASCADE<I extends Identifier>(collection: Collection<string, I, Data>): IdentifierSchema<I>;
export function CASCADE(collection: Collection<string, Identifier, Data> | Self): IdentifierSchema<Identifier> {
	return new IdentifierSchema({
		source: typeof collection === "symbol" ? undefined : collection.id.source,
		collection,
		foreign: "cascade",
	});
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
