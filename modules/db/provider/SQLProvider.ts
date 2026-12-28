import { RequiredError } from "../../error/RequiredError.js";
import { UnsupportedError } from "../../error/UnsupportedError.js";
import { ArraySchema } from "../../schema/ArraySchema.js";
import { NullableSchema } from "../../schema/NullableSchema.js";
import { NumberSchema } from "../../schema/NumberSchema.js";
import { OptionalSchema } from "../../schema/OptionalSchema.js";
import type { Schema } from "../../schema/Schema.js";
import type { ImmutableArray } from "../../util/array.js";
import type { Data } from "../../util/data.js";
import type { Segments } from "../../util/index.js";
import type { Identifier, Item, Items, ItemsSequence, OptionalItem, OptionalItemSequence } from "../../util/item.js";
import {
	getQueryFilters,
	getQueryLimit,
	getQueryNearest,
	getQueryOrders,
	type Query,
	type QueryFilter,
	type QueryNearest,
	type QueryOrder,
} from "../../util/query.js";
import { getRandomKey } from "../../util/random.js";
import { getSource } from "../../util/source.js";
import { getUpdates, type Update, updateData, type Updates } from "../../util/update.js";
import { isVectorArray } from "../../util/vector.js";
import type { Collection } from "../collection/Collection.js";
import type { DBJoin } from "../collection/join.js";
import { DBProvider, isJoinFiltered, type Joined } from "./DBProvider.js";

/**
 * SQL fragment made from template strings plus embedded expressions, ready to be composed into a query.
 *
 * - Flattens eagerly: `SQLFragment` values are spliced inline at construction, so `values` only ever contains bindable parameters (or driver-specific identifier tokens) — never other fragments.
 * - Concrete providers can therefore pass `strings` / `values` straight to their driver, and detect fragments with a plain `instanceof` check.
 * - A `VectorArray` value becomes a plain array of numbers, so it binds like any other array (`getVectorArray()` reads it back).
 *
 * @see https://shelving.cc/db/SQLFragment
 */
export class SQLFragment {
	readonly strings: ImmutableArray<string>;
	readonly values: ImmutableArray<unknown>;
	constructor(strings: ImmutableArray<string>, values: ImmutableArray<unknown>) {
		const outStrings: string[] = [strings[0] ?? ""];
		const outValues: unknown[] = [];
		for (const [i, value] of values.entries()) {
			if (value instanceof SQLFragment) {
				// Splice the (already flat) fragment inline.
				outStrings[outStrings.length - 1] += value.strings[0] ?? "";
				for (let n = 0; n < value.values.length; n++) {
					outValues.push(value.values[n]);
					outStrings.push(value.strings[n + 1] ?? "");
				}
			} else {
				outValues.push(isVectorArray(value) ? Array.from(value) : value);
				outStrings.push("");
			}
			outStrings[outStrings.length - 1] += strings[i + 1] ?? "";
		}
		this.strings = outStrings;
		this.values = outValues;
	}
}

type CountRow = {
	readonly count: number;
};

/**
 * Abstract database provider that implements CRUD and query operations by generating and executing SQL.
 *
 * - Subclasses implement `exec()` to run a query against a concrete database (e.g. SQLite, PostgreSQL).
 * - The `sql*` helpers build composable `SQLFragment` objects so dialect differences can be overridden.
 * - Realtime subscriptions are unsupported and throw `UnsupportedError`.
 *
 * @see https://shelving.cc/db/SQLProvider
 */
export abstract class SQLProvider<I extends Identifier = Identifier, T extends Data = Data> extends DBProvider<I, T> {
	/**
	 * Execute an SQL query built from a template literal and return the resulting rows.
	 *
	 * @param strings The template string parts of the query.
	 * @param values The interpolated values to bind into the query.
	 * @example await provider.exec`SELECT * FROM ${table}`
	 * @see https://shelving.cc/db/SQLProvider/exec
	 */
	abstract exec<X extends Data>(strings: TemplateStringsArray, ...values: ImmutableArray<unknown>): Promise<ImmutableArray<X>>;

	/**
	 * Run a callback with a provider that sends every query on one database connection, e.g. to hold a session lock.
	 *
	 * - The base implementation calls the callback with this provider. A provider with a pool of connections overrides it to reserve one connection, and releases it when the callback ends.
	 *
	 * @param callback The callback to run with the reserved provider.
	 * @returns The value that the callback returns.
	 * @example await provider.reserve(async reserved => reserved.exec`SELECT 1`)
	 * @see https://shelving.cc/db/SQLProvider/reserve
	 */
	reserve<X>(callback: (provider: this) => Promise<X>): Promise<X> {
		return callback(this);
	}

	override async getItem<II extends I, TT extends T>(collection: Collection<string, II, TT>, id: II): Promise<OptionalItem<II, TT>> {
		const rows = await this.exec<Item<II, TT>>`
			SELECT * FROM ${this.sqlIdentifier(collection.name)}
			WHERE ${this.sqlIdentifier("id")} = ${id}
			LIMIT 1
		`;
		const row = rows[0];
		return row && this._readItem(collection, row);
	}

	/** Unsupported by SQL providers — always throws `UnsupportedError`. */
	override getItemSequence<II extends I, TT extends T>(_collection: Collection<string, II, TT>, _id: II): OptionalItemSequence<II, TT> {
		throw new UnsupportedError(`SQLProvider does not support realtime subscriptions`);
	}

	/**
	 * Insert a new row.
	 * - A collection with string ids gets a random 20-character key from `getRandomKey()`. The insert fails if a row has the key.
	 * - A collection with number ids (a `NumberSchema` source) gets the id from the database, with `INSERT ... RETURNING`. It throws `RequiredError` if no id comes back.
	 */
	override async addItem<II extends I, TT extends T>(collection: Collection<string, II, TT>, data: TT): Promise<II> {
		if (!getSource(NumberSchema, collection.id)) {
			const id = getRandomKey(20) as II; // `as II` needed: TypeScript can't narrow II from the schema check.
			await this.exec`INSERT INTO ${this.sqlIdentifier(collection.name)} ${this.sqlValues({ id, ...data })}`;
			return id;
		}
		const rows = await this.exec<{ id: II }>`
			INSERT INTO ${this.sqlIdentifier(collection.name)} ${this.sqlValues(data)}
			RETURNING ${this.sqlIdentifier("id")}
		`;
		const id = rows[0]?.id;
		if (id === undefined) throw new RequiredError(`No id returned from INSERT into "${collection.name}"`, { provider: this });
		return id;
	}

	/** Replace the whole row: a prop of the collection that `data` does not have is set to `NULL`, so no old value stays. */
	override async setItem<II extends I, TT extends T>(collection: Collection<string, II, TT>, id: II, data: TT): Promise<void> {
		const row = _getRowData(collection, data);
		await this.exec`
			INSERT INTO ${this.sqlIdentifier(collection.name)} ${this.sqlValues({ id, ...row })}
			ON CONFLICT (${this.sqlIdentifier("id")}) DO UPDATE SET ${this.sqlSetters(row)}
		`;
	}

	override async updateItem<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		id: II,
		updates: Updates<Item<II, TT>>,
	): Promise<void> {
		await this.exec`
			UPDATE ${this.sqlIdentifier(collection.name)}
			SET ${this.sqlUpdates(updates)}
			WHERE ${this.sqlIdentifier("id")} = ${id}
		`;
	}

	/** Upsert in one statement via `INSERT … ON CONFLICT DO UPDATE`: the insert writes `data` with the updates applied, the conflict branch applies the updates to the existing row. */
	override async upsertItem<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		id: II,
		updates: Updates<Item<II, TT>>,
		data: TT,
	): Promise<void> {
		const setters = getUpdates(updates).length
			? this.sql`DO UPDATE SET ${this.sqlUpdates(updates, collection.name)}`
			: this.sql`DO NOTHING`;
		await this.exec`
			INSERT INTO ${this.sqlIdentifier(collection.name)} ${this.sqlValues({ ...updateData(data, updates as Updates<TT>), id })}
			ON CONFLICT (${this.sqlIdentifier("id")}) ${setters}
		`;
	}

	override async deleteItem<II extends I, TT extends T>(collection: Collection<string, II, TT>, id: II): Promise<void> {
		await this.exec`DELETE FROM ${this.sqlIdentifier(collection.name)} WHERE ${this.sqlIdentifier("id")} = ${id}`;
	}

	/** Counts via a subquery so a `$limit` in the query caps the counted rows rather than the (single) result row. */
	override async countQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query?: Query<Item<II, TT>>,
	): Promise<number> {
		const rows = await this.exec<CountRow>`
			SELECT COUNT(*) AS "count" FROM (
				SELECT 1 FROM ${this.sqlIdentifier(collection.name)}
				${query ? this.sqlClauses(query) : this.sql``}
			) AS ${this.sqlIdentifier("items")}
		`;
		return rows[0]?.count ?? 0;
	}

	override async getQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query?: Query<Item<II, TT>>,
	): Promise<Items<II, TT>> {
		const rows = await this.exec<Item<II, TT>>`
			SELECT * FROM ${this.sqlIdentifier(collection.name)}
			${query ? this.sqlClauses(query) : this.sql``}
		`;
		return rows.map(row => this._readItem(collection, row));
	}

	/** Find the items in one statement, with an `IN (SELECT ...)` for each filtered join, so `$limit` applies in the database. Then read the items of each join. */
	protected override async _getJoined(
		collection: Collection<string, Identifier, Data>,
		query: Query,
		joins: ImmutableArray<DBJoin>,
	): Promise<Joined> {
		const rows = await this.exec<Item<Identifier, Data>>`${this._sqlJoinItems(collection, query, joins)}`;
		const items = rows.map(row => this._readItem(collection as Collection<string, I, T>, row as Item<I, T>));
		return { items, ...(await this._getJoinLists(items, joins)) };
	}

	/** Unsupported by SQL providers — always throws `UnsupportedError`. */
	override getQuerySequence<II extends I, TT extends T>(
		_collection: Collection<string, II, TT>,
		_query?: Query<Item<II, TT>>,
	): ItemsSequence<II, TT> {
		throw new UnsupportedError(`SQLProvider does not support realtime subscriptions`);
	}

	override async setQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query: Query<Item<II, TT>>,
		data: TT,
	): Promise<void> {
		await this
			.exec`UPDATE ${this.sqlIdentifier(collection.name)} SET ${this.sqlSetters(_getRowData(collection, data))}${this.sqlWriteClauses(collection, query)}`;
	}

	override async updateQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query: Query<Item<II, TT>>,
		updates: Updates<TT>,
	): Promise<void> {
		await this
			.exec`UPDATE ${this.sqlIdentifier(collection.name)} SET ${this.sqlUpdates(updates)}${this.sqlWriteClauses(collection, query)}`;
	}

	override async deleteQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query: Query<Item<II, TT>>,
	): Promise<void> {
		await this.exec`DELETE FROM ${this.sqlIdentifier(collection.name)}${this.sqlWriteClauses(collection, query)}`;
	}

	/**
	 * Read a row as an item: a `NULL` column whose prop is optional and not nullable (e.g. `OPTIONAL(STRING)`) is left out.
	 * - SQL stores a missing prop as `NULL`, but the prop's schema allows `undefined` and not `null`.
	 * - Subclasses override it to decode columns that the driver returns in a special format.
	 */
	protected _readItem<II extends I, TT extends T>(collection: Collection<string, II, TT>, row: Item<II, TT>): Item<II, TT> {
		const props: ImmutableArray<[string, Schema<unknown>]> = Object.entries(collection.props);
		let output: Record<string, unknown> | undefined;
		for (const [key, schema] of props) {
			if (row[key] !== null || !getSource(OptionalSchema, schema) || getSource(NullableSchema, schema)) continue;
			output ??= { ...row };
			delete output[key];
		}
		return (output ?? row) as Item<II, TT>; // `as` needed: the keys are removed at runtime.
	}

	/** Select the items that match a query and the filters through its joins. */
	protected _sqlJoinItems(collection: Collection<string, Identifier, Data>, query: Query, joins: ImmutableArray<DBJoin>): SQLFragment {
		const filters = joins.filter(isJoinFiltered).map(join => this._sqlJoinFilter(collection, join));
		return this.sql`SELECT * FROM ${this.sqlIdentifier(collection.name)}${this.sqlClauses(query as Query<Item>, filters)}`;
	}

	/**
	 * Get the filter on the base items for one join: at least one item of the join matches the join's filters.
	 * - Works from the join's own collection back to the base, with one nested `IN (SELECT ...)` for each step.
	 * - Every column belongs to the innermost `SELECT`, so a collection can join itself with no table aliases.
	 */
	private _sqlJoinFilter(base: Collection<string, Identifier, Data>, { collection, path, reverse, query }: DBJoin): SQLFragment {
		let ids = this._sqlJoinIds(collection, reverse?.prop ?? "id", this.sqlWhere(query as Query<Item>));
		for (const [n, { prop }] of Array.from(path.entries()).toReversed()) {
			const from = path[n - 1]?.collection ?? base;
			const filter = this._sqlJoinMatch(from, prop, ids);
			if (!n) return filter;
			ids = this._sqlJoinIds(from, "id", this.sql` WHERE ${filter}`);
		}
		return this._sqlJoinMatch(base, "id", ids);
	}

	/** Select the ids that a prop holds in the rows of a collection (or of `table`, with the same columns): one id, or an array of ids, per row. */
	protected _sqlJoinIds(
		{ name, props }: Collection<string, Identifier, Data>,
		prop: string,
		where: SQLFragment,
		table: string = name,
	): SQLFragment {
		const from = this.sqlIdentifier(table);
		const column = this.sqlIdentifier(prop);
		const array = _getArraySchema(props[prop]);
		if (!array) return this.sql`SELECT ${column} FROM ${from}${where}`;
		// Filter in a subquery, so the filters can not name a column of the array's items.
		const items = this._sqlArrayItems(this.sql`"t".${column}`, array.items);
		return this.sql`SELECT ${items.value} FROM (SELECT ${column} FROM ${from}${where}) AS "t", ${items.from}`;
	}

	/** Filter the rows of a collection to those where a prop holds at least one of the selected ids. */
	protected _sqlJoinMatch({ props }: Collection<string, Identifier, Data>, prop: string, ids: SQLFragment): SQLFragment {
		const column = this.sqlIdentifier(prop);
		const array = _getArraySchema(props[prop]);
		if (!array) return this.sql`${column} IN (${ids})`;
		const { from, value } = this._sqlArrayItems(column, array.items);
		return this.sql`EXISTS (SELECT 1 FROM ${from} WHERE ${value} IN (${ids}))`;
	}

	/**
	 * Get the items of an array column as rows: a `FROM` source, and the expression that reads each item with the type of its schema.
	 * - The base implementation throws, because standard SQL has no JSON arrays. Subclasses override it.
	 */
	protected _sqlArrayItems(_column: SQLFragment, _items: Schema<unknown>): { readonly from: SQLFragment; readonly value: SQLFragment } {
		throw new UnsupportedError("SQLProvider does not support filters through a join on an array prop");
	}

	/**
	 * Define an SQL fragment using Javascript template literal format.
	 *
	 * @param strings The template string parts of the fragment.
	 * @param values The interpolated values to embed into the fragment.
	 * @example this.sql`SELECT * FROM ${table}`; // SQLFragment
	 * @see https://shelving.cc/db/SQLProvider/sql
	 */
	sql(strings: TemplateStringsArray, ...values: ImmutableArray<unknown>): SQLFragment {
		return new SQLFragment(strings, values);
	}

	/**
	 * Define an SQL fragment for an escaped identifier, e.g. `"myTable"`.
	 *
	 * @param name The identifier (table or column name) to escape.
	 * @example this.sqlIdentifier("myTable"); // "myTable"
	 * @see https://shelving.cc/db/SQLProvider/sqlIdentifier
	 */
	sqlIdentifier(name: string): SQLFragment {
		return new SQLFragment([_escapeIdentifier(name)], []);
	}

	/**
	 * Define an SQL fragment that extracts a value at a key for comparison, e.g. `"a" #>> {"b","c"}` in Postgres.
	 * - Base implementation only supports flat (single-segment) keys; subclasses override for nested JSON paths.
	 *
	 * @param key The key segments identifying the column (and any nested path).
	 * @throws `UnsupportedError` if the key is nested (multi-segment).
	 * @example this.sqlExtract(["name"]); // "name"
	 * @see https://shelving.cc/db/SQLProvider/sqlExtract
	 */
	sqlExtract(key: Segments): SQLFragment {
		if (key.length > 1) throw new UnsupportedError("SQLProvider does not support nested filter keys");
		return this.sqlIdentifier(key[0]);
	}

	/**
	 * Define an SQL fragment that joins a series of fragments with a separator, e.g. `"a" = 1 AND "b" = 2`.
	 *
	 * @param values The fragments to join.
	 * @param separator The separator placed between fragments.
	 * @param before Text placed before the first fragment.
	 * @param after Text placed after the last fragment.
	 * @example this.sqlConcat([a, b], " AND "); // a AND b
	 * @see https://shelving.cc/db/SQLProvider/sqlConcat
	 */
	sqlConcat(values: ImmutableArray<SQLFragment>, separator = ", ", before = "", after = ""): SQLFragment {
		const strings = [before, ...new Array(Math.max(0, values.length - 1)).fill(separator), after];
		return new SQLFragment(strings, values);
	}

	/**
	 * Define an SQL fragment for setting a list of values, e.g. `"a" = 1, "b" = 2`.
	 *
	 * @param data The data whose entries become `column = value` assignments.
	 * @example this.sqlSetters({ a: 1, b: 2 }); // "a" = 1, "b" = 2
	 * @see https://shelving.cc/db/SQLProvider/sqlSetters
	 */
	sqlSetters<TT extends Data>(data: TT): SQLFragment {
		const entries = Object.entries(data);
		return this.sqlConcat(
			entries.map(([key, value]) => this.sql`${this.sqlIdentifier(key)} = ${this.sqlValue(value)}`),
			", ",
		);
	}

	/**
	 * Define an SQL fragment for a set of updates, e.g. `"a" = 1, "b" = "b" + 5`.
	 *
	 * @param updates The updates to convert into SQL assignments.
	 * @param table Table name to qualify the columns the updates read, e.g. inside `ON CONFLICT DO UPDATE`, where a bare column is ambiguous with `excluded`.
	 * @example this.sqlUpdates({ a: 1 }); // "a" = 1
	 * @see https://shelving.cc/db/SQLProvider/sqlUpdates
	 */
	sqlUpdates<TT extends Data>(updates: Updates<TT>, table?: string): SQLFragment {
		return this.sqlConcat(
			getUpdates(updates).map(update => this.sqlUpdate(update, table)),
			", ",
		);
	}

	/**
	 * Define an SQL fragment for a single update action.
	 * - Handles flat `set` and `sum` only (single-segment key).
	 * - A `sum` on a `NULL` column counts the column as `0`, so the sum sets it.
	 * - Nested keys (multi-segment) and `with`/`omit` actions throw `UnsupportedError`.
	 * - Subclasses should override to support nested keys and array mutation actions.
	 *
	 * @param update The update action (`action`, `key`, `value`) to convert.
	 * @param table Table name to qualify the column the update reads (see `sqlUpdates()`).
	 * @throws `UnsupportedError` if the key is nested or the action is unsupported.
	 * @example this.sqlUpdate({ action: "set", key: ["a"], value: 1 }); // "a" = 1
	 * @see https://shelving.cc/db/SQLProvider/sqlUpdate
	 */
	sqlUpdate({ action, key, value }: Update, table?: string): SQLFragment {
		if (key.length > 1) throw new UnsupportedError("SQLProvider does not support nested update keys");
		const target = this.sqlIdentifier(key[0]);
		const column = this.sqlColumn(key[0], table);
		if (action === "set") return this.sql`${target} = ${this.sqlValue(value)}`;
		if (action === "sum") return this.sql`${target} = COALESCE(${column}, 0) + ${value}`;
		throw new UnsupportedError(`SQLProvider does not support "${action}" updates`);
	}

	/**
	 * Define an SQL fragment for a column that an expression reads, qualified with its table when one is given.
	 *
	 * @param column Column name.
	 * @param table Table name to qualify the column with.
	 * @example this.sqlColumn("a", "t"); // "t"."a"
	 * @see https://shelving.cc/db/SQLProvider/sqlColumn
	 */
	sqlColumn(column: string, table?: string): SQLFragment {
		return table ? this.sql`${this.sqlIdentifier(table)}.${this.sqlIdentifier(column)}` : this.sqlIdentifier(column);
	}

	/**
	 * Define an SQL fragment for `VALUES` syntax, e.g. `("a", "b") VALUES (1, 2)`.
	 *
	 * @param data The data whose keys and values become the column list and values.
	 * @example this.sqlValues({ a: 1, b: 2 }); // ("a", "b") VALUES (1, 2)
	 * @see https://shelving.cc/db/SQLProvider/sqlValues
	 */
	sqlValues(data: Data): SQLFragment {
		const entries = Object.entries(data);
		const keys = this.sqlConcat(
			entries.map(([key]) => this.sqlIdentifier(key)),
			", ",
		);
		const values = this.sqlConcat(
			entries.map(([, value]) => this.sqlValue(value)),
			", ",
		);
		return this.sql`(${keys}) VALUES (${values})`;
	}

	/**
	 * Define an SQL fragment for a value that a write stores in a column, e.g. `$1`.
	 * - The base implementation binds the value as it is. Subclasses override it to bind a value in a special format, e.g. a vector.
	 *
	 * @param value The value to write.
	 * @example this.sqlValue(123); // $1
	 * @see https://shelving.cc/db/SQLProvider/sqlValue
	 */
	sqlValue(value: unknown): SQLFragment {
		return this.sql`${value}`;
	}

	/**
	 * Define an SQL fragment for the clauses that select the rows an `UPDATE` or `DELETE` writes to.
	 * - `UPDATE` and `DELETE` do not accept `ORDER BY` or `LIMIT` in most databases (Postgres never, SQLite only with a compile option).
	 * - A query with no `$limit` writes to every matching row, so this ignores `$order` and returns only the `WHERE` clause.
	 * - A query with a `$limit` selects the ids of the matching rows in a subquery, e.g. ` WHERE "id" IN (SELECT "id" FROM "users" WHERE ... ORDER BY ... LIMIT 5)`.
	 *
	 * @param collection The collection the write applies to.
	 * @param query The query that selects the rows to write.
	 * @example this.sqlWriteClauses(users, query); // WHERE ...
	 * @see https://shelving.cc/db/SQLProvider/sqlWriteClauses
	 */
	sqlWriteClauses(collection: Collection<string, Identifier, Data>, query: Query<Item>): SQLFragment {
		if (getQueryLimit(query) === undefined) return this.sqlWhere(query);
		const id = this.sqlIdentifier("id");
		return this.sql` WHERE ${id} IN (SELECT ${id} FROM ${this.sqlIdentifier(collection.name)}${this.sqlClauses(query)})`;
	}

	/**
	 * Define an SQL fragment for the `WHERE`, `ORDER BY` and `LIMIT` clauses of a query, e.g. ` WHERE x = 1 ORDER BY "name" LIMIT 0, 50`.
	 *
	 * @param query The query to translate into clauses.
	 * @param filters More filters for the `WHERE` clause (see `sqlWhere()`).
	 * @example this.sqlClauses(query); // WHERE ... ORDER BY ... LIMIT ...
	 * @see https://shelving.cc/db/SQLProvider/sqlClauses
	 */
	sqlClauses(query: Query<Item>, filters?: ImmutableArray<SQLFragment>) {
		return this.sql`${this.sqlWhere(query, filters)}${this.sqlOrder(query)}${this.sqlLimit(query)}`;
	}

	/**
	 * Define an SQL fragment for a `WHERE` clause, e.g. ` WHERE x = 1 AND y <= 100`.
	 *
	 * - Returns an empty fragment when the query has no filters.
	 * - A nearest sort (`key~`) adds a filter that leaves out rows with no vector at `key`, the same as `sortNearestItems()`.
	 *
	 * @param query The query whose filters become the `WHERE` clause.
	 * @param more More filters to add after the query's own, e.g. filters through joins.
	 * @throws `UnsupportedError` if the query has a nearest sort (`key~`) and the provider can not sort by a vector (see `sqlNearest()`).
	 * @example this.sqlWhere(query); // WHERE x = 1
	 * @see https://shelving.cc/db/SQLProvider/sqlWhere
	 */
	sqlWhere(query: Query<Item>, more: ImmutableArray<SQLFragment> = []) {
		const nearest = getQueryNearest(query, this.sqlWhere);
		const filters = [...getQueryFilters(query).map(filter => this.sqlFilter(filter)), ...more];
		if (nearest) {
			this.sqlNearest(nearest); // Throws if the provider can not sort by a vector.
			filters.push(this.sqlFilter({ key: nearest.key, operator: "not", value: null }));
		}
		if (!filters.length) return this.sql``;
		return this.sql` WHERE ${this.sqlConcat(filters, " AND ")}`;
	}

	/**
	 * Define an SQL fragment that sorts by a nearest sort (`key~`), for the `ORDER BY` clause.
	 * - The base implementation throws, because standard SQL can not sort by a vector. Subclasses override it, e.g. `PostgresProvider` with pgvector.
	 *
	 * @param nearest The nearest sort to translate.
	 * @throws `UnsupportedError` if the provider can not sort by a vector.
	 * @example this.sqlNearest({ key: ["vector"], value }); // "vector" <#> $1::vector
	 * @see https://shelving.cc/db/SQLProvider/sqlNearest
	 */
	sqlNearest(nearest: QueryNearest): SQLFragment {
		throw new UnsupportedError("SQL providers do not support nearest queries", { received: nearest, caller: this.sqlNearest });
	}

	/**
	 * Define an SQL fragment for a single filter clause on a column, e.g. `x = 1` or `x IN (1, 2)`.
	 *
	 * @param filter The filter (`key`, `operator`, `value`) to translate.
	 * @throws `UnsupportedError` if the operator is unsupported.
	 * @example this.sqlFilter({ key: ["x"], operator: "is", value: 1 }); // "x" = 1
	 * @see https://shelving.cc/db/SQLProvider/sqlFilter
	 */
	sqlFilter({ key, operator, value }: QueryFilter): SQLFragment {
		const path = this.sqlExtract(key);
		if (operator === "in") {
			if (!value.length) return this.sql`0`;
			return this.sql`${path} IN (${this.sqlConcat(value.map(v => this.sql`${v}`))})`;
		}
		if (operator === "out") {
			if (!value.length) return this.sql`1`;
			return this.sql`(${path} IS NULL OR ${path} NOT IN (${this.sqlConcat(value.map(v => this.sql`${v}`))}))`;
		}
		if (operator === "is") return value === null ? this.sql`${path} IS NULL` : this.sql`${path} = ${value}`;
		if (operator === "not") return value === null ? this.sql`${path} IS NOT NULL` : this.sql`(${path} IS NULL OR ${path} != ${value})`;
		if (operator === "lt") return this.sql`${path} < ${value}`;
		if (operator === "lte") return this.sql`${path} <= ${value}`;
		if (operator === "gt") return this.sql`${path} > ${value}`;
		if (operator === "gte") return this.sql`${path} >= ${value}`;
		throw new UnsupportedError(`SQLProvider does not support "${operator}" filters`);
	}

	/**
	 * Define an SQL fragment for an `ORDER BY` clause, e.g. ` ORDER BY "a" ASC, "b" DESC`.
	 * - Returns an empty fragment when the query has no orders.
	 * - A nearest sort (`key~`) sorts with `sqlNearest()`.
	 * - Nested keys (multi-segment) throw `UnsupportedError`.
	 *
	 * @param query The query whose orders become the `ORDER BY` clause.
	 * @throws `UnsupportedError` if an order key is nested (multi-segment).
	 * @example this.sqlOrder(query); // ORDER BY "a" ASC
	 * @see https://shelving.cc/db/SQLProvider/sqlOrder
	 */
	sqlOrder(query: Query<Item>) {
		const nearest = getQueryNearest(query, this.sqlOrder);
		if (nearest) return this.sql` ORDER BY ${this.sqlNearest(nearest)}`;
		const orders = getQueryOrders(query);
		if (orders.length < 1) return this.sql``;
		return this.sql` ORDER BY ${this.sqlConcat(
			orders.map(order => this.sqlSort(order)),
			", ",
		)}`;
	}

	/**
	 * Define an SQL fragment for an individual column in an `ORDER BY`, e.g. `"a" ASC`.
	 *
	 * @param order The order (`key`, `direction`) to translate.
	 * @example this.sqlSort({ key: ["a"], direction: "asc" }); // "a" ASC
	 * @see https://shelving.cc/db/SQLProvider/sqlSort
	 */
	sqlSort({ key, direction }: QueryOrder): SQLFragment {
		const path = this.sqlExtract(key);
		if (direction === "asc") return this.sql`${path} ASC`;
		if (direction === "desc") return this.sql`${path} DESC`;
		return direction; // Never happens.
	}

	/**
	 * Define an SQL fragment for a `LIMIT` clause, e.g. ` LIMIT 50`.
	 * - Returns an empty fragment when the query has no limit.
	 *
	 * @param query The query whose limit becomes the `LIMIT` clause.
	 * @example this.sqlLimit(query); // LIMIT 50
	 * @see https://shelving.cc/db/SQLProvider/sqlLimit
	 */
	sqlLimit(query: Query<Item>) {
		const limit = getQueryLimit(query);
		return typeof limit === "number" ? this.sql` LIMIT ${limit}` : this.sql``;
	}
}

/** Get the values for every column of a row: `data`, with `NULL` for each prop of the collection that `data` does not have. */
function _getRowData(collection: Collection<string, Identifier, Data>, data: Data): Data {
	const row: Record<string, unknown> = {};
	for (const key of Object.keys(collection.props)) row[key] = null;
	return { ...row, ...data };
}

/** Get the array schema of a prop, through wrappers, or `undefined` if the prop is not an array (or is the id). */
function _getArraySchema(schema: Schema<unknown> | undefined): ArraySchema<unknown> | undefined {
	return schema && getSource(ArraySchema, schema);
}

function _escapeIdentifier(name: string): string {
	return `"${name.replaceAll(`"`, `""`)}"`;
}
