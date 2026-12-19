import { describe, expect, test } from "bun:test";
import { COLLECTION, type CollectionIndex, type DBIndex, INDEX, PostgresMigrator, SQLProvider } from "shelving/db";
import { RequiredError, UnsupportedError } from "shelving/error";
import { ARRAY, BOOLEAN, DATA, DATE, INTEGER, NUMBER, type Schema, STRING, VECTOR } from "shelving/schema";
import type { ImmutableArray } from "shelving/util/array";

/** SQL provider that records each query as text, and says yes to every advisory lock. */
class TestSQLProvider extends SQLProvider {
	readonly queries: string[] = [];
	override async exec<T extends Record<string, unknown> = Record<string, unknown>>(strings: TemplateStringsArray): Promise<readonly T[]> {
		const text = strings.join("?").replaceAll(/\s+/g, " ").trim();
		this.queries.push(text);
		return (text.includes("pg_try_advisory_lock") ? [{ locked: true }] : []) as unknown as T[];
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
	test("throws for a vector index with more keys, a direction, or unique", () => {
		expect(() => migrator.getCreateIndexQuery(DOCS, _index(["vector", "owner"]))).toThrow(UnsupportedError);
		expect(() => migrator.getCreateIndexQuery(DOCS, _index(["!vector"]))).toThrow(UnsupportedError);
		expect(() => migrator.getCreateIndexQuery(DOCS, _index({ keys: ["vector"], unique: true }))).toThrow(UnsupportedError);
	});
	test("makes a GIN index on an array key", () => {
		expect(migrator.getCreateIndexQuery(DOCS, _index(["tags[]"]))).toBe(
			`CREATE INDEX CONCURRENTLY IF NOT EXISTS "shelving_docs_tags_contains" ON "docs" USING gin ("tags");`,
		);
	});
	test("throws for an array key with more keys, or unique", () => {
		expect(() => migrator.getCreateIndexQuery(DOCS, _index(["tags[]", "!when"]))).toThrow(UnsupportedError);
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
