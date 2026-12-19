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
import { ThroughSchema } from "../../schema/ThroughSchema.js";
import { VectorSchema } from "../../schema/VectorSchema.js";
import { type ImmutableArray, isArray } from "../../util/array.js";
import type { Data } from "../../util/data.js";
import type { Identifier } from "../../util/item.js";
import { getSource } from "../../util/source.js";
import { type Collection, type DBDeclaration, getDBTables } from "../collection/Collection.js";
import type { DBIndex } from "../collection/DBIndex.js";
import { type DBForeignKey, getDBForeignKeys, type IdentifierForeign } from "../collection/IdentifierSchema.js";
import type { SQLProvider } from "../provider/SQLProvider.js";
import { DBMigrator } from "./DBMigrator.js";

// Constants.
const _MIGRATION_TABLE = "migration";

/**
 * Column definition in a live SQL table, pairing a column name with its raw definition statement.
 * @see https://shelving.cc/db/SQLTableColumn
 */
export type SQLTableColumn = {
	readonly name: string;
	readonly statement: string;
};

/**
 * Existing SQL table schema keyed by column name, as read back from the database.
 * @see https://shelving.cc/db/SQLTable
 */
export type SQLTable = {
	readonly columns: Readonly<Record<string, SQLTableColumn>>;
	readonly name: string;
	readonly sql?: string | undefined;
};

/**
 * Index in a live SQL table that a migrator owns, as read back from the database.
 * @see https://shelving.cc/db/SQLTableIndex
 */
export type SQLTableIndex = {
	readonly name: string;
	readonly table: string;
	/** `false` when the database could not finish the index, e.g. after a failed `CREATE INDEX CONCURRENTLY`. The migrator drops it and makes it again. */
	readonly valid?: boolean | undefined;
};

/**
 * Foreign key in a live SQL table that a migrator owns, as read back from the database.
 * @see https://shelving.cc/db/SQLTableForeignKey
 */
export type SQLTableForeignKey = {
	readonly name: string;
	readonly table: string;
	/** The column that holds the id. */
	readonly key: string;
	/** The table that the id points at. */
	readonly target: string;
	/** What a delete of the target does. */
	readonly foreign: IdentifierForeign;
	/** `false` when the database has not checked the rows that were there before the foreign key, e.g. after a failed `VALIDATE CONSTRAINT`. The migrator checks them again. */
	readonly valid: boolean;
};

/**
 * One SQL statement that `SQLMigrator.getMigrations()` returns.
 * @see https://shelving.cc/db/SQLMigration
 */
export type SQLMigration = {
	/** The SQL statement. */
	readonly sql: string;
	/** `true` when `SQLMigrator.migrate()` holds the statement back: it drops a column, an index or a foreign key, and the `drop` option is off. */
	readonly held: boolean;
};

/**
 * Allowed options for `SQLMigrator`.
 * @see https://shelving.cc/db/SQLMigratorOptions
 */
export interface SQLMigratorOptions {
	/**
	 * Run statements that drop a column, an index or a foreign key.
	 * - When this is off, `migrate()` holds back each `DROP COLUMN`, `DROP INDEX` and `DROP CONSTRAINT`, and `getMigrations()` marks them as `held`.
	 * - A column that changes to a type the database can not convert is dropped and added again. When this is off, both statements are held back, so the column keeps its old type and its data.
	 * @default false
	 */
	readonly drop?: boolean | undefined;
}

/**
 * Shared SQL migration logic that diffs collection schemas against live tables to produce migration statements.
 *
 * - A table has an `id` column, then one column for each top-level prop, the same layout that `SQLProvider` reads and writes.
 * - Scalar props get a typed column. Arrays, dictionaries and nested data get a JSON column.
 * - Prop columns allow `NULL`, so a column added to an existing table needs no default.
 * - Indexes in `Collection.indexes`, and indexes from `INDEX()` in the list, are made when they are missing. An index that the migrator made, on a table it migrates, is dropped when no collection or `INDEX()` in the list declares it.
 * - A `FOREIGN()` or `CASCADE()` prop needs a declared index that starts with the prop, so a delete of a target can find the rows that point at it. A backend that has foreign keys makes them (see `PostgresMigrator`).
 * - Statements that drop a column, an index or a foreign key only run with the `drop` option (see `SQLMigratorOptions`).
 * - Subclasses implement backend-specific schema inspection and column definitions (e.g. SQLite, PostgreSQL).
 *
 * @see https://shelving.cc/db/SQLMigrator
 */
export abstract class SQLMigrator<T extends SQLProvider<never, never> = SQLProvider> extends DBMigrator<T> {
	/**
	 * Whether `migrate()` runs statements that drop a column, an index or a foreign key.
	 * @see https://shelving.cc/db/SQLMigrator/drop
	 */
	readonly drop: boolean;

	constructor(provider: T, { drop = false }: SQLMigratorOptions = {}) {
		super(provider);
		this.drop = drop;
	}

	/** Run each statement from `getMigrations()` against the provider in order, except the statements that are `held`. */
	async migrate(...declarations: ImmutableArray<DBDeclaration>): Promise<void> {
		await this.lock(async migrator => {
			for (const { sql, held } of await migrator.getMigrations(...declarations))
				if (!held) await migrator.provider.exec(_getTemplateStrings(sql));
		});
	}

	/**
	 * Run a named SQL step one time, for a change that `migrate()` can not make, e.g. to copy data into a new column.
	 *
	 * - Records the name in a `migration` table (made when it is missing). A step with a name that is in the table does not run again.
	 * - Records the name after the statements run. If a statement fails, the name is not recorded, so the step runs again next time.
	 * - The statements do not run in a transaction. Write each statement so it is safe to run again.
	 *
	 * @param name Unique name for the step, e.g. `"2026-12-copy-titles"`.
	 * @param sql One SQL statement, or a list of statements to run in order.
	 * @returns `true` if the step ran, or `false` if it ran before.
	 * @example await migrator.migrateSQL("copy-titles", `UPDATE "posts" SET "title" = "name"`)
	 * @see https://shelving.cc/db/SQLMigrator/migrateSQL
	 */
	migrateSQL(name: string, sql: string | ImmutableArray<string>): Promise<boolean> {
		return this.lock(async ({ provider }) => {
			const table = provider.sqlIdentifier(_MIGRATION_TABLE);
			const column = provider.sqlIdentifier("name");
			await provider.exec`CREATE TABLE IF NOT EXISTS ${table} (${column} TEXT PRIMARY KEY, ${provider.sqlIdentifier("time")} TEXT NOT NULL)`;
			if ((await provider.exec`SELECT ${column} FROM ${table} WHERE ${column} = ${name}`).length) return false;
			for (const statement of isArray(sql) ? sql : [sql]) await provider.exec(_getTemplateStrings(statement));
			await provider.exec`INSERT INTO ${table} ${provider.sqlValues({ name, time: new Date().toISOString() })}`;
			return true;
		});
	}

	/**
	 * Compute the SQL statements needed to bring the tables into line with the given collection schemas and indexes, without executing them.
	 *
	 * - Lists every statement, also the statements that `migrate()` holds back (their `held` is `true`).
	 *
	 * @param declarations The collections whose schemas and indexes (see `Collection.indexes`) the tables should match, and indexes from `INDEX()`.
	 * @returns Promise resolving to the ordered list of SQL migration statements.
	 * @throws `RequiredError` if an index from `INDEX()` is on a table that no collection in the list has.
	 * @throws `RequiredError` if a `FOREIGN()` or `CASCADE()` prop has no declared index that starts with the prop.
	 * @example const migrations = await migrator.getMigrations(USERS, POSTS, INDEX("posts", ["owner", "!when"]))
	 * @see https://shelving.cc/db/SQLMigrator/getMigrations
	 */
	async getMigrations(...declarations: ImmutableArray<DBDeclaration>): Promise<ImmutableArray<SQLMigration>> {
		const tables = getDBTables(declarations, this.getMigrations);
		const collections = tables.map(t => t.collection);
		const existing = new Set(await this.getTables());
		const migrations: SQLMigration[] = [...(await this.getSetupMigrations(collections))];
		for (const collection of collections) {
			const table = existing.has(collection.name) ? await this.getTable(collection.name) : undefined;
			migrations.push(...this.getTableMigrations(collection, table));
		}

		// Make the missing indexes, then drop the owned indexes that are not declared, on the tables this run migrates.
		const live = new Map((tables.length ? await this.getIndexes(collections.map(c => c.name)) : []).map(i => [i.name, i]));
		const wanted = new Set<string>();
		for (const { collection, indexes } of tables) {
			for (const index of indexes) {
				wanted.add(index.name);
				const current = live.get(index.name);
				if (current?.valid === false) migrations.push(this.getMigration(this.getDropIndexQuery(index.name))); // A broken index holds no data.
				if (!current || current.valid === false) migrations.push(this.getMigration(this.getCreateIndexQuery(collection, index)));
			}
		}
		for (const name of live.keys()) if (!wanted.has(name)) migrations.push(this.getMigration(this.getDropIndexQuery(name), true));

		// Check that an index starts with each foreign key, then make and drop the foreign keys.
		const keys: DBForeignKey[] = [];
		for (const { collection, indexes } of tables) {
			for (const key of getDBForeignKeys(collection)) {
				if (!indexes.some(({ keys: [first] }) => first?.mode !== "contains" && first?.key.join(".") === key.key))
					throw new RequiredError(
						`Foreign key "${collection.name}.${key.key}" needs an index that starts with "${key.key}", e.g. INDEX("${collection.name}", ["${key.key}"])`,
						{ received: key, caller: this.getMigrations },
					);
				keys.push(key);
			}
		}
		const names = collections.map(c => c.name);
		migrations.push(...(await this.getForeignKeyMigrations(keys, names, new Set([...existing, ...names]))));
		return migrations;
	}

	/**
	 * Get the statements that make the declared foreign keys and drop the owned foreign keys that are not declared.
	 * - It gets the declared foreign keys on the tables that this run migrates, the names of those tables, and the names of every table that exists after the tables are made.
	 * - The base implementation makes no foreign keys. A backend with foreign keys overrides it (see `PostgresMigrator`).
	 */
	protected async getForeignKeyMigrations(
		_keys: ImmutableArray<DBForeignKey>,
		_tables: ImmutableArray<string>,
		_known: ReadonlySet<string>,
	): Promise<ImmutableArray<SQLMigration>> {
		return [];
	}

	/**
	 * Build the `CREATE INDEX` statement for an index on a collection.
	 *
	 * @param collection The collection whose table the index is on.
	 * @param index The index to create, from `Collection.indexes` or `INDEX()`.
	 * @returns The `CREATE INDEX` SQL statement.
	 * @throws `RequiredError` if a key is not the `id` or a prop of the collection.
	 * @throws `UnsupportedError` if a key is nested or an array key (`key[]`), or the backend can not index the prop.
	 * @example migrator.getCreateIndexQuery(POSTS, POSTS.indexes[0]) // CREATE INDEX IF NOT EXISTS "shelving_posts_when_desc" ON "posts" ("when" DESC);
	 * @see https://shelving.cc/db/SQLMigrator/getCreateIndexQuery
	 */
	getCreateIndexQuery<T extends Data>(collection: Collection<string, Identifier, T>, index: DBIndex): string {
		const { name, keys, unique } = index;
		const columns = keys.map(({ key, mode }) => {
			const schema = this.getIndexSchema(collection, index, key);
			if (this.isVectorSchema(schema)) throw new UnsupportedError(`Cannot make vector index "${name}"`, { received: index });
			if (mode === "contains") throw new UnsupportedError(`Cannot make array index "${name}"`, { received: index });
			return `${this.quoteIdentifier(schema ? key[0] : "id")}${mode === "desc" ? " DESC" : ""}`;
		});
		return `CREATE ${unique ? "UNIQUE " : ""}INDEX IF NOT EXISTS ${this.quoteIdentifier(name)} ON ${this.quoteIdentifier(collection.name)} (${columns.join(", ")});`;
	}

	/** Get the schema of the prop an index key names, or `undefined` for the `id` key. Throws if the key is nested or not a prop. */
	protected getIndexSchema<T extends Data>(
		collection: Collection<string, Identifier, T>,
		{ name }: DBIndex,
		key: ImmutableArray<string>,
	): Schema<unknown> | undefined {
		const [column] = key;
		if (key.length !== 1 || !column) throw new UnsupportedError(`Cannot index nested key in "${name}"`, { received: key });
		if (column === "id") return undefined;
		const schema: Schema<unknown> | undefined = collection.props[column];
		if (!schema) throw new RequiredError(`Index "${name}" key "${column}" must be a prop of "${collection.name}"`, { received: key });
		return schema;
	}

	/** Whether a schema is a vector (`VectorSchema`), which needs a special column and index type. */
	protected isVectorSchema(schema: Schema<unknown> | undefined): boolean {
		return !!schema && !!getSource(VectorSchema, schema);
	}

	/** Build the statement that drops an owned index. */
	protected getDropIndexQuery(name: string): string {
		return `DROP INDEX IF EXISTS ${this.quoteIdentifier(name)};`;
	}

	/** Make a migration. A statement that drops data is `held` when the `drop` option is off. */
	protected getMigration(sql: string, drop = false): SQLMigration {
		return { sql, held: drop && !this.drop };
	}

	/**
	 * Run a callback while this migrator is the only one that changes the database.
	 * - The base implementation does not lock. Subclasses can override it to take a database lock, and to give the callback a migrator that uses one connection.
	 */
	protected lock<X>(callback: (migrator: this) => Promise<X>): Promise<X> {
		return callback(this);
	}

	/** Get the statements that must run before the tables are made, e.g. to install a database extension. */
	protected async getSetupMigrations(
		_collections: ImmutableArray<Collection<string, Identifier, Data>>,
	): Promise<ImmutableArray<SQLMigration>> {
		return [];
	}

	/**
	 * Build the `CREATE TABLE` statement for a collection, with its `id` column and one column for each top-level prop.
	 *
	 * @param collection The collection to create a table for.
	 * @returns The `CREATE TABLE` SQL statement.
	 * @example migrator.getCreateTableQuery(users) // CREATE TABLE "users" (...)
	 * @see https://shelving.cc/db/SQLMigrator/getCreateTableQuery
	 */
	getCreateTableQuery<T extends Data>(collection: Collection<string, Identifier, T>): string {
		const suffix = this.getCreateTableSuffix(collection);
		return `CREATE TABLE ${this.quoteIdentifier(collection.name)} (\n${this.getCreateTableColumns(collection)
			.map(column => `  ${this.getTableColumnDefinition(column)}`)
			.join(",\n")}\n)${suffix};`;
	}

	/**
	 * Get the full set of columns for a collection's table: the `id` column, then one column for each top-level prop.
	 *
	 * @param collection The collection to get columns for.
	 * @returns The ordered list of table columns.
	 * @example migrator.getCreateTableColumns(users)
	 * @see https://shelving.cc/db/SQLMigrator/getCreateTableColumns
	 */
	getCreateTableColumns<T extends Data>(collection: Collection<string, Identifier, T>): readonly SQLTableColumn[] {
		return [
			this.getIDColumn(collection),
			...Object.entries<Schema<unknown>>(collection.props).map(([name, schema]) => this.getPropColumn(name, schema)),
		];
	}

	protected getColumnMigrations(
		tableName: string,
		from: SQLTableColumn | undefined,
		to: SQLTableColumn | undefined,
	): ImmutableArray<SQLMigration> {
		if (to) {
			if (!from) return [this.getMigration(this.getAddColumnQuery(tableName, to))];
			if (!this.isSameColumn(from, to)) return this.getAlterColumnMigrations(tableName, from, to);
			return [];
		}
		if (!from) return [];
		return [this.getMigration(this.getDropColumnQuery(tableName, from.name), true)];
	}

	/** Change a column by dropping it and adding it again. Both statements drop data, so both are held back when the `drop` option is off. */
	protected getAlterColumnMigrations(tableName: string, from: SQLTableColumn, to: SQLTableColumn): ImmutableArray<SQLMigration> {
		return [
			this.getMigration(this.getDropColumnQuery(tableName, from.name), true),
			this.getMigration(this.getAddColumnQuery(tableName, to), true),
		];
	}

	protected getTableColumnDefinition({ name, statement }: SQLTableColumn): string {
		return `${this.quoteIdentifier(name)} ${statement}`;
	}

	protected getAddColumnQuery(tableName: string, column: SQLTableColumn): string {
		if (column.name === "id") throw new UnsupportedError(`Cannot add primary key column to existing table "${tableName}"`);
		return `ALTER TABLE ${this.quoteIdentifier(tableName)} ADD COLUMN ${this.getTableColumnDefinition(column)};`;
	}

	protected getDropColumnQuery(tableName: string, columnName: string): string {
		if (columnName === "id") throw new UnsupportedError(`Cannot drop primary key column from existing table "${tableName}"`);
		return `ALTER TABLE ${this.quoteIdentifier(tableName)} DROP COLUMN ${this.quoteIdentifier(columnName)};`;
	}

	protected getTableMigrations<T extends Data>(
		collection: Collection<string, Identifier, T>,
		table: SQLTable | undefined,
	): ImmutableArray<SQLMigration> {
		if (!table) return [this.getMigration(this.getCreateTableQuery(collection))];
		const desired = this.getCreateTableColumns(collection);
		const wanted = new Map(desired.map(column => [column.name, column]));
		const migrations: SQLMigration[] = [];
		for (const column of desired) migrations.push(...this.getColumnMigrations(table.name, table.columns[column.name], column));
		for (const column of Object.values(table.columns)) {
			if (!wanted.has(column.name)) migrations.push(...this.getColumnMigrations(table.name, column, undefined));
		}
		return migrations;
	}

	protected getIDColumn<T extends Data>(collection: Collection<string, Identifier, T>): SQLTableColumn {
		return { name: "id", statement: this.getIDColumnDefinition(collection) };
	}

	protected getPropColumn(name: string, schema: Schema<unknown>): SQLTableColumn {
		const statement = this.getPropColumnDefinition(name, schema);
		if (!statement) throw new UnsupportedError(`Cannot make SQL column for "${name}"`, { received: schema });
		return { name, statement };
	}

	/** Whether a schema is stored as JSON: arrays, dictionaries and nested data. */
	protected isJSONSchema(schema: Schema<unknown>): boolean {
		const unwrapped = _unwrapSchema(schema);
		return unwrapped instanceof DataSchema || unwrapped instanceof ArraySchema || unwrapped instanceof DictionarySchema;
	}

	protected isSameColumn(from: SQLTableColumn, to: SQLTableColumn): boolean {
		return _normaliseSQL(from.statement) === _normaliseSQL(to.statement);
	}

	protected quoteIdentifier(value: string): string {
		return `"${value.replaceAll(`"`, `""`)}"`;
	}

	protected quoteString(value: string): string {
		return `'${value.replaceAll(`'`, `''`)}'`;
	}

	protected abstract getTables(): Promise<readonly string[]>;
	protected abstract getTable(name: string): Promise<SQLTable | undefined>;
	/** Get the indexes that this migrator owns (see `isDBIndexName()`) on a set of tables. */
	protected abstract getIndexes(tables: ImmutableArray<string>): Promise<ImmutableArray<SQLTableIndex>>;
	protected abstract getCreateTableSuffix<T extends Data>(collection: Collection<string, Identifier, T>): string;
	/** Get the column definition for a prop, e.g. `TEXT`, or `undefined` if the backend can not store the schema. */
	protected abstract getPropColumnDefinition(name: string, schema: Schema<unknown>): string | undefined;
	protected abstract getIDColumnDefinition<T extends Data>(collection: Collection<string, Identifier, T>): string;

	protected definition<TValue>(schema: Schema<TValue>): string | undefined {
		const unwrapped = _unwrapSchema(schema);
		if (unwrapped instanceof DataSchema || unwrapped instanceof ArraySchema || unwrapped instanceof DictionarySchema) return undefined;
		if (unwrapped instanceof NumberSchema) return unwrapped.step === 1 ? "INTEGER" : "REAL";
		if (unwrapped instanceof BooleanSchema) return "INTEGER";
		if (unwrapped instanceof StringSchema || unwrapped instanceof ChoiceSchema || unwrapped instanceof DateSchema) return "TEXT";
		switch (typeof unwrapped.value) {
			case "boolean":
				return "INTEGER";
			case "number":
				return Number.isInteger(unwrapped.value) ? "INTEGER" : "REAL";
			case "string":
				return "TEXT";
			default:
				return undefined;
		}
	}
}

function _unwrapSchema<TValue>(schema: Schema<TValue>): Schema<TValue> {
	let current: Schema<TValue> = schema;
	while (current instanceof ThroughSchema) current = current.source;
	return current;
}

function _normaliseSQL(value: string): string {
	return value.replaceAll(/\s+/g, " ").trim();
}

function _getTemplateStrings(value: string): TemplateStringsArray {
	return Object.assign([value], { raw: [value] }) as TemplateStringsArray;
}
