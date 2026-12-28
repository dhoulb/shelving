import { RequiredError } from "../../error/RequiredError.js";
import { UnsupportedError } from "../../error/UnsupportedError.js";
import { ArraySchema } from "../../schema/ArraySchema.js";
import { BooleanSchema } from "../../schema/BooleanSchema.js";
import { ChoiceSchema } from "../../schema/ChoiceSchema.js";
import { DataSchema } from "../../schema/DataSchema.js";
import { DateSchema } from "../../schema/DateSchema.js";
import { DictionarySchema } from "../../schema/DictionarySchema.js";
import { NumberSchema } from "../../schema/NumberSchema.js";
import type { Schema } from "../../schema/Schema.js";
import { StringSchema } from "../../schema/StringSchema.js";
import { VectorSchema } from "../../schema/VectorSchema.js";
import type { ImmutableArray } from "../../util/array.js";
import { getDelay } from "../../util/async.js";
import type { Data } from "../../util/data.js";
import type { Identifier } from "../../util/item.js";
import { getSource } from "../../util/source.js";
import type { Collection } from "../collection/Collection.js";
import { type DBIndex, isDBIndexName } from "../collection/DBIndex.js";
import { type DBForeignKey, IdentifierSchema } from "../collection/IdentifierSchema.js";
import type { SQLProvider } from "../provider/SQLProvider.js";
import {
	type SQLMigration,
	SQLMigrator,
	type SQLTable,
	type SQLTableColumn,
	type SQLTableForeignKey,
	type SQLTableIndex,
} from "./SQLMigrator.js";

// Constants.
const LOCK_KEY = 7_363_656_174; // Fixed key for `pg_try_advisory_lock()`, so every migrator takes the same lock.
const LOCK_DELAY = 200; // Milliseconds between tries to take the lock.
const INT4_MAX = 2147483647;
const INT4_MIN = -2147483648;
const COMPATIBLE_NUMBER_TYPES = ["integer", "bigint", "numeric", "int", "int4", "int8", "double precision", "real"];
const COMPATIBLE_STRING_TYPES = ["character varying", "varchar", "text", "char", "character"];

type PostgreSQLColumnRow = {
	readonly generated: boolean;
	readonly identity: boolean;
	readonly name: string;
	readonly nullable: boolean;
	readonly primary: boolean;
	readonly type: string;
	readonly value: string | null;
};

/**
 * PostgreSQL migrator that inspects the live schema via `pg_catalog` tables to diff and migrate columns.
 *
 * - Types match what Bun's PostgreSQL client reads back: `text`, `integer`, `double precision`, `boolean`, and `jsonb` for JSON props.
 * - Dates are `text`, because the client reads a `date` column as a `Date` object, not the string that `DateSchema` makes.
 * - Vectors are pgvector `vector(size)` columns. The migrator runs `CREATE EXTENSION IF NOT EXISTS vector` before it makes one.
 * - Indexes use `CREATE INDEX CONCURRENTLY`, so writes to the table do not stop while the index builds.
 * - An index with a vector key is an HNSW index on that key with `vector_ip_ops`, which nearest queries (`key~`) use. pgvector can not put other keys in an HNSW index, so the other keys are left out, and Postgres checks them on the rows it finds.
 * - An index with an array key (`key[]`) is a GIN index, which `key[]` filters use. With more keys, the migrator installs `btree_gin`, so the GIN index has every key. A GIN index can not sort, so `!key` keys only name the column, and Postgres sorts the rows it finds.
 * - Integer ids (a `NumberSchema` source with `step: 1`) are identity columns. Other ids are `text`, and `SQLProvider.addItem()` makes them. An `IdentifierSchema` prop has the same type as the id column it points at.
 * - A `FOREIGN()` prop gets a foreign key, `ON DELETE NO ACTION` or `ON DELETE CASCADE`. The migrator adds it `NOT VALID`, then checks the rows with `VALIDATE CONSTRAINT`, so writes to the table do not stop while it checks.
 * - `migrate()` and `migrateSQL()` hold a PostgreSQL advisory lock on one connection, so only one migrator changes the database at a time. Another migrator waits for the lock.
 *
 * @see https://shelving.cc/db/PostgresMigrator
 */
export class PostgresMigrator<T extends SQLProvider<never, never> = SQLProvider> extends SQLMigrator<T> {
	protected override async getTables(): Promise<readonly string[]> {
		const rows = await this.provider.exec<{ name: string }>`
			SELECT c.relname AS ${this.provider.sqlIdentifier("name")}
			FROM ${this.provider.sqlIdentifier("pg_class")} c
			JOIN ${this.provider.sqlIdentifier("pg_namespace")} n ON n.oid = c.relnamespace
			WHERE c.relkind = ${"r"} AND n.nspname = ${"public"}
			ORDER BY c.relname
		`;
		return rows.map(({ name }) => name);
	}

	protected override async getTable(name: string): Promise<SQLTable | undefined> {
		const rows = await this.provider.exec<PostgreSQLColumnRow>`
			SELECT
				a.attname AS ${this.provider.sqlIdentifier("name")},
				pg_catalog.format_type(a.atttypid, a.atttypmod) AS ${this.provider.sqlIdentifier("type")},
				NOT a.attnotnull AS ${this.provider.sqlIdentifier("nullable")},
					pg_get_expr(ad.adbin, ad.adrelid) AS ${this.provider.sqlIdentifier("value")},
					a.attgenerated = ${"s"} AS ${this.provider.sqlIdentifier("generated")},
					a.attidentity = ${"a"} AS ${this.provider.sqlIdentifier("identity")},
					EXISTS (
						SELECT 1
						FROM ${this.provider.sqlIdentifier("pg_index")} i
						WHERE i.indrelid = c.oid
							AND i.indisprimary
							AND a.attnum = ANY(i.indkey)
					) AS ${this.provider.sqlIdentifier("primary")}
				FROM ${this.provider.sqlIdentifier("pg_class")} c
				JOIN ${this.provider.sqlIdentifier("pg_attribute")} a ON a.attrelid = c.oid
				LEFT JOIN ${this.provider.sqlIdentifier("pg_attrdef")} ad ON ad.adrelid = a.attrelid AND ad.adnum = a.attnum
				WHERE c.relkind = ${"r"}
					AND c.relnamespace = ${"public"}::regnamespace
					AND a.attnum > ${0}
				AND c.relname = ${name}
				AND NOT a.attisdropped
			ORDER BY a.attnum
		`;
		if (!rows.length) return undefined;
		return {
			name,
			columns: Object.fromEntries(rows.map(row => [row.name, { name: row.name, statement: this.getCurrentColumnStatement(row) }])),
		};
	}

	protected override async getIndexes(tables: ImmutableArray<string>): Promise<ImmutableArray<SQLTableIndex>> {
		const rows = await this.provider.exec<{ name: string; table: string; valid: boolean }>`
			SELECT
				i.relname AS ${this.provider.sqlIdentifier("name")},
				t.relname AS ${this.provider.sqlIdentifier("table")},
				x.indisvalid AS ${this.provider.sqlIdentifier("valid")}
			FROM ${this.provider.sqlIdentifier("pg_index")} x
			JOIN ${this.provider.sqlIdentifier("pg_class")} i ON i.oid = x.indexrelid
			JOIN ${this.provider.sqlIdentifier("pg_class")} t ON t.oid = x.indrelid
			WHERE t.relnamespace = ${"public"}::regnamespace
				AND NOT x.indisprimary
				AND NOT EXISTS (SELECT 1 FROM ${this.provider.sqlIdentifier("pg_constraint")} c WHERE c.conindid = x.indexrelid)
			ORDER BY i.relname
		`;
		return rows.filter(({ name, table }) => isDBIndexName(name) && tables.includes(table));
	}

	/** Get the foreign keys that this migrator owns (see `isDBIndexName()`) on a set of tables. */
	protected async getForeignKeys(tables: ImmutableArray<string>): Promise<ImmutableArray<SQLTableForeignKey>> {
		const rows = await this.provider.exec<{ name: string; table: string; key: string; target: string; action: string; valid: boolean }>`
			SELECT
				c.conname AS ${this.provider.sqlIdentifier("name")},
				t.relname AS ${this.provider.sqlIdentifier("table")},
				a.attname AS ${this.provider.sqlIdentifier("key")},
				r.relname AS ${this.provider.sqlIdentifier("target")},
				c.confdeltype::text AS ${this.provider.sqlIdentifier("action")},
				c.convalidated AS ${this.provider.sqlIdentifier("valid")}
			FROM ${this.provider.sqlIdentifier("pg_constraint")} c
			JOIN ${this.provider.sqlIdentifier("pg_class")} t ON t.oid = c.conrelid
			JOIN ${this.provider.sqlIdentifier("pg_class")} r ON r.oid = c.confrelid
			JOIN ${this.provider.sqlIdentifier("pg_attribute")} a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
			WHERE c.contype = ${"f"} AND t.relnamespace = ${"public"}::regnamespace
			ORDER BY c.conname
		`;
		return rows
			.filter(({ name, table }) => isDBIndexName(name) && tables.includes(table))
			.map(({ action, ...row }) => ({ ...row, foreign: action === "c" ? "cascade" : true }));
	}

	/** Add each missing foreign key `NOT VALID` and validate it. Replace a foreign key that changed. Drop an owned foreign key that is not declared. */
	protected override async getForeignKeyMigrations(
		keys: ImmutableArray<DBForeignKey>,
		tables: ImmutableArray<string>,
		known: ReadonlySet<string>,
	): Promise<ImmutableArray<SQLMigration>> {
		const live = new Map((tables.length ? await this.getForeignKeys(tables) : []).map(k => [k.name, k]));
		const migrations: SQLMigration[] = [];
		for (const key of keys) {
			const { name, table, collection } = key;
			if (!known.has(collection.name))
				throw new RequiredError(`Foreign key "${table}.${key.key}" needs table "${collection.name}"`, { received: key });
			const current = live.get(name);
			live.delete(name);
			if (current && current.key === key.key && current.target === collection.name && current.foreign === key.foreign) {
				if (!current.valid) migrations.push(this.getMigration(this.getValidateForeignKeyQuery(key)));
				continue;
			}
			if (current) migrations.push(this.getMigration(this.getDropForeignKeyQuery(current))); // A foreign key holds no data, so a changed one is replaced at once.
			migrations.push(this.getMigration(this.getAddForeignKeyQuery(key)), this.getMigration(this.getValidateForeignKeyQuery(key)));
		}
		for (const current of live.values()) migrations.push(this.getMigration(this.getDropForeignKeyQuery(current), true));
		return migrations;
	}

	/**
	 * Build the statement that adds a foreign key, with `NOT VALID`, so it does not check the rows that are there.
	 *
	 * @param key The foreign key, from `getDBForeignKeys()`.
	 * @returns The `ALTER TABLE ... ADD CONSTRAINT` SQL statement.
	 * @example migrator.getAddForeignKeyQuery(getDBForeignKeys(POSTS)[0]) // ALTER TABLE "posts" ADD CONSTRAINT "shelving_posts_owner_fkey" FOREIGN KEY ("owner") REFERENCES "users" ("id") ON DELETE NO ACTION NOT VALID;
	 * @see https://shelving.cc/db/PostgresMigrator/getAddForeignKeyQuery
	 */
	getAddForeignKeyQuery({ name, table, key, collection, foreign }: DBForeignKey): string {
		const action = foreign === "cascade" ? "CASCADE" : "NO ACTION";
		return `ALTER TABLE ${this.quoteIdentifier(table)} ADD CONSTRAINT ${this.quoteIdentifier(name)} FOREIGN KEY (${this.quoteIdentifier(key)}) REFERENCES ${this.quoteIdentifier(collection.name)} (${this.quoteIdentifier("id")}) ON DELETE ${action} NOT VALID;`;
	}

	/** Build the statement that checks the rows that were there before a foreign key. */
	protected getValidateForeignKeyQuery({ name, table }: DBForeignKey): string {
		return `ALTER TABLE ${this.quoteIdentifier(table)} VALIDATE CONSTRAINT ${this.quoteIdentifier(name)};`;
	}

	/** Build the statement that drops an owned foreign key. */
	protected getDropForeignKeyQuery({ name, table }: SQLTableForeignKey): string {
		return `ALTER TABLE ${this.quoteIdentifier(table)} DROP CONSTRAINT IF EXISTS ${this.quoteIdentifier(name)};`;
	}

	/** Make the index with `CONCURRENTLY`, make an index with a vector key with HNSW, and make an index with an array key (`key[]`) with GIN. */
	override getCreateIndexQuery<T extends Data>(collection: Collection<string, Identifier, T>, index: DBIndex): string {
		const { name, keys, unique } = index;
		const prefix = `CREATE INDEX CONCURRENTLY IF NOT EXISTS ${this.quoteIdentifier(name)} ON ${this.quoteIdentifier(collection.name)}`;
		const vectors = keys.filter(({ key }) => this.isVectorSchema(this.getIndexSchema(collection, index, key)));
		if (vectors.length) {
			const [vector] = vectors;
			if (!vector || vectors.length > 1 || unique || vector.mode !== "asc")
				throw new UnsupportedError(`Vector index "${name}" must have one ascending vector key and not be unique`, { received: index });
			return `${prefix} USING hnsw (${this.quoteIdentifier(vector.key.join("."))} vector_ip_ops);`;
		}
		if (keys.some(k => k.mode === "contains")) {
			if (unique) throw new UnsupportedError(`Array index "${name}" must not be unique`, { received: index });
			const columns = keys.map(({ key }) => this.quoteIdentifier(this.getIndexSchema(collection, index, key) ? key.join(".") : "id"));
			return `${prefix} USING gin (${columns.join(", ")});`;
		}
		return super.getCreateIndexQuery(collection, index).replace(/^CREATE (UNIQUE )?INDEX /, "CREATE $1INDEX CONCURRENTLY ");
	}

	protected override getDropIndexQuery(name: string): string {
		return `DROP INDEX CONCURRENTLY IF EXISTS ${this.quoteIdentifier(name)};`;
	}

	/** Install pgvector when a collection has a vector prop, and btree_gin when an array index has more than one key, if the extension is missing. */
	protected override async getSetupMigrations(
		collections: ImmutableArray<Collection<string, Identifier, Data>>,
	): Promise<ImmutableArray<SQLMigration>> {
		const needs: string[] = [];
		if (collections.some(c => Object.values<Schema<unknown>>(c.props).some(s => this.isVectorSchema(s)))) needs.push("vector");
		if (collections.some(c => c.indexes.some(i => i.keys.length > 1 && i.keys.some(k => k.mode === "contains")))) needs.push("btree_gin");
		if (!needs.length) return [];
		const rows = await this.provider.exec<{ extname: string }>`
			SELECT extname FROM ${this.provider.sqlIdentifier("pg_extension")} WHERE extname IN (${this.provider.sqlConcat(needs.map(n => this.provider.sql`${n}`))})
		`;
		const installed = new Set(rows.map(({ extname }) => extname));
		return needs.filter(n => !installed.has(n)).map(n => this.getMigration(`CREATE EXTENSION IF NOT EXISTS ${n};`));
	}

	/**
	 * Hold a PostgreSQL advisory lock on one reserved connection while the callback runs.
	 * - The callback gets a copy of this migrator that sends every query on that connection.
	 * - It tries `pg_try_advisory_lock()` again and again, and does not wait in `pg_advisory_lock()`. A waiting query has a snapshot, and `CREATE INDEX CONCURRENTLY` in the migrator that has the lock would wait for that snapshot, so the two would deadlock.
	 */
	protected override lock<X>(callback: (migrator: this) => Promise<X>): Promise<X> {
		return this.provider.reserve(async provider => {
			// A copy of this migrator that inherits everything from it, but uses the reserved provider.
			const migrator: this = Object.create(this, { provider: { value: provider } });
			while (
				!(
					await provider.exec<{ locked: boolean }>`SELECT pg_try_advisory_lock(${LOCK_KEY}::bigint) AS ${provider.sqlIdentifier("locked")}`
				)[0]?.locked
			)
				await getDelay(LOCK_DELAY);
			try {
				return await callback(migrator);
			} finally {
				await provider.exec`SELECT pg_advisory_unlock(${LOCK_KEY}::bigint)`;
			}
		});
	}

	protected override getCreateTableSuffix<TData extends Data>(_collection: Collection<string, Identifier, TData>): string {
		return "";
	}

	protected override getPropColumnDefinition(_name: string, schema: Schema<unknown>): string | undefined {
		const definition = this.definition(schema);
		return definition && `${definition} NULL DEFAULT NULL`;
	}

	/** Integer ids use an identity column. Other ids are `text`, and `SQLProvider.addItem()` makes them. */
	protected override getIDColumnDefinition<TData extends Data>(collection: Collection<string, Identifier, TData>): string {
		return _isIntegerID(collection) ? "integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY" : "text PRIMARY KEY";
	}

	protected override getAlterColumnMigrations(tableName: string, from: SQLTableColumn, to: SQLTableColumn): ImmutableArray<SQLMigration> {
		const parsedFrom = this.parseColumn(from);
		const parsedTo = this.parseColumn(to);
		if (!parsedFrom || !parsedTo || parsedFrom.generated || parsedTo.generated) return super.getAlterColumnMigrations(tableName, from, to);
		const table = this.quoteIdentifier(tableName);
		const column = this.quoteIdentifier(to.name);
		const migrations: string[] = [];
		if (parsedFrom.type !== parsedTo.type) {
			if (_areCompatibleTypes(parsedFrom.type, parsedTo.type)) {
				migrations.push(`ALTER TABLE ${table} ALTER COLUMN ${column} TYPE ${parsedTo.type} USING ${column}::${parsedTo.type};`);
			} else {
				return super.getAlterColumnMigrations(tableName, from, to);
			}
		}
		if (parsedFrom.primary !== parsedTo.primary) return super.getAlterColumnMigrations(tableName, from, to);
		if (parsedFrom.nullable !== parsedTo.nullable) {
			migrations.push(`ALTER TABLE ${table} ALTER COLUMN ${column} ${parsedTo.nullable ? "DROP" : "SET"} NOT NULL;`);
		}
		if ((parsedFrom.defaultValue ?? "NULL") !== (parsedTo.defaultValue ?? "NULL")) {
			// A primary key with no default drops the default, e.g. the random UUID default that older versions gave text ids.
			if (parsedTo.primary && !parsedTo.defaultValue) migrations.push(`ALTER TABLE ${table} ALTER COLUMN ${column} DROP DEFAULT;`);
			else migrations.push(`ALTER TABLE ${table} ALTER COLUMN ${column} SET DEFAULT ${parsedTo.defaultValue ?? "NULL"};`);
		}
		return migrations.length ? migrations.map(sql => this.getMigration(sql)) : super.getAlterColumnMigrations(tableName, from, to);
	}

	/** Map a schema to a column type that Bun's PostgreSQL client reads back as the same JavaScript value. */
	protected override definition<TValue>(schema: Schema<TValue>): string | undefined {
		const identifier = getSource(IdentifierSchema, schema);
		if (identifier) return _isIntegerID(identifier.collection) ? "integer" : "text"; // The same type as the id column it points at.
		const vector = getSource(VectorSchema, schema);
		if (vector) return `vector(${vector.size})`;
		if (getSource(StringSchema, schema) || getSource(ChoiceSchema, schema) || getSource(DateSchema, schema)) return "text";
		const num = getSource(NumberSchema, schema);
		if (num) return Number.isInteger(num.step) && num.min >= INT4_MIN && num.max <= INT4_MAX ? "integer" : "double precision";
		if (getSource(BooleanSchema, schema)) return "boolean";
		if (getSource(ArraySchema, schema) || getSource(DataSchema, schema) || getSource(DictionarySchema, schema)) return "jsonb";
		const value = schema.value;
		switch (typeof value) {
			case "string":
				return "text";
			case "number":
				return Number.isInteger(value) ? "integer" : "double precision";
			case "boolean":
				return "boolean";
			default:
				return undefined;
		}
	}

	protected getCurrentColumnStatement({
		generated,
		identity,
		name: _name,
		nullable,
		primary,
		type,
		value: rawValue,
	}: PostgreSQLColumnRow): string {
		const value = rawValue?.match(/^NULL::[\w ]+$/) ? null : rawValue; // A typed null default reads back as e.g. `NULL::vector`.
		if (identity && primary) return `${type} GENERATED ALWAYS AS IDENTITY PRIMARY KEY`;
		if (primary) return `${type} PRIMARY KEY${value ? ` DEFAULT ${value}` : ""}`;
		if (generated) return `${type} GENERATED ALWAYS AS (${value ?? "NULL"}) STORED`;
		return `${type}${nullable ? " NULL" : " NOT NULL"} DEFAULT ${value ?? "NULL"}`;
	}

	protected parseColumn({ name, statement }: SQLTableColumn):
		| {
				readonly defaultValue?: string | undefined;
				readonly generated: boolean;
				readonly name: string;
				readonly nullable: boolean;
				readonly primary?: boolean | undefined;
				readonly type: string;
		  }
		| undefined {
		if (statement.endsWith("GENERATED ALWAYS AS IDENTITY PRIMARY KEY")) {
			return { name, type: statement.replace(/\s+GENERATED ALWAYS AS IDENTITY PRIMARY KEY$/, ""), nullable: false, generated: false };
		}
		const primary = statement.match(/^(.+?) PRIMARY KEY(?: DEFAULT ([\s\S]+))?$/);
		if (primary) {
			const [, type, defaultValue] = primary;
			if (!type) return undefined;
			return { name, type, nullable: false, generated: false, primary: true, defaultValue };
		}
		const generated = statement.match(/^(.+?) GENERATED ALWAYS AS \(([\s\S]+)\) STORED$/);
		if (generated) {
			const type = generated[1];
			if (!type) return undefined;
			return { name, type, nullable: false, generated: true };
		}
		const normal = statement.match(/^(.+?) (NULL|NOT NULL) DEFAULT ([\s\S]+)$/);
		if (!normal) return undefined;
		const [, type, nullable, defaultValue] = normal;
		if (!type || !nullable || !defaultValue) return undefined;
		return { name, type, nullable: nullable === "NULL", generated: false, defaultValue };
	}
}

/** Whether a collection's ids are integers (a `NumberSchema` source with `step: 1`), which use an identity column. */
function _isIntegerID(collection: Collection<string, Identifier, Data>): boolean {
	return getSource(NumberSchema, collection.id)?.step === 1;
}

function _areCompatibleTypes(from: string, to: string): boolean {
	return (
		(COMPATIBLE_NUMBER_TYPES.includes(from) && COMPATIBLE_NUMBER_TYPES.includes(to)) ||
		(COMPATIBLE_STRING_TYPES.includes(from) && COMPATIBLE_STRING_TYPES.includes(to))
	);
}
