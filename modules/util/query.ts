import { RequiredError } from "../error/RequiredError.js";
import type { ImmutableArray } from "./array.js";
import { isArray, limitArray, requireFirst } from "./array.js";
import type { Data, LeafData, LeafDataPath } from "./data.js";
import { getDataProp, joinDataPath, splitDataPath } from "./data.js";
import {
	isArrayWith,
	isArrayWithAny,
	isEqual,
	isEqualGreater,
	isEqualLess,
	isGreater,
	isInArray,
	isLess,
	notEqual,
	notInArray,
} from "./equal.js";
import type { Match } from "./filter.js";
import type { AnyCaller } from "./function.js";
import type { Identifier, Item, Items } from "./item.js";
import { limitItems } from "./iterate.js";
import { getProps } from "./object.js";
import { serialise } from "./serialise.js";
import { compareAscending, compareDescending, sortArray } from "./sort.js";
import type { Segments } from "./string.js";
import { getDotProduct, getVectorArray, isVectorArray, type VectorArray } from "./vector.js";

/**
 * Query that can be applied to a list of data objects.
 *
 * - Keys encode filters: `key` (is), `!key` (not), arrays for in/out, `key<`/`key<=`/`key>`/`key>=` for ranges, and `key[]` for array contains (an array value matches an array that contains any of its items).
 * - `key~` with a `VectorArray` sorts by nearest: the items whose vector at `key` has the highest dot product with it come first (see `getQueryNearest()`). It replaces `$order`.
 * - `$order` sets the sort order (prefix `!` for descending) and `$limit` caps the number of results.
 *
 * @see https://shelving.cc/util/query/Query
 */
export type Query<T extends Data = Data> = {
	readonly [K in LeafDataPath<T> as `${K}` | `!${K}`]?:
		_Defined<LeafData<T>[K]> | ImmutableArray<_Defined<LeafData<T>[K]>>; // is/not/in/out
} & {
	readonly [K in LeafDataPath<T> as `${K}<` | `${K}<=` | `${K}>` | `${K}>=`]?: _Defined<LeafData<T>[K]>; // gt/gte/lt/lte
} & {
	readonly [K in LeafDataPath<T> as `${K}[]`]?: _Defined<LeafData<T>[K]> extends ImmutableArray<infer X>
		? _Defined<X> | ImmutableArray<_Defined<X>>
		: never; // contains/any
} & {
	readonly [K in LeafDataPath<T> as _Defined<LeafData<T>[K]> extends VectorArray ? `${K}~` : never]?: VectorArray; // nearest
} & {
	readonly $order?: `${LeafDataPath<T>}` | `!${LeafDataPath<T>}` | ImmutableArray<`${LeafDataPath<T>}` | `!${LeafDataPath<T>}`>;
	readonly $limit?: number | undefined;
};

/** A value with `undefined` taken out: a query key with an `undefined` value would drop out and change the query's shape. */
type _Defined<T> = Exclude<T, undefined>;

/**
 * A single filter that can be applied to a list of data objects.
 *
 * - Discriminated by `operator`: `"is"`, `"not"`, `"in"`, `"out"`, `"contains"`, `"any"`, `"lt"`, `"lte"`, `"gt"`, or `"gte"`.
 * - `"any"` matches an array that contains any of the values (`key[]` with an array value).
 *
 * @see https://shelving.cc/util/query/QueryFilter
 */
export type QueryFilter =
	| { key: Segments; operator: "is"; value: unknown }
	| { key: Segments; operator: "not"; value: unknown }
	| { key: Segments; operator: "in"; value: ImmutableArray }
	| { key: Segments; operator: "out"; value: ImmutableArray }
	| { key: Segments; operator: "contains"; value: unknown }
	| { key: Segments; operator: "any"; value: ImmutableArray }
	| { key: Segments; operator: "lt"; value: unknown }
	| { key: Segments; operator: "lte"; value: unknown }
	| { key: Segments; operator: "gt"; value: unknown }
	| { key: Segments; operator: "gte"; value: unknown };

/**
 * A single sort order that can be applied to a list of data objects.
 *
 * @see https://shelving.cc/util/query/QueryOrder
 */
export type QueryOrder = {
	key: Segments;
	direction: "asc" | "desc";
};

/**
 * A "nearest" sort that can be applied to a list of data objects: the items whose vector at `key` has the highest dot product with `value` come first.
 *
 * @see https://shelving.cc/util/query/QueryNearest
 */
export type QueryNearest = {
	key: Segments;
	value: VectorArray;
};

/** Map `Filter` operators to corresponding `Match` function. */
const MATCHERS: {
	[T in QueryFilter as T["operator"]]: Match<[unknown, T["value"]]>;
} = {
	is: isEqual,
	not: notEqual,
	in: isInArray,
	out: notInArray,
	contains: isArrayWith,
	any: isArrayWithAny,
	lt: isLess,
	lte: isEqualLess,
	gt: isGreater,
	gte: isEqualGreater,
};

/**
 * Get the `QueryFilter` objects decoded from a query.
 *
 * @param query The query to extract filters from.
 * @param caller The function to name in the error.
 * @returns Array of decoded `QueryFilter` objects (excludes `$order` and `$limit`).
 * @throws {RequiredError} If a filter's value is `undefined`: the key would drop out, so the query would not have the shape its code shows.
 * @throws {RequiredError} If the query has `$join`: only `DBProvider.getJoinedQuery()` reads joins.
 * @see https://shelving.cc/util/query/getQueryFilters
 */
export function getQueryFilters<T extends Data>(query: Query<T>, caller: AnyCaller = getQueryFilters): ImmutableArray<QueryFilter> {
	return Array.from(yieldQueryFilters(query, caller));
}
function* yieldQueryFilters<T extends Data>(query: Query<T>, caller: AnyCaller): Iterable<QueryFilter> {
	for (const [key, value] of getProps<Data>(query)) {
		if (key === "$order" || key === "$limit" || key.endsWith("~")) continue;
		if (key === "$join") throw new RequiredError("Query with $join must go to getJoinedQuery()", { query, caller });
		if (value === undefined) throw new RequiredError(`Query "${key}" must not be undefined`, { query, caller });
		if (key.startsWith("!"))
			yield isArray(value)
				? { key: splitDataPath(key.slice(1)), operator: "out", value }
				: { key: splitDataPath(key.slice(1)), operator: "not", value };
		else if (key.endsWith("[]"))
			yield isArray(value)
				? { key: splitDataPath(key.slice(0, -2)), operator: "any", value }
				: { key: splitDataPath(key.slice(0, -2)), operator: "contains", value };
		else if (key.endsWith(">")) yield { key: splitDataPath(key.slice(0, -1)), operator: "gt", value };
		else if (key.endsWith(">=")) yield { key: splitDataPath(key.slice(0, -2)), operator: "gte", value };
		else if (key.endsWith("<")) yield { key: splitDataPath(key.slice(0, -1)), operator: "lt", value };
		else if (key.endsWith("<=")) yield { key: splitDataPath(key.slice(0, -2)), operator: "lte", value };
		else yield isArray(value) ? { key: splitDataPath(key), operator: "in", value } : { key: splitDataPath(key), operator: "is", value };
	}
}

/**
 * Get the `QueryOrder` objects decoded from a query.
 *
 * @param query The query to extract sort orders from (reads its `$order` prop).
 * @returns Array of decoded `QueryOrder` objects (`!`-prefixed keys are descending, others ascending).
 * @see https://shelving.cc/util/query/getQueryOrders
 */
export function getQueryOrders<T extends Data>({ $order }: Query<T>): ImmutableArray<QueryOrder> {
	return Array.from(yieldQueryOrders($order));
}
function* yieldQueryOrders(order: string | ImmutableArray<string> | undefined): Iterable<QueryOrder> {
	if (order === undefined) return;
	for (const key of isArray(order) ? order : [order]) {
		if (key.startsWith("!")) yield { key: splitDataPath(key.slice(1)), direction: "desc" };
		else yield { key: splitDataPath(key), direction: "asc" };
	}
}

/**
 * Get the "nearest" sort of a query, from its `key~` prop, or `undefined` if it has none.
 * - A query has at most one nearest sort. It replaces `$order`, so a query cannot have both.
 * - A nearest query cannot page with `getQueryAfter()` or `getQueryBefore()`, because those need an `$order`. Ask for a bigger `$limit` instead.
 *
 * @param query The query to read.
 * @returns The decoded `QueryNearest`, or `undefined` if the query has no `key~` prop.
 * @param caller The function to name in the error.
 * @throws {RequiredError} If a `key~` prop is not a `VectorArray`, the query has more than one, or it also has an `$order`.
 * @example getQueryNearest({ "vector~": v, $limit: 10 }) // { key: ["vector"], value: v }
 * @see https://shelving.cc/util/query/getQueryNearest
 */
export function getQueryNearest<T extends Data>(query: Query<T>, caller: AnyCaller = getQueryNearest): QueryNearest | undefined {
	let nearest: QueryNearest | undefined;
	for (const [key, value] of getProps<Data>(query)) {
		if (!key.endsWith("~") || value === undefined) continue;
		if (!isVectorArray(value)) throw new RequiredError(`Query "${key}" must be vector`, { received: value, caller });
		if (nearest) throw new RequiredError("Query can only have one nearest sort", { query, caller });
		nearest = { key: splitDataPath(key.slice(0, -1)), value };
	}
	if (nearest && query.$order !== undefined) throw new RequiredError("Nearest query cannot have $order", { query, caller });
	return nearest;
}

/**
 * Get the limit for a query.
 *
 * @param query The query to read the limit from (reads its `$limit` prop).
 * @returns The maximum number of results, or `undefined` if the query is unlimited.
 * @see https://shelving.cc/util/query/getQueryLimit
 */
export function getQueryLimit<T extends Data>({ $limit }: Query<T>): number | undefined {
	return $limit;
}

/**
 * Get a cache key for a query, so two queries with the same filters, order, and limit get the same key.
 * - Uses `serialise()`, so `{ a, b }` and `{ b, a }` give the same key.
 * - Ignores props with an `undefined` value, like `getQueryFilters()`.
 * - Keeps the order of values, so `$order` arrays and `in` lists keep their meaning.
 * - Treat the key as an opaque string. Only compare it for equality. Do not parse it or read data from it, because its format can change.
 *
 * @param query The query to get the key for, or `undefined` for a query with no filters.
 * @returns An opaque string that is the same for equal queries.
 * @see https://shelving.cc/util/query/getQueryKey
 */
export function getQueryKey<T extends Data>(query: Query<T> | undefined): string {
	const defined: { [key: string]: unknown } = {};
	if (query) for (const [key, value] of getProps<Data>(query)) if (value !== undefined) defined[key] = value;
	return serialise(defined);
}

/**
 * Query a set of data items using a query.
 * - Filters, then sorts, then limits the items according to the query.
 * - A nearest sort (`key~`) replaces `$order`.
 *
 * @param items The iterable of data items to query.
 * @param query The query to apply (filters, sort order, and limit).
 * @returns Iterable of items matching the query, in sorted and limited order.
 * @see https://shelving.cc/util/query/queryItems
 */
export function queryItems<T extends Data>(items: Iterable<T>, query: Query<T>): Iterable<T> {
	const filtered = filterQueryItems(items, getQueryFilters(query));
	const nearest = getQueryNearest(query);
	const sorted = nearest ? sortNearestItems(filtered, nearest) : sortQueryItems(filtered, getQueryOrders(query));
	return limitQueryItems(sorted, getQueryLimit(query));
}

/**
 * Query a set of data items for writing using a query.
 * - If no limit is set on the data sorting can be avoided too for performance reasons.
 *
 * @param items The iterable of data items to query.
 * @param query The query to apply (filters, sort order, and limit).
 * @returns Iterable of matching items (skips sorting when the query has no limit).
 * @see https://shelving.cc/util/query/queryWritableItems
 */
export function queryWritableItems<T extends Data>(items: Iterable<T>, query: Query<T>): Iterable<T> {
	return getQueryLimit(query) === undefined ? filterQueryItems(items, getQueryFilters(query)) : queryItems(items, query);
}

/**
 * Match a single data item against a set of filters.
 *
 * @param item The data item to test.
 * @param filters The set of filters that the item must satisfy.
 * @returns `true` if the item matches every filter, `false` otherwise.
 * @see https://shelving.cc/util/query/matchQueryItem
 */
export function matchQueryItem<T extends Data>(item: T, filters: ImmutableArray<QueryFilter>): boolean {
	for (const { key, operator, value } of filters) {
		const matcher = MATCHERS[operator] as Match<[unknown, unknown]>;
		if (!matcher(getDataProp(item, key), value)) return false;
	}
	return true;
}

/**
 * Filter a set of data items using a set of filters.
 *
 * @param items The iterable of data items to filter.
 * @param filters The set of filters that each yielded item must satisfy.
 * @yields Items that match every filter (yields all items when `filters` is empty).
 * @see https://shelving.cc/util/query/filterQueryItems
 */
export function* filterQueryItems<T extends Data>(items: Iterable<T>, filters: ImmutableArray<QueryFilter>): Iterable<T> {
	if (filters.length) {
		for (const item of items) if (matchQueryItem(item, filters)) yield item;
	} else {
		yield* items;
	}
}

/** Compare two data items using a set of orders. */
export function compareQueryItems<T extends Data>(left: T, right: T, orders: ImmutableArray<QueryOrder>): number {
	for (const { key, direction } of orders) {
		const l = getDataProp(left, key);
		const r = getDataProp(right, key);
		const c = direction === "asc" ? compareAscending(l, r) : compareDescending(l, r);
		if (c !== 0) return c;
	}
	return 0;
}

/**  Sort a set of data items using a set of orders. */
export function sortQueryItems<T extends Data>(items: Iterable<T>, orders: ImmutableArray<QueryOrder>): Iterable<T> {
	return orders.length ? sortArray(items, compareQueryItems, orders) : items;
}

/**
 * Sort a set of data items by a nearest sort: the highest dot product of the vector at `key` with `value` comes first.
 * - The vector at `key` can be a `VectorArray` or any shape `getVectorArray()` reads, so providers that store data as JSON still sort correctly.
 * - Items with no vector at `key`, or a vector of another size, are left out, the same as Firestore's `findNearest`.
 *
 * @param items The iterable of data items to sort.
 * @param nearest The nearest sort to apply.
 * @returns A new sorted array, without the items that have no vector of the right size.
 * @see https://shelving.cc/util/query/sortNearestItems
 */
export function sortNearestItems<T extends Data>(items: Iterable<T>, { key, value }: QueryNearest): ImmutableArray<T> {
	const scored: [T, number][] = [];
	for (const item of items) {
		const vector = getVectorArray(getDataProp(item, key), value.length);
		if (vector) scored.push([item, getDotProduct(vector, value)]);
	}
	return scored.sort((a, b) => b[1] - a[1]).map(([item]) => item);
}

/** LImit a set of data items using a set of limit. */
export function limitQueryItems<T extends Data>(items: ImmutableArray<T> | Iterable<T>, limit: number | undefined): Iterable<T> {
	return typeof limit !== "number" ? items : isArray(items) ? limitArray(items, limit) : limitItems(items, limit);
}

/**
 * Get a query for the items that sort at or before a specified item.
 * - For cursor-based paging towards the start of a result set.
 * - Adds an inclusive range on the first `$order` key only (`key<=` for an ascending order, `key>=` for a descending order), so items with the same value as `item` are included. Drop the items you already have by ID.
 * - Keeps the existing order and limit. To get the nearest items first, reverse the order before you set a limit.
 * - Page on a first key with many distinct values (e.g. a timestamp). Many items with the same value make each page read them all again.
 *
 * @param query The query to page through. It must have an `$order`.
 * @param item The item to page from (normally the first item already loaded).
 * @returns A new query with the range added.
 * @throws {RequiredError} If the query has no `$order`, or `item` has no value for the first `$order` key.
 * @example getQueryBefore({ $order: "!when" }, { id: "a", when: 5 }) // { $order: "!when", "when>=": 5 }
 * @see https://shelving.cc/util/query/getQueryBefore
 */
export function getQueryBefore<T extends Data>(query: Query<T>, item: T, caller: AnyCaller = getQueryBefore): Query<T> {
	const { key, direction } = requireFirst(getQueryOrders(query), caller);
	return _withRange(query, key, direction === "asc" ? "<=" : ">=", _requireCursor(item, key, caller));
}

/**
 * Get a query for the items that sort at or after a specified item.
 * - For cursor-based paging towards the end of a result set.
 * - Adds an inclusive range on the first `$order` key only (`key>=` for an ascending order, `key<=` for a descending order), so items with the same value as `item` are included. Drop the items you already have by ID.
 * - Keeps the existing order and limit.
 * - Page on a first key with many distinct values (e.g. a timestamp). Many items with the same value make each page read them all again.
 *
 * @param query The query to page through. It must have an `$order`.
 * @param item The item to page from (normally the last item already loaded).
 * @returns A new query with the range added.
 * @throws {RequiredError} If the query has no `$order`, or `item` has no value for the first `$order` key.
 * @example getQueryAfter({ $order: "!when" }, { id: "a", when: 5 }) // { $order: "!when", "when<=": 5 }
 * @see https://shelving.cc/util/query/getQueryAfter
 */
export function getQueryAfter<T extends Data>(query: Query<T>, item: T, caller: AnyCaller = getQueryAfter): Query<T> {
	const { key, direction } = requireFirst(getQueryOrders(query), caller);
	return _withRange(query, key, direction === "asc" ? ">=" : "<=", _requireCursor(item, key, caller));
}

/**
 * A query and the items that answer it, e.g. one page of results from an API endpoint.
 *
 * @see https://shelving.cc/util/query/QueryItems
 */
export type QueryItems<I extends Identifier = Identifier, T extends Data = Data> = {
	readonly query: Query<Item<I, T>>;
	readonly items: Items<I, T>;
};

/**
 * Get the query for the next page after a page of `QueryItems`, or `undefined` if there are no more items.
 * - There are no more items when the query has no `$limit`, or the page has fewer items than the `$limit`.
 * - The cursor is the last item of the page, so it comes from the page itself and never from a cache.
 * - The range is inclusive (see `getQueryAfter()`), so the `$limit` grows by the number of items with the same sort value as the last item. The next page repeats those items.
 *
 * @param queryItems The page to continue from. Its query must have an `$order`.
 * @returns The query for the next page, or `undefined` if there are no more items.
 * @throws {RequiredError} If the query has no `$order`, or the last item has no value for the first `$order` key.
 * @example getQueryItemsAfter({ query: { $order: "when", $limit: 2 }, items: [a, b] }) // { $order: "when", $limit: 3, "when>=": b.when }
 * @see https://shelving.cc/util/query/getQueryItemsAfter
 */
export function getQueryItemsAfter<I extends Identifier, T extends Data>(
	{ query, items }: QueryItems<I, T>,
	caller: AnyCaller = getQueryItemsAfter,
): Query<Item<I, T>> | undefined {
	const limit = getQueryLimit(query);
	if (limit === undefined || items.length < limit) return;
	const last = items.at(-1);
	if (!last) return;
	const { key } = requireFirst(getQueryOrders(query), caller);
	const value = _requireCursor(last, key, caller);
	let ties = 0;
	for (const item of items) if (isEqual(getDataProp(item, key), value)) ties++;
	return { ...getQueryAfter(query, last, caller), $limit: limit + ties };
}

/** Get the cursor value of an item, or throw if it has none (a range on `undefined` would be dropped). */
function _requireCursor(item: Data, key: Segments, caller: AnyCaller): unknown {
	const value = getDataProp(item, key);
	if (value === undefined) throw new RequiredError(`Item must have a value for "${joinDataPath(key)}"`, { item, caller });
	return value;
}

/** Add an inclusive range to a query, but keep an existing range on the same key when it is narrower. */
function _withRange<T extends Data>(query: Query<T>, key: Segments, operator: "<=" | ">=", value: unknown): Query<T> {
	const prop = `${joinDataPath(key)}${operator}`;
	const current = (query as Data)[prop];
	if (current !== undefined) {
		const c = compareAscending(current, value);
		if (operator === "<=" ? c <= 0 : c >= 0) return query;
	}
	return { ...query, [prop]: value };
}
