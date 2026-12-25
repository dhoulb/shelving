import { CollectionItemSchema } from "../../db/collection/CollectionItemSchema.js";
import { CollectionItemsSchema } from "../../db/collection/CollectionItemsSchema.js";
import { CollectionQueryItemsSchema } from "../../db/collection/CollectionQueryItemsSchema.js";
import type { MemoryDBProvider, MemoryTable } from "../../db/provider/MemoryDBProvider.js";
import { ArraySchema } from "../../schema/ArraySchema.js";
import { DataSchema } from "../../schema/DataSchema.js";
import type { Schema } from "../../schema/Schema.js";
import { isArray } from "../../util/array.js";
import { type Data, isData } from "../../util/data.js";
import type { AnyCaller } from "../../util/function.js";
import type { RequestOptions } from "../../util/http.js";
import type { Identifier, Item, Items } from "../../util/item.js";
import { getQueryLimit, type QueryItems } from "../../util/query.js";
import { getSource } from "../../util/source.js";
import type { Endpoint } from "../endpoint/Endpoint.js";
import type { APIProvider } from "./APIProvider.js";
import { ValidationAPIProvider } from "./ValidationAPIProvider.js";

/**
 * API provider that validates every result, then writes the collection items in it into a local database.
 *
 * - Only results that use a collection's own schemas hydrate: `Collection.item`, `Collection.items`, `Collection.queryItems` and `ARRAY(Collection.queryItems)`, or a `DataSchema` whose props use them (one level deep). Every other result passes through with no change.
 * - `Collection.item` sets the item. A `null` or `undefined` result (e.g. `NULLABLE(USERS.item)`) deletes the item with the `id` from the payload (the payload itself, or its `id` prop).
 * - `Collection.items` sets each item. It never deletes items.
 * - `Collection.queryItems` sets each item, then marks the query as loaded (see `MemoryTable.setQueryTime()`). For a query with no `$limit`, it also invalidates each item in memory that matches the query but is not in the result (see `MemoryTable.invalidateItem()`).
 * - `ARRAY(Collection.queryItems)` hydrates each query result in the array, so one result can answer many queries (e.g. my reactions on each item of a list).
 * - A `GET` or `HEAD` result never overwrites an item that changed in the database after the request was sent, e.g. an optimistic update. The result is older than that change.
 * - Writes happen synchronously before `call()` resolves, so no store sees half of a result.
 * - Extends `ValidationAPIProvider`, so it only ever writes validated items.
 *
 * @see https://shelving.cc/api/HydratingAPIProvider
 */
export class HydratingAPIProvider<P, R> extends ValidationAPIProvider<P, R> {
	/**
	 * The local database the items are written into.
	 * @see https://shelving.cc/api/HydratingAPIProvider/db
	 */
	readonly db: MemoryDBProvider;

	constructor(source: APIProvider<P, R>, db: MemoryDBProvider) {
		super(source);
		this.db = db;
	}

	/** Calls the endpoint, then writes the collection items in the result into `db`. */
	override async call<PP extends P, RR extends R>(
		endpoint: Endpoint<PP, RR>,
		payload: PP,
		options?: RequestOptions,
		caller: AnyCaller = this.call,
	): Promise<RR> {
		const { method } = endpoint;
		const sent = Date.now();
		const result = await super.call(endpoint, payload, options, caller);
		const { db } = this;
		// A read answers with the items as they were when it was sent. A command answers with the items it changed, so they are from now.
		const time = method === "GET" || method === "HEAD" ? sent : Date.now();
		if (!_hydrate(db, time, endpoint.result, result, payload) && isData(result)) {
			// Go one level deep into a data result, so one endpoint can return several collections.
			const data = getSource(DataSchema, endpoint.result);
			if (data) for (const [k, schema] of Object.entries(data.props)) _hydrate(db, time, schema, result[k]);
		}
		return result;
	}
}

/** Has an item changed in the table since `time`? */
function _isNewer(table: MemoryTable<Identifier, Data>, id: Identifier, time: number): boolean {
	return (table.getItemTime(id) ?? 0) > time;
}

/** Set items from `time` in the table, except items that have changed since. */
function _setItems(table: MemoryTable<Identifier, Data>, items: Items, time: number): void {
	for (const item of items) if (!_isNewer(table, item.id, time)) table.setItem(item.id, item, time);
}

/** Write a value from `time` into the database if its schema is a collection schema, and return whether it was. */
function _hydrate(db: MemoryDBProvider, time: number, schema: Schema, value: unknown, payload?: unknown): boolean {
	const queryItems = getSource(CollectionQueryItemsSchema, schema);
	if (queryItems) {
		if (isData(value)) {
			const { query, items } = value as QueryItems;
			const table = db.getTable(queryItems.source);
			_setItems(table, items, time);
			// The result is the whole answer to a query with no `$limit`, so an item in memory that matches but is not in the result is out of date. Invalidate it, so it loads again.
			// A query with a `$limit` is only a window of the answer, so an item may be missing because it moved out of the window. Leave those items.
			if (getQueryLimit(query) === undefined) {
				const ids = new Set(items.map(({ id }) => id));
				for (const { id } of table.getQuery(query)) if (!ids.has(id) && !_isNewer(table, id, time)) table.invalidateItem(id);
			}
			table.setQueryTime(query);
		}
		return true;
	}
	// An array of query results: each one answers its own query, so one result marks many queries as loaded.
	const array = getSource(ArraySchema, schema);
	if (array && getSource(CollectionQueryItemsSchema, array.items)) {
		if (isArray(value)) for (const each of value) _hydrate(db, time, array.items, each);
		return true;
	}
	const items = getSource(CollectionItemsSchema, schema);
	if (items) {
		if (isArray(value)) _setItems(db.getTable(items.source), value as Items, time);
		return true;
	}
	const item = getSource(CollectionItemSchema, schema);
	if (item) {
		const table = db.getTable(item.source);
		if (isData(value)) _setItems(table, [value as Item], time);
		else if (value === null || value === undefined) {
			const id = _getPayloadID(payload);
			if (id !== undefined && !_isNewer(table, id, time)) table.deleteItem(id, time);
		}
		return true;
	}
	return false;
}

/** Get the item `id` from a payload: the payload itself, or its `id` prop. */
function _getPayloadID(payload: unknown): Identifier | undefined {
	const id = isData(payload) ? payload.id : payload;
	if (typeof id === "string" || typeof id === "number") return id;
}
