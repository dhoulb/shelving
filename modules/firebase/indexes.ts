import { type Collection, type DBDeclaration, getDBTables } from "../db/collection/Collection.js";
import type { DBIndex } from "../db/collection/DBIndex.js";
import { RequiredError } from "../error/RequiredError.js";
import { UnsupportedError } from "../error/UnsupportedError.js";
import { ArraySchema } from "../schema/ArraySchema.js";
import { DataSchema } from "../schema/DataSchema.js";
import { DictionarySchema } from "../schema/DictionarySchema.js";
import type { Schema } from "../schema/Schema.js";
import { StringSchema } from "../schema/StringSchema.js";
import { VectorSchema } from "../schema/VectorSchema.js";
import type { ImmutableArray } from "../util/array.js";
import type { Data } from "../util/data.js";
import type { Identifier } from "../util/item.js";
import { getSource } from "../util/source.js";
import type { Segments } from "../util/string.js";

// Constants.
const _VECTOR_MAX = 2048; // Firestore's largest vector index dimension.
const _TEXT_MAX = 500; // A string with a bigger `max` is long text.

/**
 * One field of a Firestore composite index, as `getFirestoreIndexes()` returns it.
 *
 * - `order` is a sorted field, `array` is an `array-contains` field, and `vector` is a vector field with its number of dimensions.
 *
 * @see https://shelving.cc/firebase/FirestoreIndexField
 */
export type FirestoreIndexField =
	| { readonly field: string; readonly order: "ASCENDING" | "DESCENDING" }
	| { readonly field: string; readonly array: "CONTAINS" }
	| { readonly field: string; readonly vector: number };

/**
 * Firestore composite index, as `getFirestoreIndexes()` returns it.
 *
 * @see https://shelving.cc/firebase/FirestoreIndex
 */
export interface FirestoreIndex {
	/** The name of the index, the same as `DBIndex.name`. Use it as a stable key, e.g. in Terraform. */
	readonly name: string;
	/** Why the index exists, from `DBIndex.why`. */
	readonly why?: string | undefined;
	/** The collection that the index is on. */
	readonly collection: string;
	/** The fields of the index, in order. */
	readonly fields: ImmutableArray<FirestoreIndexField>;
}

/**
 * Firestore field with its single-field indexes turned off, as `getFirestoreIndexes()` returns it.
 *
 * @see https://shelving.cc/firebase/FirestoreExemption
 */
export interface FirestoreExemption {
	/** The collection that the field is in. */
	readonly collection: string;
	/** The path of the field, with dots for a nested field. */
	readonly field: string;
	/** Why no query reads the field, from `CollectionOptions.unindexed` or the rule that exempts it. */
	readonly why: string;
}

/**
 * Firestore index config, as `getFirestoreIndexes()` returns it.
 *
 * @see https://shelving.cc/firebase/FirestoreIndexConfig
 */
export interface FirestoreIndexConfig {
	/** The composite indexes to make. */
	readonly indexes: ImmutableArray<FirestoreIndex>;
	/** The fields to make with no single-field indexes. */
	readonly fields: ImmutableArray<FirestoreExemption>;
}

/**
 * Get the Firestore index config for a set of collections and indexes, as plain data you can save as JSON (e.g. for Terraform).
 *
 * - `"key"` is an `ASCENDING` field, `"!key"` is `DESCENDING`, `"key[]"` is an `array-contains` field, and a `VectorSchema` prop is a vector field. The `id` key is `__name__`.
 * - Firestore makes a single-field index for each field on its own, so an index with one key is left out. An index on one vector is kept, because Firestore never makes a vector index on its own.
 * - Firestore adds `__name__` before a vector field, so the config lists it too, and a plan does not want to replace the index.
 * - The `fields` list has the fields with no single-field indexes. Every query has a declared index (see `ConstraintsDBProvider`), so a prop that no declared index reads does not need them. These props are in the list:
 *   - The keys in `CollectionOptions.unindexed`.
 *   - Each prop that is in no declared index on its table and is costly to index: an array, a dictionary, a data object, a vector, or a string with no `max` or a `max` over 500.
 *   - Every prop of a table with no declared index, because only `id` reads it.
 * - Firestore has no foreign keys, so `FOREIGN()` and `CASCADE()` props are links only here. The config only lists indexes, so a schema made for PostgreSQL still makes a Firestore config.
 *
 * @param declarations The collections, and indexes from `INDEX()`.
 * @returns The composite indexes and the field exemptions.
 * @throws `RequiredError` if an index is on a table that no collection in the list has, or a key is not a prop of the collection.
 * @throws `UnsupportedError` if Firestore can not make an index: a unique index, more than one `key[]` key, more than one vector, a vector that is not the last key, a vector with a direction, or a vector bigger than 2048.
 * @example await Bun.write("firestore-indexes.json", JSON.stringify(getFirestoreIndexes(USERS, POSTS).indexes, null, "\t"));
 * @see https://shelving.cc/firebase/getFirestoreIndexes
 */
export function getFirestoreIndexes(...declarations: ImmutableArray<DBDeclaration>): FirestoreIndexConfig {
	const indexes: FirestoreIndex[] = [];
	const fields: FirestoreExemption[] = [];
	for (const { collection, indexes: list } of getDBTables(declarations, getFirestoreIndexes)) {
		for (const index of list) {
			const firestore = _getFirestoreIndex(collection, index);
			if (firestore) indexes.push(firestore);
		}
		const used = new Set(list.flatMap(({ keys }) => keys.map(({ key }) => key[0])));
		const unindexed: Record<string, string> = { ...collection.unindexed };
		for (const [prop, schema] of Object.entries(collection.props)) {
			if (used.has(prop) || prop in unindexed) continue;
			const why = list.length ? _getExemptionReason(schema) : "No index is on its table: only its id reads it.";
			if (why) unindexed[prop] = why;
		}
		for (const [field, why] of Object.entries(unindexed)) fields.push({ collection: collection.name, field, why });
	}
	return { indexes, fields };
}

/** Get why a prop that no index reads gets no single-field indexes, or `undefined` if it is cheap to index. */
function _getExemptionReason(schema: Schema<unknown>): string | undefined {
	if (getSource(VectorSchema, schema)) return "No index reads it, and it is a vector.";
	if (getSource(ArraySchema, schema)) return "No index reads it, and it is a list, with one index entry per item.";
	if (getSource(DictionarySchema, schema)) return "No index reads it, and it is a map, with one index entry per key.";
	if (getSource(DataSchema, schema)) return "No index reads it, and it is an object, with one index entry per prop.";
	const max = getSource(StringSchema, schema)?.max;
	if (max === Number.POSITIVE_INFINITY) return "No index reads it, and it is text with no max length.";
	if (max !== undefined && max > _TEXT_MAX) return "No index reads it, and it is long text.";
	return undefined;
}

/** Get the Firestore index for an index, or `undefined` if Firestore makes it on its own. */
function _getFirestoreIndex(collection: Collection<string, Identifier, Data>, index: DBIndex): FirestoreIndex | undefined {
	const { name, keys, unique, why } = index;
	if (unique) throw new UnsupportedError(`Firestore cannot make unique index "${name}"`, { received: index, caller: getFirestoreIndexes });
	if (keys.filter(k => k.mode === "contains").length > 1)
		throw new UnsupportedError(`Firestore index "${name}" can only have one array key`, { received: index, caller: getFirestoreIndexes });
	const fields: FirestoreIndexField[] = [];
	let vector = false;
	for (const [i, { key, mode }] of keys.entries()) {
		const field = key.join(".") === "id" ? "__name__" : key.join(".");
		const schema = _getKeySchema(collection, index, key);
		const size = schema && getSource(VectorSchema, schema)?.size;
		if (size !== undefined) {
			if (i !== keys.length - 1 || mode !== "asc")
				throw new UnsupportedError(`Firestore index "${name}" can only have one vector, as the last key, with no direction`, {
					received: index,
					caller: getFirestoreIndexes,
				});
			if (size > _VECTOR_MAX)
				throw new UnsupportedError(`Firestore index "${name}" vector must have ${_VECTOR_MAX} numbers or less`, {
					received: index,
					caller: getFirestoreIndexes,
				});
			vector = true;
			fields.push({ field: "__name__", order: "ASCENDING" }, { field, vector: size });
		} else if (mode === "contains") fields.push({ field, array: "CONTAINS" });
		else fields.push({ field, order: mode === "desc" ? "DESCENDING" : "ASCENDING" });
	}
	if (!vector && keys.length < 2) return undefined; // Firestore makes single-field indexes on its own.
	return why === undefined ? { name, collection: collection.name, fields } : { name, why, collection: collection.name, fields };
}

/** Get the schema of the prop that an index key names, or `undefined` for the `id` key. */
function _getKeySchema(collection: Collection<string, Identifier, Data>, index: DBIndex, key: Segments): Schema<unknown> | undefined {
	if (key.length === 1 && key[0] === "id") return undefined;
	let schema: Schema<unknown> | undefined = collection;
	for (const k of key) {
		schema = schema && getSource(DataSchema, schema)?.props[k];
		if (!schema)
			throw new RequiredError(`Index "${index.name}" key "${key.join(".")}" must be a prop of "${collection.name}"`, {
				received: key,
				caller: getFirestoreIndexes,
			});
	}
	return schema;
}
