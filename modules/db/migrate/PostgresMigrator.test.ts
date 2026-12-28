import { describe, expect, test } from "bun:test";
import {
	COLLECTION,
	type CollectionIndex,
	type DBIndex,
	FOREIGN,
	getDBForeignKeys,
	ID,
	INDEX,
	INTEGER_ID,
	PostgresMigrator,
	SQLProvider,
	type SQLTableForeignKey,
	STRING_ID,
} from "shelving/db";
import { RequiredError, UnsupportedError } from "shelving/error";
import { ARRAY, BOOLEAN, DATA, DATE, INTEGER, NULLABLE, NUMBER, type Schema, STRING, VECTOR } from "shelving/schema";
import type { ImmutableArray } from "shelving/util/array";

/** SQL provider that records each query as text, says yes to every advisory lock, and has the given live foreign keys. */
class TestSQLProvider extends SQLProvider {
	readonly queries: string[] = [];
	readonly foreignKeys: ReadonlyArray<Omit<SQLTableForeignKey, "foreign"> & { action: string }>;
	constructor(foreignKeys: ReadonlyArray<Omit<SQLTableForeignKey, "foreign"> & { action: string }> = []) {
		super();
		this.foreignKeys = foreignKeys;
	}
	override async exec<T extends Record<string, unknown> = Record<string, unknown>>(strings: TemplateStringsArray): Promise<readonly T[]> {
		const text = strings.join("?").replaceAll(/\s+/g, " ").trim();
		this.queries.push(text);
		if (text.includes("pg_try_advisory_lock")) return [{ locked: true }] as unknown as T[];
		if (text.includes("confdeltype")) return this.foreignKeys as unknown as T[];
		return [];
	}
}

class TestPostgresMigrator extends PostgresMigrator<TestSQLProvider> {
	exposeDefinition(schema: Schema<unknown>): string | undefined {
		return this.definition(schema);
	}
}

const DOCS_PROPS = { owner: STRING, when: NUMBER, tags: ARRAY(STRING), vector: VECTOR(3) };
const DOCS = COLLECTION("docs", STRING, DOCS_PROPS);

/** Get the named index that `DOCS` makes from an index declaration. */
function _index(index: CollectionIndex<{ owner: string; when: number; tags: ImmutableArray<string>; vector: Float32Array }>): DBIndex {
	return COLLECTION("docs", STRING, DOCS_PROPS, { indexes: [index] }).indexes[0]!;
}

test("PostgresMigrator: maps schemas to types that Bun reads back as the same values", () => {
	const migrator = new TestPostgresMigrator(new TestSQLProvider());
	expect(migrator.exposeDefinition(STRING)).toBe("text");
	expect(migrator.exposeDefinition(DATE)).toBe("text");
	expect(migrator.exposeDefinition(NUMBER)).toBe("double precision");
	expect(migrator.exposeDefinition(INTEGER)).toBe("double precision"); // Outside the `integer` range.
	expect(migrator.exposeDefinition(BOOLEAN)).toBe("boolean");
	expect(migrator.exposeDefinition(ARRAY(STRING))).toBe("jsonb");
	expect(migrator.exposeDefinition(DATA({ name: STRING }))).toBe("jsonb");
	expect(migrator.exposeDefinition(VECTOR(768))).toBe("vector(768)");
});

describe("PostgresMigrator: foreign keys", () => {
	const USERS = COLLECTION("users", STRING_ID, { name: STRING });
	const ORDERS = COLLECTION("orders", INTEGER_ID, { total: NUMBER });
	const POSTS = COLLECTION(
		"posts",
		STRING_ID,
		{ owner: FOREIGN(USERS), order: NULLABLE(FOREIGN(ORDERS, true)), editor: ID(USERS) },
		{ indexes: [["owner"], ["order"]] },
	);
	const [OWNER, ORDER] = getDBForeignKeys(POSTS);

	test("gives an IdentifierSchema prop the type of the id column it points at", () => {
		const migrator = new TestPostgresMigrator(new TestSQLProvider());
		expect(migrator.exposeDefinition(FOREIGN(USERS))).toBe("text");
		expect(migrator.exposeDefinition(NULLABLE(FOREIGN(ORDERS, true)))).toBe("integer");
		expect(migrator.exposeDefinition(ID(ORDERS))).toBe("integer");
		expect(migrator.getCreateTableQuery(USERS)).toContain(`"id" text PRIMARY KEY,`);
		expect(migrator.getCreateTableQuery(ORDERS)).toContain(`"id" integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,`);
	});
	test("builds the statement that adds a foreign key NOT VALID", () => {
		const migrator = new PostgresMigrator(new TestSQLProvider());
		expect(migrator.getAddForeignKeyQuery(OWNER!)).toBe(
			`ALTER TABLE "posts" ADD CONSTRAINT "shelving_posts_owner_fkey" FOREIGN KEY ("owner") REFERENCES "users" ("id") ON DELETE NO ACTION NOT VALID;`,
		);
		expect(migrator.getAddForeignKeyQuery(ORDER!)).toBe(
			`ALTER TABLE "posts" ADD CONSTRAINT "shelving_posts_order_fkey" FOREIGN KEY ("order") REFERENCES "orders" ("id") ON DELETE CASCADE NOT VALID;`,
		);
	});
	test("makes the tables, then the indexes, then adds and validates each foreign key", async () => {
		const migrator = new PostgresMigrator(new TestSQLProvider());
		const sql = (await migrator.getMigrations(USERS, ORDERS, POSTS)).map(m => m.sql);
		expect(sql.slice(0, 3).every(s => s.startsWith("CREATE TABLE"))).toBe(true);
		expect(sql.slice(5)).toEqual([
			migrator.getAddForeignKeyQuery(OWNER!),
			`ALTER TABLE "posts" VALIDATE CONSTRAINT "shelving_posts_owner_fkey";`,
			migrator.getAddForeignKeyQuery(ORDER!),
			`ALTER TABLE "posts" VALIDATE CONSTRAINT "shelving_posts_order_fkey";`,
		]);
	});
	test("throws for a foreign key with no index that starts with its prop", async () => {
		const migrator = new PostgresMigrator(new TestSQLProvider());
		const BAD = COLLECTION("bad", STRING_ID, { owner: FOREIGN(USERS), when: NUMBER }, { indexes: [["when", "owner"]] });
		await expect(migrator.getMigrations(USERS, BAD)).rejects.toThrow(
			`Foreign key "bad.owner" needs an index that starts with "owner", e.g. INDEX("bad", ["owner"])`,
		);
		expect(await migrator.getMigrations(USERS, BAD, INDEX("bad", ["owner", "!when"]))).toHaveLength(6);
	});
	test("throws for a foreign key to a table that does not exist", async () => {
		const migrator = new PostgresMigrator(new TestSQLProvider());
		await expect(migrator.getMigrations(USERS, POSTS)).rejects.toThrow(`Foreign key "posts.order" needs table "orders"`);
	});
	test("keeps a foreign key that matches, and validates one that is not valid", async () => {
		const live = [
			{ name: "shelving_posts_owner_fkey", table: "posts", key: "owner", target: "users", action: "a", valid: true },
			{ name: "shelving_posts_order_fkey", table: "posts", key: "order", target: "orders", action: "c", valid: false },
		];
		const migrator = new PostgresMigrator(new TestSQLProvider(live));
		const sql = (await migrator.getMigrations(USERS, ORDERS, POSTS)).map(m => m.sql);
		expect(sql.filter(s => s.startsWith("ALTER TABLE"))).toEqual([`ALTER TABLE "posts" VALIDATE CONSTRAINT "shelving_posts_order_fkey";`]);
	});
	test("replaces a foreign key that changed", async () => {
		const live = [{ name: "shelving_posts_owner_fkey", table: "posts", key: "owner", target: "users", action: "c", valid: true }];
		const migrator = new PostgresMigrator(new TestSQLProvider(live));
		const migrations = (await migrator.getMigrations(USERS, ORDERS, POSTS)).filter(m => m.sql.includes("shelving_posts_owner_fkey"));
		expect(migrations).toEqual([
			{ sql: `ALTER TABLE "posts" DROP CONSTRAINT IF EXISTS "shelving_posts_owner_fkey";`, held: false },
			{ sql: migrator.getAddForeignKeyQuery(OWNER!), held: false },
			{ sql: `ALTER TABLE "posts" VALIDATE CONSTRAINT "shelving_posts_owner_fkey";`, held: false },
		]);
	});
	test("drops an owned foreign key that is not declared only with the drop option", async () => {
		const live = [
			{ name: "shelving_posts_old_fkey", table: "posts", key: "old", target: "users", action: "a", valid: true },
			{ name: "posts_custom_fkey", table: "posts", key: "custom", target: "users", action: "a", valid: true },
			{ name: "shelving_other_owner_fkey", table: "other", key: "owner", target: "users", action: "a", valid: true },
		];
		const drop = `ALTER TABLE "posts" DROP CONSTRAINT IF EXISTS "shelving_posts_old_fkey";`;
		const held = await new PostgresMigrator(new TestSQLProvider(live)).getMigrations(USERS, ORDERS, POSTS);
		expect(held.filter(m => m.sql.includes("DROP CONSTRAINT"))).toEqual([{ sql: drop, held: true }]);
		const dropped = await new PostgresMigrator(new TestSQLProvider(live), { drop: true }).getMigrations(USERS, ORDERS, POSTS);
		expect(dropped.filter(m => m.sql.includes("DROP CONSTRAINT"))).toEqual([{ sql: drop, held: false }]);
	});
});

describe("PostgresMigrator: getCreateIndexQuery()", () => {
	const migrator = new PostgresMigrator(new TestSQLProvider());
	test("makes an index concurrently", () => {
		expect(migrator.getCreateIndexQuery(DOCS, _index(["owner", "!when"]))).toBe(
			`CREATE INDEX CONCURRENTLY IF NOT EXISTS "shelving_docs_owner_when_desc" ON "docs" ("owner", "when" DESC);`,
		);
		expect(migrator.getCreateIndexQuery(DOCS, _index({ keys: ["owner"], unique: true }))).toBe(
			`CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS "shelving_docs_owner_unique" ON "docs" ("owner");`,
		);
	});
	test("makes an HNSW index on a vector", () => {
		expect(migrator.getCreateIndexQuery(DOCS, _index(["vector"]))).toBe(
			`CREATE INDEX CONCURRENTLY IF NOT EXISTS "shelving_docs_vector" ON "docs" USING hnsw ("vector" vector_ip_ops);`,
		);
	});
	test("makes an HNSW index on the vector key of an index with more keys", () => {
		expect(migrator.getCreateIndexQuery(DOCS, _index(["owner", "vector"]))).toBe(
			`CREATE INDEX CONCURRENTLY IF NOT EXISTS "shelving_docs_owner_vector" ON "docs" USING hnsw ("vector" vector_ip_ops);`,
		);
	});
	test("throws for a vector index with a direction, or unique", () => {
		expect(() => migrator.getCreateIndexQuery(DOCS, _index(["!vector"]))).toThrow(UnsupportedError);
		expect(() => migrator.getCreateIndexQuery(DOCS, _index({ keys: ["vector"], unique: true }))).toThrow(UnsupportedError);
	});
	test("makes a GIN index on an array key", () => {
		expect(migrator.getCreateIndexQuery(DOCS, _index(["tags[]"]))).toBe(
			`CREATE INDEX CONCURRENTLY IF NOT EXISTS "shelving_docs_tags_contains" ON "docs" USING gin ("tags");`,
		);
	});
	test("makes a GIN index with every key for an array key with more keys", () => {
		expect(migrator.getCreateIndexQuery(DOCS, _index(["tags[]", "owner", "!when"]))).toBe(
			`CREATE INDEX CONCURRENTLY IF NOT EXISTS "shelving_docs_tags_contains_owner_when_desc" ON "docs" USING gin ("tags", "owner", "when");`,
		);
	});
	test("throws for a unique array index", () => {
		expect(() => migrator.getCreateIndexQuery(DOCS, _index({ keys: ["tags[]"], unique: true }))).toThrow(UnsupportedError);
	});
	test("throws for a key that is not a prop", () => {
		expect(() => migrator.getCreateIndexQuery(DOCS, INDEX("docs", ["nope"]))).toThrow(RequiredError);
	});
});

describe("PostgresMigrator: getMigrations()", () => {
	test("installs pgvector, then makes the table, then the index", async () => {
		const migrator = new PostgresMigrator(new TestSQLProvider());
		const migrations = await migrator.getMigrations(COLLECTION("docs", STRING, DOCS_PROPS, { indexes: [["vector"]] }));
		expect(migrations.map(m => m.held)).toEqual([false, false, false]);
		expect(migrations[0]?.sql).toBe("CREATE EXTENSION IF NOT EXISTS vector;");
		expect(migrations[1]?.sql).toContain(`"vector" vector(3) NULL DEFAULT NULL`);
		expect(migrations[2]?.sql).toContain("USING hnsw");
	});
	test("installs btree_gin for an array index with more keys", async () => {
		const migrator = new PostgresMigrator(new TestSQLProvider());
		const migrations = await migrator.getMigrations(COLLECTION("docs", STRING, DOCS_PROPS, { indexes: [["tags[]", "!when"]] }));
		expect(migrations.map(m => m.sql)).toContain("CREATE EXTENSION IF NOT EXISTS btree_gin;");
	});
	test("makes an index from INDEX() on the table of a collection in the list", async () => {
		const migrator = new PostgresMigrator(new TestSQLProvider());
		const migrations = await migrator.getMigrations(DOCS, INDEX("docs", ["owner", "!when"]));
		expect(migrations.at(-1)?.sql).toBe(
			`CREATE INDEX CONCURRENTLY IF NOT EXISTS "shelving_docs_owner_when_desc" ON "docs" ("owner", "when" DESC);`,
		);
	});
	test("throws for an index from INDEX() on a table that no collection in the list has", async () => {
		const migrator = new PostgresMigrator(new TestSQLProvider());
		await expect(migrator.getMigrations(DOCS, INDEX("posts", ["owner"]))).rejects.toThrow(RequiredError);
	});
});

describe("PostgresMigrator: migrate()", () => {
	test("holds an advisory lock while it runs, and runs the statements outside a transaction", async () => {
		const provider = new TestSQLProvider();
		await new PostgresMigrator(provider).migrate(COLLECTION("docs", STRING, DOCS_PROPS, { indexes: [["owner"]] }));
		const { queries } = provider;
		expect(queries[0]).toStartWith("SELECT pg_try_advisory_lock(");
		expect(queries.at(-1)).toStartWith("SELECT pg_advisory_unlock(");
		expect(queries).toContain(`CREATE INDEX CONCURRENTLY IF NOT EXISTS "shelving_docs_owner" ON "docs" ("owner");`);
		expect(queries.some(q => q.startsWith("BEGIN"))).toBe(false);
	});
	test("releases the lock when a statement fails", async () => {
		const provider = new TestSQLProvider();
		const migrator = new PostgresMigrator(provider);
		const BAD = COLLECTION("bad", STRING, { data: VECTOR(2) }, { indexes: [["!data"]] });
		try {
			await migrator.migrate(BAD);
			expect.unreachable();
		} catch (thrown) {
			expect(thrown).toBeInstanceOf(UnsupportedError);
		}
		expect(provider.queries.at(-1)).toStartWith("SELECT pg_advisory_unlock(");
	});
});
