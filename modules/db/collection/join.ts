import { RequiredError } from "../../error/RequiredError.js";
import { ArraySchema } from "../../schema/ArraySchema.js";
import type { Schema } from "../../schema/Schema.js";
import type { ImmutableArray } from "../../util/array.js";
import type { Data } from "../../util/data.js";
import type { AnyCaller } from "../../util/function.js";
import type { Identifier } from "../../util/item.js";
import { getSource } from "../../util/source.js";
import type { Collection, CollectionItems, OptionalCollectionItem } from "./Collection.js";
import { IdentifierSchema, type SelfIdentifier } from "./IdentifierSchema.js";

/** Props schemas of a collection, as `COLLECTION()` kept them. */
type _Props<C> = C extends Collection<string, Identifier, Data, infer P> ? P : never;

/** Target collection of a schema in collection `C`, through wrappers and arrays, or `never` if it is not an identifier. A `SELF` identifier targets `C`. */
type _SchemaTarget<C, S> =
	S extends IdentifierSchema<infer I, infer _T>
		? [I] extends [SelfIdentifier]
			? C
			: S["collection"]
		: S extends { readonly items: infer X }
			? _SchemaTarget<C, X>
			: S extends { readonly source: infer X }
				? _SchemaTarget<C, X>
				: never;

/** Target collection of prop `K` of collection `C`. */
type _PropTarget<C, K> = K extends keyof _Props<C> ? _SchemaTarget<C, _Props<C>[K]> : never;

/**
 * Props of a collection that hold an identifier (`ID()` or `FOREIGN()`), or an array of identifiers, so a join can follow them.
 *
 * @see https://shelving.cc/db/JoinProp
 */
export type JoinProp<C> = { [K in keyof _Props<C> & string]: [_PropTarget<C, K>] extends [never] ? never : K }[keyof _Props<C> & string];

/**
 * Key of a join: an identifier prop of a collection, or a dotted path that follows identifiers through more collections, up to 3 steps.
 *
 * @example "user"
 * @example "challenge.badge"
 * @see https://shelving.cc/db/JoinKey
 */
export type JoinKey<C, D extends ImmutableArray<unknown> = []> = D["length"] extends 3
	? never
	: { [K in JoinProp<C>]: K | `${K}.${JoinKey<_PropTarget<C, K>, [...D, unknown]>}` }[JoinProp<C>];

/**
 * Target collection of a join key on a collection.
 *
 * @see https://shelving.cc/db/JoinTarget
 */
export type JoinTarget<C, K extends string> = K extends `${infer A}.${infer B}` ? JoinTarget<_PropTarget<C, A>, B> : _PropTarget<C, K>;

/**
 * Result of `DBProvider.getJoinedQuery()`: the items of the base collection, then the items of each join key's target collection, in the order of the keys.
 *
 * @see https://shelving.cc/db/JoinedItems
 */
export type JoinedItems<C extends Collection, K extends ImmutableArray<string>> = readonly [
	CollectionItems<C>,
	...{ -readonly [N in keyof K]: CollectionItems<_Collection<JoinTarget<C, K[N]>>> },
];

/**
 * Result of `DBProvider.getJoinedItem()`: the item (or `undefined`), then the items of each join key's target collection, in the order of the keys.
 *
 * @see https://shelving.cc/db/JoinedItem
 */
export type JoinedItem<C extends Collection, K extends ImmutableArray<string>> = readonly [
	OptionalCollectionItem<C>,
	...{ -readonly [N in keyof K]: CollectionItems<_Collection<JoinTarget<C, K[N]>>> },
];

/** Narrow a type to a `Collection`, or `never`. */
type _Collection<C> = C extends Collection ? C : never;

/**
 * One step of a join, as `getDBJoins()` returns it.
 *
 * @see https://shelving.cc/db/DBJoin
 */
export interface DBJoin {
	/** The join key, e.g. `"challenge.badge"`. */
	readonly key: string;
	/** Where the rows that hold the ids are: `0` for the base items, or `n` for the items of the `n`th join. */
	readonly parent: number;
	/** The prop of those rows that holds the ids, e.g. `"badge"`. */
	readonly prop: string;
	/** The collection that the ids point at. */
	readonly collection: Collection<string, Identifier, Data>;
}

/**
 * Get the steps of a join on a collection, from its join keys.
 *
 * - Each key is an identifier prop (`ID()` or `FOREIGN()`, or an `ARRAY()` of one), or a dotted path that follows one from an earlier key.
 * - A dotted key's parent must come earlier in the list, e.g. `["challenge", "challenge.badge"]`.
 *
 * @param collection The base collection of the join.
 * @param keys The join keys, in order.
 * @returns One `DBJoin` for each key, in the same order.
 * @throws `RequiredError` if a key is not an identifier prop, or its parent does not come earlier.
 * @example getDBJoins(ATTEMPTS, ["user", "challenge", "challenge.badge"])
 * @see https://shelving.cc/db/getDBJoins
 */
export function getDBJoins(
	collection: Collection<string, Identifier, Data>,
	keys: ImmutableArray<string>,
	caller: AnyCaller = getDBJoins,
): ImmutableArray<DBJoin> {
	const joins: DBJoin[] = [];
	for (const key of keys) {
		const dot = key.lastIndexOf(".");
		const parentKey = dot >= 0 ? key.slice(0, dot) : undefined;
		const prop = dot >= 0 ? key.slice(dot + 1) : key;
		const parent = parentKey === undefined ? 0 : joins.findIndex(j => j.key === parentKey) + 1;
		if (!parent && parentKey !== undefined)
			throw new RequiredError(`Join key "${parentKey}" must come before "${key}"`, { received: keys, caller });
		const parentCollection = parent ? joins[parent - 1]?.collection : collection;
		const schema = parentCollection?.props[prop];
		const identifier = schema && _getIdentifier(schema);
		if (!parentCollection || !identifier)
			throw new RequiredError(`Join key "${key}" must be an identifier prop`, { received: key, collection: parentCollection, caller });
		joins.push({ key, parent, prop, collection: identifier.collection });
	}
	return joins;
}

/** Get the identifier schema of a prop, through wrappers and one array. */
function _getIdentifier(schema: Schema<unknown>): IdentifierSchema<Identifier, Collection<string, Identifier, Data>> | undefined {
	const array = getSource(ArraySchema, schema);
	return getSource(IdentifierSchema<Identifier, Collection<string, Identifier, Data>>, array ? array.items : schema);
}
