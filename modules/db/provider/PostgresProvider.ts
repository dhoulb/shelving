import { UnsupportedError } from "../../error/UnsupportedError.js";
import { ArraySchema } from "../../schema/ArraySchema.js";
import { NumberSchema } from "../../schema/NumberSchema.js";
import type { Schema } from "../../schema/Schema.js";
import { VectorSchema } from "../../schema/VectorSchema.js";
import type { ImmutableArray } from "../../util/array.js";
import type { Data } from "../../util/data.js";
import type { Identifier, Item, Items } from "../../util/item.js";
import type { Query, QueryFilter, QueryNearest } from "../../util/query.js";
import { getSource } from "../../util/source.js";
import type { Segments } from "../../util/string.js";
import { getUpdates, type Update, type Updates } from "../../util/update.js";
import { getVectorArray, isVectorArray, type VectorArray } from "../../util/vector.js";
import type { Collection } from "../collection/Collection.js";
import type { DBJoin } from "../collection/join.js";
import type { Joined } from "./DBProvider.js";
import { type SQLFragment, SQLProvider } from "./SQLProvider.js";

/** Name of the matching items in a joined query. No collection has this name. */
const _ITEMS = "$items";

/**
 * Abstract PostgreSQL provider with JSONB function support for nested keys, array containment, and array mutations.
 *
 * - Vectors use the pgvector `vector` type. A write binds a `VectorArray` as pgvector text (`[1,2,3]`), and a read turns a `VectorSchema` prop back into a `VectorArray`.
 * - A nearest sort (`key~`) sorts by pgvector's inner product (`<#>`), so the highest dot product comes first, the same as `sortNearestItems()`.
 *
 * @see https://shelving.cc/db/PostgresProvider
 */
export abstract class PostgresProvider<I extends Identifier = Identifier, T extends Data = Data> extends SQLProvider<I, T> {
	/** Read vector props back as a `VectorArray`. */
	protected override _readItem<II extends I, TT extends T>(collection: Collection<string, II, TT>, row: Item<II, TT>): Item<II, TT> {
		return _decodeItem(collection, super._readItem(collection, row));
	}

	/** Read the items and the items of each join in one statement, so a joined query is one round trip. */
	protected override async _getJoined(
		collection: Collection<string, Identifier, Data>,
		query: Query,
		joins: ImmutableArray<DBJoin>,
	): Promise<Joined> {
		const table = this.sqlIdentifier(_ITEMS);
		const lists = joins.map(
			join => this.sql`(
				SELECT jsonb_agg(to_jsonb("t")) FROM (
					SELECT * FROM ${this.sqlIdentifier(join.collection.name)}${this._sqlJoinWhere(collection, join)}
				) AS "t"
			) AS ${this.sqlIdentifier(join.alias)}`,
		);
		const items = this.sql`(SELECT jsonb_agg(to_jsonb(${table})${this.sqlOrder(query as Query<Item>)}) FROM ${table}) AS "items"`;
		const rows = await this.exec<{ readonly [alias: string]: Items<Identifier, Data> | null }>`
			WITH ${table} AS MATERIALIZED (${this._sqlJoinItems(collection, query, joins)})
			SELECT ${this.sqlConcat([items, ...lists])}
		`;
		const read = (from: Collection<string, Identifier, Data>, alias: string) =>
			(rows[0]?.[alias] ?? []).map(row => this._readItem(from as Collection<string, I, T>, row as Item<I, T>));
		return { items: read(collection, "items"), ...Object.fromEntries(joins.map(join => [join.alias, read(join.collection, join.alias)])) };
	}

	/** Get the `WHERE` clause for the items of one join: the items that the matching items link to, and the join's filters. */
	private _sqlJoinWhere(base: Collection<string, Identifier, Data>, { collection, path, reverse, query }: DBJoin): SQLFragment {
		const none = this.sql``;
		let from = base;
		let ids: SQLFragment | undefined;
		for (const { prop, collection: target } of path) {
			ids = ids
				? this._sqlJoinIds(from, prop, this.sql` WHERE ${this._sqlJoinMatch(from, "id", ids)}`)
				: this._sqlJoinIds(from, prop, none, _ITEMS);
			from = target;
		}
		const match = this._sqlJoinMatch(collection, reverse?.prop ?? "id", ids ?? this._sqlJoinIds(base, "id", none, _ITEMS));
		return this.sqlWhere(query as Query<Item>, [match]);
	}

	/** Match an array of string ids with `?|`, which can use the prop's GIN index. */
	protected override _sqlJoinMatch(collection: Collection<string, Identifier, Data>, prop: string, ids: SQLFragment): SQLFragment {
		const schema = collection.props[prop];
		const array = schema && getSource(ArraySchema, schema);
		if (!array || getSource(NumberSchema, array.items)) return super._sqlJoinMatch(collection, prop, ids);
		return this.sql`${this.sqlIdentifier(prop)} ?| ARRAY(${ids})::text[]`;
	}

	/** Read the items with `jsonb_array_elements_text()`. Cast number ids, so they compare with an integer column and use its index. */
	protected override _sqlArrayItems(column: SQLFragment, items: Schema<unknown>) {
		const value = this.sql`"v"."value"`;
		return {
			from: this.sql`jsonb_array_elements_text(${column}) AS "v"("value")`,
			value: getSource(NumberSchema, items) ? this.sql`${value}::bigint` : value,
		};
	}

	/** Bind a `VectorArray` as pgvector text, e.g. `'[1,2,3]'::vector`. */
	override sqlValue(value: unknown): SQLFragment {
		if (isVectorArray(value)) return this.sql`${_formatVector(value)}::vector`;
		return super.sqlValue(value);
	}

	/** Sort by pgvector's negative inner product, e.g. `"vector" <#> '[1,2,3]'::vector`, so the highest dot product comes first. */
	override sqlNearest({ key, value }: QueryNearest): SQLFragment {
		if (key.length > 1) throw new UnsupportedError("PostgresProvider does not support nested nearest keys", { received: key });
		return this.sql`${this.sqlIdentifier(key[0])} <#> ${this.sqlValue(value)}`;
	}

	/** Get the Postgres `text[]` path for the nested segments of a key, as a bound value, e.g. `'{"b","c"}'::text[]`. */
	private sqlPath(key: Segments): SQLFragment {
		const path = `{${key
			.slice(1)
			.map(k => `"${k.replaceAll("\\", "\\\\").replaceAll(`"`, `\\"`)}"`)
			.join(",")}}`;
		return this.sql`${path}::text[]`;
	}

	/** Get a value as a bound `jsonb` value, e.g. `'123'::text::jsonb`, so it compares with (and writes into) a nested JSONB value. */
	private sqlJSON(value: unknown): SQLFragment {
		return this.sql`${JSON.stringify(value)}::text::jsonb`; // Bind as `text` and cast, so every driver sends the JSON as it is.
	}

	/** Extract via the Postgres `#>` JSONB operator for nested keys, e.g. `"a" #> '{"b"}'::text[]`. The result is `jsonb`, so numbers compare and sort as numbers. */
	override sqlExtract(key: Segments): SQLFragment {
		const column = this.sqlIdentifier(key[0]);
		if (key.length > 1) {
			const path = this.sqlPath(key);
			return this.sql`${column} #> ${path}`;
		}
		return column;
	}

	/**
	 * Add Postgres JSONB support for nested keys.
	 * - Postgres sets each column one time in an `UPDATE`, so the nested updates on one column become one expression, in order, e.g. `"a" = jsonb_set(jsonb_set("a", '{"b"}', ...), '{"c"}', ...)`.
	 */
	override sqlUpdates<TT extends Data>(updates: Updates<TT>, table?: string): SQLFragment {
		const columns = new Map<string, Update[]>();
		for (const update of getUpdates(updates)) {
			const list = columns.get(update.key[0]);
			if (list) list.push(update);
			else columns.set(update.key[0], [update]);
		}
		const setters: SQLFragment[] = [];
		for (const [name, list] of columns) {
			const [first] = list;
			if (first && list.length === 1 && first.key.length === 1) setters.push(this.sqlUpdate(first, table));
			else setters.push(this.sql`${this.sqlIdentifier(name)} = ${this._sqlNestedUpdates(this.sqlColumn(name, table), list)}`);
		}
		return this.sqlConcat(setters, ", ");
	}

	/** Add Postgres JSONB support for nested keys and `with` / `omit` array mutations. */
	override sqlUpdate(update: Update, table?: string): SQLFragment {
		const { action, key, value } = update;
		const target = this.sqlIdentifier(key[0]);
		const column = this.sqlColumn(key[0], table);

		// Implement all updates for deeply nested paths.
		if (key.length > 1) return this.sql`${target} = ${this._sqlNestedUpdates(column, [update])}`;

		// Implement `with` and `omit` on flat values. A `NULL` column counts as an empty array.
		if (action === "with") {
			return this.sql`${target} = COALESCE(${column}, '[]'::jsonb) || (
				SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
				FROM jsonb_array_elements(${value}) AS elem
				WHERE NOT COALESCE(${column}, '[]'::jsonb) @> jsonb_build_array(elem)
			)`;
		}
		if (action === "omit") {
			return this.sql`${target} = (
				SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
				FROM jsonb_array_elements(COALESCE(${column}, '[]'::jsonb)) AS elem
				WHERE NOT ${value} @> jsonb_build_array(elem)
			)`;
		}

		return super.sqlUpdate(update, table);
	}

	/**
	 * Get the new value of a JSONB column after a list of nested updates, as one expression.
	 * - A `NULL` column, or a missing object on the path, counts as an empty object, so the update makes it.
	 * - With more than one update, each update reads the value from the one before through a subquery (`SELECT ... FROM (SELECT ... AS "value") AS "v"`), so the SQL grows by one step for each update.
	 */
	private _sqlNestedUpdates(column: SQLFragment, updates: ImmutableArray<Update>): SQLFragment {
		const start = this.sql`COALESCE(${column}, '{}'::jsonb)`;
		const [first] = updates;
		if (first && updates.length === 1) return this._sqlNestedUpdate(start, first);
		const name = this.sql`${this.sqlIdentifier("v")}.${this.sqlIdentifier("value")}`;
		let expression = start;
		for (const update of updates) {
			const value = this._sqlNestedUpdate(name, update);
			expression = this.sql`(SELECT ${value} FROM (SELECT ${expression} AS ${this.sqlIdentifier("value")}) AS ${this.sqlIdentifier("v")})`;
		}
		return expression;
	}

	/** Get the new value of a JSONB value after one update, e.g. `jsonb_set("v"."value", '{"b"}', '1'::jsonb)`. */
	private _sqlNestedUpdate(source: SQLFragment, { action, key, value }: Update): SQLFragment {
		// A flat update sets or changes the whole value.
		if (key.length === 1) {
			if (action === "set") return this.sqlJSON(value);
			if (action === "sum") throw new UnsupportedError("PostgresProvider can not sum a JSON column", { received: key });
		}

		// Make each missing object on the path, because `jsonb_set()` only makes the last key.
		let target = source;
		for (let i = 2; i < key.length; i++) {
			const parent = this.sqlPath(key.slice(0, i) as unknown as Segments); // `as` needed: a slice of a key is a key.
			target = this.sql`jsonb_set(${target}, ${parent}, COALESCE(${target} #> ${parent}, '{}'::jsonb))`;
		}
		const path = this.sqlPath(key);
		const current = key.length > 1 ? this.sql`(${source} #> ${path})` : source;
		const array = this.sql`COALESCE(${current}, '[]'::jsonb)`;
		const json = this.sqlJSON(value);
		let next: SQLFragment;
		if (action === "set") next = json;
		else if (action === "sum") {
			// A value that is not a number counts as zero, so the sum sets it.
			next = this.sql`to_jsonb(CASE WHEN jsonb_typeof(${current}) = 'number' THEN (${current})::text::numeric ELSE 0 END + ${value})`;
		} else if (action === "with") {
			next = this.sql`${array} || (
				SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
				FROM jsonb_array_elements(${json}) AS elem
				WHERE NOT ${array} @> jsonb_build_array(elem)
			)`;
		} else if (action === "omit") {
			next = this.sql`(
				SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
				FROM jsonb_array_elements(${array}) AS elem
				WHERE NOT ${json} @> jsonb_build_array(elem)
			)`;
		} else return action; // Never happens.
		if (key.length === 1) return next;
		return this.sql`jsonb_set(${target}, ${path}, ${next})`;
	}

	/** Add Postgres JSONB support for `contains` and `any` filters and nested keys, and boolean literals for empty `in` / `out` filters. */
	override sqlFilter(filter: QueryFilter): SQLFragment {
		const { key, operator, value } = filter;

		// Implement `contains` filters.
		if (operator === "contains") return this.sql`${this.sqlExtract(key)} @> ${[value]}`;

		// Implement `any` filters: the array contains one or more of the values.
		if (operator === "any") {
			if (!value.length) return this.sql`FALSE`;
			const path = this.sqlExtract(key);
			return this.sqlConcat(
				value.map(v => this.sql`${path} @> ${[v]}`),
				" OR ",
				"(",
				")",
			);
		}

		// Postgres `WHERE` requires a boolean, so empty `in` / `out` filters can't use the base class's `0` / `1` integer literals.
		if (operator === "in" && !value.length) return this.sql`FALSE`;
		if (operator === "out" && !value.length) return this.sql`TRUE`;

		// A nested key extracts a `jsonb` value, so compare it with `jsonb` values.
		if (key.length > 1) {
			if (operator === "in" || operator === "out") return super.sqlFilter({ key, operator, value: value.map(v => this.sqlJSON(v)) });
			if (value !== null) return super.sqlFilter({ ...filter, value: this.sqlJSON(value) });
		}

		return super.sqlFilter(filter);
	}
}

/** Format a vector as pgvector text, e.g. `[1,2,3]`. */
function _formatVector(vector: VectorArray): string {
	return `[${Array.from(vector).join(",")}]`;
}

/** Decode a Postgres row with the collection's schema: pgvector text (e.g. `"[1,2,3]"`) becomes a `VectorArray`. */
function _decodeItem<I extends Identifier, T extends Data>(collection: Collection<string, I, T>, item: Item<I, T>): Item<I, T> {
	const props: ImmutableArray<[string, Schema<unknown>]> = Object.entries(collection.props);
	let output: Record<string, unknown> | undefined;
	for (const [key, schema] of props) {
		const value = (output ?? item)[key];
		if (typeof value !== "string" || !getSource(VectorSchema, schema)) continue;
		output ??= { ...item };
		output[key] = getVectorArray(JSON.parse(value));
	}
	return (output ?? item) as Item<I, T>; // `as` needed: the keys are decoded at runtime.
}
