import { RequiredError } from "../../error/RequiredError.js";
import { ValueError } from "../../error/ValueError.js";
import { ArraySchema } from "../../schema/ArraySchema.js";
import type { Schema, Schemas } from "../../schema/Schema.js";
import type { ImmutableArray } from "../../util/array.js";
import type { Data } from "../../util/data.js";
import type { ImmutableDictionary } from "../../util/dictionary.js";
import type { AnyCaller } from "../../util/function.js";
import type { Identifier } from "../../util/item.js";
import type { Query } from "../../util/query.js";
import { getSource } from "../../util/source.js";
import { Collection, type CollectionItem, type CollectionItems, type OptionalCollectionItem } from "./Collection.js";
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
 * Path of a forward join: an identifier prop of a collection, or a dotted path that follows identifiers through more collections, up to 3 steps.
 *
 * @example "user"
 * @example "challenge.badge"
 * @see https://shelving.cc/db/JoinKey
 */
export type JoinKey<C, D extends ImmutableArray<unknown> = []> = D["length"] extends 3
	? never
	: { [K in JoinProp<C>]: K | `${K}.${JoinKey<_PropTarget<C, K>, [...D, unknown]>}` }[JoinProp<C>];

/** Target collection of a join path on a collection. */
type _PathTarget<C, K> = K extends `${infer A}.${infer B}` ? _PathTarget<_PropTarget<C, A>, B> : _PropTarget<C, K>;

/**
 * A reverse join: the items of another collection whose identifier prop points at the base items.
 *
 * - `[MEMBERS, "user"]` is the items of `MEMBERS` whose `user` is the id of a base item.
 * - `[MEMBERS, "user", "owner"]` is the items of `MEMBERS` whose `user` is the `owner` of a base item. The third item is a `JoinKey`, so it can be a dotted path.
 * - The prop can be an `ARRAY()` of identifiers: then an item matches when its array holds the value.
 *
 * @see https://shelving.cc/db/ReverseJoin
 */
export type ReverseJoin<C> =
	| readonly [Collection<string, Identifier, Data, Schemas>, string]
	| readonly [Collection<string, Identifier, Data, Schemas>, string, JoinKey<C>];

/**
 * One join of a query: a forward join path (a `JoinKey`), or a `ReverseJoin`.
 *
 * @see https://shelving.cc/db/Join
 */
export type Join<C> = JoinKey<C> | ReverseJoin<C>;

/**
 * The joins of a query, by alias. The alias names the join in filters (`"user.status"`) and in the result (`{ items, user }`).
 *
 * - `items` and `item` are kept for the result, so they can not be aliases.
 *
 * @example { user: "user", badge: "challenge.badge", member: [MEMBERS, "user", "user"] }
 * @see https://shelving.cc/db/Joins
 */
export type Joins<C> = { readonly [alias: string]: Join<C> } & { readonly items?: never; readonly item?: never };

/**
 * Check the joins of a query: the prop of a reverse join must be an identifier prop of its collection.
 *
 * @see https://shelving.cc/db/CheckedJoins
 */
export type CheckedJoins<J> = {
	readonly [A in keyof J]: J[A] extends readonly [infer X, infer K, ...infer R]
		? K extends JoinProp<X>
			? J[A]
			: readonly [X, JoinProp<X>, ...R]
		: J[A];
};

/**
 * Target collection of one join on a collection: the collection that its items come from.
 *
 * @see https://shelving.cc/db/JoinTarget
 */
export type JoinTarget<C, J> = J extends readonly [infer X, ...unknown[]] ? X : J extends string ? _PathTarget<C, J> : never;

/** Narrow a type to a `Collection`, or `never`. */
type _Collection<C> = C extends Collection ? C : never;

/** The filter keys of a query, with its `$order`, `$limit`, and `~` keys left out. */
type _FilterKeys<Q> = { [K in keyof Q & string]: K extends "$order" | "$limit" | `${string}~` ? never : K }[keyof Q & string];

/** The filters of a query on a join's target collection, with the alias in front of each key (`status` → `user.status`, `!status` → `!user.status`). */
type _AliasFilters<A extends string, X> = X extends Collection
	? {
			readonly [K in _FilterKeys<Query<CollectionItem<X>>> as K extends `!${infer R}` ? `!${A}.${R}` : `${A}.${K}`]?: Query<
				CollectionItem<X>
			>[K];
		}
	: never;

/** Turn a union into an intersection. */
type _Intersect<U> = (U extends unknown ? (u: U) => void : never) extends (i: infer I) => void ? I : never;

/**
 * Filters through the joins of a query: a key is the alias of a join, a dot, and a filter key on the join's target collection.
 *
 * @example { "user.status": "active", "!member.role": "banned" }
 * @see https://shelving.cc/db/JoinFilters
 */
export type JoinFilters<C, J> = _Intersect<{ [A in keyof J & string]: _AliasFilters<A, JoinTarget<C, J[A]>> }[keyof J & string]>;

/**
 * Query for `DBProvider.getJoinedQuery()`: a query on the base collection, with its joins in `$join`, and filters through those joins.
 *
 * @see https://shelving.cc/db/JoinedQuery
 */
export type JoinedQuery<C extends Collection, J> = Query<CollectionItem<C>> & { readonly $join: J & NoInfer<CheckedJoins<J>> } & NoInfer<
		JoinFilters<C, J>
	>;

/** The items of each join, by alias. */
type _JoinedLists<C, J> = { readonly [A in keyof J]: CollectionItems<_Collection<JoinTarget<C, J[A]>>> };

/**
 * Result of `DBProvider.getJoinedQuery()`: the matching items in `items`, and the items of each join by its alias.
 *
 * @see https://shelving.cc/db/JoinedItems
 */
export type JoinedItems<C extends Collection, J> = { readonly items: CollectionItems<C> } & _JoinedLists<C, J>;

/**
 * Result of `DBProvider.getJoinedItem()`: the item (or `undefined`) in `item`, and the items of each join by its alias.
 *
 * @see https://shelving.cc/db/JoinedItem
 */
export type JoinedItem<C extends Collection, J> = { readonly item: OptionalCollectionItem<C> } & _JoinedLists<C, J>;

/**
 * One step of a join path, as `getDBJoins()` returns it.
 *
 * @see https://shelving.cc/db/DBJoinStep
 */
export interface DBJoinStep {
	/** The identifier prop that holds the ids, e.g. `"badge"`. */
	readonly prop: string;
	/** The collection that the ids point at. */
	readonly collection: Collection<string, Identifier, Data>;
}

/**
 * One join of a query, as `getDBJoins()` returns it.
 *
 * @see https://shelving.cc/db/DBJoin
 */
export interface DBJoin {
	/** The alias of the join, e.g. `"badge"`. */
	readonly alias: string;
	/** The collection that the join's items come from. */
	readonly collection: Collection<string, Identifier, Data>;
	/**
	 * The steps from the base items.
	 * - A forward join reads each step, and its items are the items of the last step.
	 * - A reverse join reads each step but the last, and matches the ids in the last step's prop (or the base items' ids, with no steps).
	 */
	readonly path: ImmutableArray<DBJoinStep>;
	/** For a reverse join: the identifier prop of `collection` that points at the values, and if it is an array. */
	readonly reverse: { readonly prop: string; readonly array: boolean } | undefined;
	/** The filters through this join, with the alias taken off each key. Empty if the query has no filters through it. */
	readonly query: Query;
}

/**
 * The joins of a query, and the rest of the query, as `getDBJoins()` returns them.
 *
 * @see https://shelving.cc/db/DBJoins
 */
export interface DBJoins {
	/** The query on the base collection, with `$join` and the filters through joins taken out. */
	readonly query: Query;
	/** One `DBJoin` for each alias, in order. */
	readonly joins: ImmutableArray<DBJoin>;
}

/** Aliases that the result keeps for itself. */
const _RESERVED = new Set(["items", "item"]);

/**
 * Get the joins of a query, and split its filters into the filters on the base collection and the filters through each join.
 *
 * - A forward join is a path of identifier props (`ID()` or `FOREIGN()`, or an `ARRAY()` of one), e.g. `"challenge.badge"`.
 * - A reverse join is `[collection, prop]` or `[collection, prop, path]` (see `ReverseJoin`).
 * - A filter key whose first part is an alias goes to that join, e.g. `"user.status"` or `"!member.role"`. Every other key stays on the base query.
 *
 * @param collection The base collection.
 * @param joins The joins, by alias.
 * @param query The query, with filters through the joins. `$join` in it is ignored.
 * @returns The base query, and one `DBJoin` for each alias.
 * @throws `RequiredError` if a join prop is not an identifier prop.
 * @throws `ValueError` if an alias is `items` or `item`, has a dot, or is a prop of the base collection that the join does not follow.
 * @example getDBJoins(ATTEMPTS, { user: "user", badge: "challenge.badge" }, { "user.status": "active" })
 * @see https://shelving.cc/db/getDBJoins
 */
export function getDBJoins(
	collection: Collection<string, Identifier, Data>,
	joins: ImmutableDictionary<string | ImmutableArray<unknown>>,
	query: Query = {},
	caller: AnyCaller = getDBJoins,
): DBJoins {
	const list: DBJoin[] = [];
	const filters = new Map<string, Record<string, unknown>>();
	for (const [alias, join] of Object.entries(joins)) {
		if (_RESERVED.has(alias) || alias.includes(".") || alias.startsWith("!") || alias.startsWith("$"))
			throw new ValueError(`Join alias "${alias}" is not allowed`, { received: alias, caller });
		if (alias in collection.props && join !== alias)
			throw new ValueError(`Join alias "${alias}" is a prop of "${collection.name}", so it must join that prop`, {
				received: join,
				caller,
			});
		const filter: Record<string, unknown> = {};
		filters.set(alias, filter);
		if (typeof join === "string") {
			const path = _getPath(collection, join, caller);
			const last = path.at(-1);
			if (!last) throw new RequiredError(`Join "${alias}" must have a path`, { received: join, caller });
			list.push({ alias, collection: last.collection, path, reverse: undefined, query: filter as Query });
		} else {
			const [target, prop, from = "id"] = join as readonly [unknown, unknown, unknown?];
			if (!(target instanceof Collection) || typeof prop !== "string" || typeof from !== "string")
				throw new RequiredError(`Join "${alias}" must be a path or [collection, prop, path?]`, { received: join, caller });
			const schema = target.props[prop];
			const array = !!schema && !!getSource(ArraySchema, schema);
			if (!schema || !_getIdentifier(schema))
				throw new RequiredError(`Join "${alias}" prop "${prop}" must be an identifier prop`, {
					received: join,
					collection: target,
					caller,
				});
			const path = from === "id" ? [] : _getPath(collection, from, caller);
			list.push({ alias, collection: target, path, reverse: { prop, array }, query: filter as Query });
		}
	}
	const base: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(query)) {
		if (key === "$join") continue;
		const not = key.startsWith("!");
		const rest = not ? key.slice(1) : key;
		const dot = rest.indexOf(".");
		const filter = dot > 0 ? filters.get(rest.slice(0, dot)) : undefined;
		if (filter) filter[`${not ? "!" : ""}${rest.slice(dot + 1)}`] = value;
		else base[key] = value;
	}
	return { query: base as Query, joins: list };
}

/** Get the steps of a dotted path of identifier props. */
function _getPath(collection: Collection<string, Identifier, Data>, path: string, caller: AnyCaller): ImmutableArray<DBJoinStep> {
	const steps: DBJoinStep[] = [];
	let current = collection;
	for (const prop of path.split(".")) {
		const schema = current.props[prop];
		const identifier = schema && _getIdentifier(schema);
		if (!identifier)
			throw new RequiredError(`Join path "${path}" must follow identifier props`, { received: prop, collection: current, caller });
		steps.push({ prop, collection: identifier.collection });
		current = identifier.collection;
	}
	return steps;
}

/** Get the identifier schema of a prop, through wrappers and one array. */
function _getIdentifier(schema: Schema<unknown>): IdentifierSchema<Identifier, Collection<string, Identifier, Data>> | undefined {
	const array = getSource(ArraySchema, schema);
	return getSource(IdentifierSchema<Identifier, Collection<string, Identifier, Data>>, array ? array.items : schema);
}
