import { UnsupportedError } from "../../error/UnsupportedError.js";
import type { Schema } from "../../schema/Schema.js";
import { VectorSchema } from "../../schema/VectorSchema.js";
import type { ImmutableArray } from "../../util/array.js";
import type { Data } from "../../util/data.js";
import type { Identifier, Item, Items, OptionalItem } from "../../util/item.js";
import type { Query, QueryFilter, QueryNearest } from "../../util/query.js";
import { getSource } from "../../util/source.js";
import type { Segments } from "../../util/string.js";
import type { Update } from "../../util/update.js";
import { getVectorArray, isVectorArray, type VectorArray } from "../../util/vector.js";
import type { Collection } from "../collection/Collection.js";
import { type SQLFragment, SQLProvider } from "./SQLProvider.js";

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
	override async getItem<II extends I, TT extends T>(collection: Collection<string, II, TT>, id: II): Promise<OptionalItem<II, TT>> {
		const item = await super.getItem(collection, id);
		return item && _decodeItem(collection, item);
	}

	/** Read vector props back as a `VectorArray`. */
	override async getQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query?: Query<Item<II, TT>>,
	): Promise<Items<II, TT>> {
		const items = await super.getQuery(collection, query);
		return items.map(item => _decodeItem(collection, item));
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

	/** Add Postgres JSONB support for nested keys and `with` / `omit` array mutations. */
	override sqlUpdate(update: Update, table?: string): SQLFragment {
		const { action, key, value } = update;
		const target = this.sqlIdentifier(key[0]);
		const column = this.sqlColumn(key[0], table);

		// Implement all updates for deeply nested paths.
		if (key.length > 1) {
			const path = this.sqlPath(key);
			if (action === "set") {
				return this.sql`${target} = jsonb_set(${column}, ${path}, ${this.sqlJSON(value)})`;
			}
			if (action === "sum") {
				// A value that is not a number counts as zero, so the sum sets it.
				return this.sql`${target} = jsonb_set(${column}, ${path}, to_jsonb(
					CASE WHEN jsonb_typeof(${column} #> ${path}) = 'number' THEN (${column} #>> ${path})::numeric ELSE 0 END + ${value}
				))`;
			}
			const source = this.sql`${column} #> ${path}`;
			const json = this.sqlJSON(value);
			if (action === "with") {
				return this.sql`${target} = jsonb_set(${column}, ${path}, ${source} || (
					SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
					FROM jsonb_array_elements(${json}) AS elem
					WHERE NOT ${source} @> jsonb_build_array(elem)
				), false)`;
			}
			if (action === "omit") {
				return this.sql`${target} = jsonb_set(${column}, ${path}, (
					SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
					FROM jsonb_array_elements(${source}) AS elem
					WHERE NOT ${json} @> jsonb_build_array(elem)
				), false)`;
			}
			return action; // Never happens.
		}

		// Implement `with` and `omit` on flat values.
		if (action === "with") {
			return this.sql`${target} = ${column} || (
				SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
				FROM jsonb_array_elements(${value}) AS elem
				WHERE NOT ${column} @> jsonb_build_array(elem)
			)`;
		}
		if (action === "omit") {
			return this.sql`${target} = (
				SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
				FROM jsonb_array_elements(${column}) AS elem
				WHERE NOT ${value} @> jsonb_build_array(elem)
			)`;
		}

		return super.sqlUpdate(update, table);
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
