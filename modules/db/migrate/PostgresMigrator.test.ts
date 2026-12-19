import { describe, expect, test } from "bun:test";
import { COLLECTION, INDEX, PostgresMigrator, SQLProvider } from "shelving/db";
import { UnsupportedError } from "shelving/error";
import { ARRAY, BOOLEAN, DATA, DATE, INTEGER, NUMBER, type Schema, STRING, VECTOR } from "shelving/schema";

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

const DOCS = COLLECTION("docs", STRING, { owner: STRING, when: NUMBER, vector: VECTOR(3) });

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
		expect(migrator.getCreateIndexQuery(INDEX(DOCS, ["owner", "!when"]))).toBe(
			`CREATE INDEX CONCURRENTLY IF NOT EXISTS "shelving_docs_owner_when_desc" ON "docs" ("owner", "when" DESC);`,
		);
		expect(migrator.getCreateIndexQuery(INDEX(DOCS, ["owner"], { unique: true }))).toBe(
			`CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS "shelving_docs_owner_unique" ON "docs" ("owner");`,
		);
	});
	test("makes an HNSW index on a vector", () => {
		expect(migrator.getCreateIndexQuery(INDEX(DOCS, ["vector"]))).toBe(
			`CREATE INDEX CONCURRENTLY IF NOT EXISTS "shelving_docs_vector" ON "docs" USING hnsw ("vector" vector_ip_ops);`,
		);
	});
	test("throws for a vector index with more keys, a direction, or unique", () => {
		expect(() => migrator.getCreateIndexQuery(INDEX(DOCS, ["vector", "owner"]))).toThrow(UnsupportedError);
		expect(() => migrator.getCreateIndexQuery(INDEX(DOCS, ["!vector"]))).toThrow(UnsupportedError);
		expect(() => migrator.getCreateIndexQuery(INDEX(DOCS, ["vector"], { unique: true }))).toThrow(UnsupportedError);
	});
	test("throws for a key that is not a prop", () => {
		expect(() => migrator.getCreateIndexQuery({ ...INDEX(DOCS, ["owner"]), orders: [{ key: ["nope"], direction: "asc" }] })).toThrow();
	});
});

describe("PostgresMigrator: getMigrations()", () => {
	test("installs pgvector, then makes the table, then the index", async () => {
		const migrator = new PostgresMigrator(new TestSQLProvider());
		const migrations = await migrator.getMigrations(DOCS, INDEX(DOCS, ["vector"]));
		expect(migrations.map(m => m.held)).toEqual([false, false, false]);
		expect(migrations[0]?.sql).toBe("CREATE EXTENSION IF NOT EXISTS vector;");
		expect(migrations[1]?.sql).toContain(`"vector" vector(3) NULL DEFAULT NULL`);
		expect(migrations[2]?.sql).toContain("USING hnsw");
	});
});

describe("PostgresMigrator: migrate()", () => {
	test("holds an advisory lock while it runs, and runs the statements outside a transaction", async () => {
		const provider = new TestSQLProvider();
		await new PostgresMigrator(provider).migrate(DOCS, INDEX(DOCS, ["owner"]));
		const { queries } = provider;
		expect(queries[0]).toStartWith("SELECT pg_try_advisory_lock(");
		expect(queries.at(-1)).toStartWith("SELECT pg_advisory_unlock(");
		expect(queries).toContain(`CREATE INDEX CONCURRENTLY IF NOT EXISTS "shelving_docs_owner" ON "docs" ("owner");`);
		expect(queries.some(q => q.startsWith("BEGIN"))).toBe(false);
	});
	test("releases the lock when a statement fails", async () => {
		const provider = new TestSQLProvider();
		const migrator = new PostgresMigrator(provider);
		const BAD = COLLECTION("bad", STRING, { data: VECTOR(2) });
		try {
			await migrator.migrate(BAD, INDEX(BAD, ["!data"]));
			expect.unreachable();
		} catch (thrown) {
			expect(thrown).toBeInstanceOf(UnsupportedError);
		}
		expect(provider.queries.at(-1)).toStartWith("SELECT pg_advisory_unlock(");
	});
});
