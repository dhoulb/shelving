import { describe, expect, test } from "bun:test";
import { SQL } from "bun";
import { BunPostgresProvider } from "shelving/bun";
import {
	COLLECTION,
	Collection,
	FOREIGN,
	INTEGER_ID,
	MemoryDBProvider,
	PostgresMigrator,
	SELF,
	STRING_ID,
	ValidationDBProvider,
} from "shelving/db";
import { UnsupportedError } from "shelving/error";
import { ARRAY, DATA, DICTIONARY, NULLABLE, NUMBER, OPTIONAL, STRING, VECTOR } from "shelving/schema";
import type { Data } from "shelving/util/data";
import type { Identifier, Item } from "shelving/util/item";
import type { Updates } from "shelving/util/update";
import {
	basic1,
	basic2,
	basic999,
	BASICS_COLLECTION,
	JOIN_COLLECTIONS,
	testDBDifferential,
	testDBJoins,
	testDBProvider,
	testSQLMigrator,
} from "../test/index.js";

type _MockQuery = { readonly text: string; readonly values: readonly unknown[]; readonly tx: boolean };
type _MockIdentifier = { readonly identifier: string };
type _MockSQLOptions = { readonly rows?: unknown[][]; readonly failures?: unknown[] };

/** Create a mock `Bun.SQL` object that records queries, replies with queued rows, and implements `begin()` with queued failures. */
function _createMockSQL({ rows = [], failures = [] }: _MockSQLOptions = {}) {
	const queries: _MockQuery[] = [];
	const begins: string[] = [];
	const state = { commits: 0, rollbacks: 0 };
	const make = (tx: boolean) => {
		return (strings: TemplateStringsArray | string, ...values: unknown[]): unknown => {
			if (typeof strings === "string") return { identifier: strings };
			const params: unknown[] = [];
			const text = _render(strings, values, params).replaceAll(/\s+/g, " ").trim();
			queries.push({ text, values: params, tx });
			return Promise.resolve(rows.shift() ?? []);
		};
	};
	const sql = Object.assign(make(false), {
		begin: async (options: string, callback: (tx: unknown) => unknown): Promise<unknown> => {
			begins.push(options);
			const failure = failures.shift();
			if (failure) {
				state.rollbacks++;
				throw failure;
			}
			try {
				const result = await callback(make(true));
				state.commits++;
				return result;
			} catch (thrown) {
				state.rollbacks++;
				throw thrown;
			}
		},
	}) as unknown as SQL;
	return { sql, queries, begins, state };
}

/** Render a flat tagged-template query (values are bindable parameters or mock identifier tokens — `SQLFragment` pre-flattens everything else) into text plus bound params. */
function _render(strings: readonly string[], values: readonly unknown[], params: unknown[]): string {
	let text = strings[0] ?? "";
	for (const [i, value] of values.entries()) {
		if (_isIdentifier(value)) text += `"${value.identifier}"`;
		else {
			params.push(value);
			text += `$${params.length}`;
		}
		text += strings[i + 1] ?? "";
	}
	return text;
}

const _isIdentifier = (value: unknown): value is _MockIdentifier => !!value && typeof value === "object" && "identifier" in value;

/** Create a `SQL.PostgresError` with a given SQLSTATE, as Bun raises for server errors. */
function _createPostgresError(errno: string): SQL.PostgresError {
	return new SQL.PostgresError(`postgres error ${errno}`, { code: "ERR_POSTGRES_SERVER_ERROR", errno });
}

describe("BunPostgresProvider (mock)", () => {
	test("transact() runs the callback's queries on the transaction connection and commits", async () => {
		const mock = _createMockSQL({ rows: [[basic1], []] });
		const provider = new BunPostgresProvider<string, Data>(mock.sql);
		const result = await provider.transact(async tx => {
			expect(await tx.getItem(BASICS_COLLECTION, "basic1")).toMatchObject(basic1);
			await tx.setItem(BASICS_COLLECTION, "basic2", basic2);
			return 123;
		});
		// The callback's value is returned and the transaction began serializable and committed.
		expect(result).toBe(123);
		expect(mock.begins).toEqual(["isolation level serializable"]);
		expect(mock.state).toEqual({ commits: 1, rollbacks: 0 });
		// Every query ran on the transaction connection, not the outer pool.
		expect(mock.queries.length).toBe(2);
		expect(mock.queries.every(q => q.tx)).toBe(true);
		expect(mock.queries[0]!.text).toStartWith(`SELECT * FROM "basics"`);
		expect(mock.queries[1]!.text).toStartWith(`INSERT INTO "basics"`);
	});

	test("transact() rolls back and rethrows when the callback throws", async () => {
		const mock = _createMockSQL();
		const provider = new BunPostgresProvider<string, Data>(mock.sql);
		try {
			await provider.transact(async tx => {
				await tx.setItem(BASICS_COLLECTION, "basic2", basic2);
				throw new Error("nope");
			});
			expect.unreachable();
		} catch (thrown) {
			expect(thrown).toBeInstanceOf(Error);
			expect((thrown as Error).message).toBe("nope");
		}
		// The transaction rolled back and was not retried.
		expect(mock.begins.length).toBe(1);
		expect(mock.state).toEqual({ commits: 0, rollbacks: 1 });
	});

	test("transact() retries serialization failures and deadlocks then succeeds", async () => {
		const mock = _createMockSQL({ failures: [_createPostgresError("40001"), _createPostgresError("40P01")] });
		const provider = new BunPostgresProvider<string, Data>(mock.sql);
		expect(await provider.transact(async () => 123)).toBe(123);
		expect(mock.begins.length).toBe(3);
		expect(mock.state).toEqual({ commits: 1, rollbacks: 2 });
	});

	test("transact() throws the final contention error after exhausting retries", async () => {
		const failure = _createPostgresError("40001");
		const mock = _createMockSQL({ failures: [failure, failure, failure, failure, failure] });
		const provider = new BunPostgresProvider<string, Data>(mock.sql);
		try {
			await provider.transact(async () => 123);
			expect.unreachable();
		} catch (thrown) {
			expect(thrown).toBe(failure);
		}
		expect(mock.begins.length).toBe(5);
	}, 10000); // Backoff delays add up across five attempts.

	test("transact() rethrows non-retryable errors immediately", async () => {
		const failure = _createPostgresError("23505"); // Unique violation is not contention.
		const mock = _createMockSQL({ failures: [failure] });
		const provider = new BunPostgresProvider<string, Data>(mock.sql);
		try {
			await provider.transact(async () => 123);
			expect.unreachable();
		} catch (thrown) {
			expect(thrown).toBe(failure);
		}
		expect(mock.begins.length).toBe(1);
	});

	test("query writes with a $limit select their rows in a subquery", async () => {
		const mock = _createMockSQL();
		const provider = new BunPostgresProvider<string, Data>(mock.sql);
		await provider.deleteQuery(BASICS_COLLECTION, { group: "a", $order: "num", $limit: 2 });
		await provider.updateQuery(BASICS_COLLECTION, { group: "a", $order: "num" }, { str: "X" });
		// `UPDATE` and `DELETE` do not accept `ORDER BY` or `LIMIT` in Postgres.
		expect(mock.queries.map(q => q.text)).toEqual([
			`DELETE FROM "basics" WHERE "id" IN (SELECT "id" FROM "basics" WHERE "group" = $1 ORDER BY "num" ASC LIMIT $2)`,
			`UPDATE "basics" SET "str" = $1 WHERE "group" = $2`,
		]);
	});

	test("nested keys bind their path as text[] and their values as jsonb", async () => {
		const mock = _createMockSQL();
		const provider = new BunPostgresProvider<string, Data>(mock.sql);
		await provider.getQuery(BASICS_COLLECTION, { "sub.num>": 2, $order: "sub.num" });
		await provider.updateItem(BASICS_COLLECTION, "basic1", { "=sub.str": "X" });
		expect(mock.queries[0]).toMatchObject({
			text: `SELECT * FROM "basics" WHERE "sub" #> $1::text[] > $2::text::jsonb ORDER BY "sub" #> $3::text[] ASC`,
			values: ['{"num"}', "2", '{"num"}'],
		});
		expect(mock.queries[1]).toMatchObject({
			text: `UPDATE "basics" SET "sub" = jsonb_set(COALESCE("sub", '{}'::jsonb), $1::text[], $2::text::jsonb) WHERE "id" = $3`,
			values: ['{"str"}', '"X"', "basic1"],
		});
	});

	test("transact() rejects nested transactions", async () => {
		const mock = _createMockSQL();
		const provider = new BunPostgresProvider<string, Data>(mock.sql);
		await provider.transact(async tx => {
			expect(() => tx.transact(async () => undefined)).toThrow(UnsupportedError);
		});
	});
});

// Run the universal DBProvider contract suite (and Postgres-specific integration tests) against a real PostgreSQL when one is available.
// Run via: bun run postgres — scripts/postgres.ts provisions the test database and fixture tables, runs this file with POSTGRES_URL set, then tears down.
const POSTGRES_URL = process.env.POSTGRES_URL;
if (POSTGRES_URL) {
	const sql = new SQL(POSTGRES_URL);
	const provider = new BunPostgresProvider<string, Data>(sql);
	const createProvider = () => provider;

	testDBProvider("BunPostgresProvider", createProvider, { realtime: false, transactions: true });
	testDBDifferential("BunPostgresProvider", createProvider, { unorderedArrays: true });
	const createJoinProvider = async () => {
		// Drop the tables, so each suite starts with empty tables and number ids from 1.
		for (const { name } of JOIN_COLLECTIONS) await sql`DROP TABLE IF EXISTS ${sql(name)}`;
		const joins = new BunPostgresProvider<Identifier, Data>(sql);
		await new PostgresMigrator(joins).migrate(...JOIN_COLLECTIONS);
		return joins;
	};
	testDBJoins("BunPostgresProvider", createJoinProvider);
	testDBJoins("ValidationDBProvider on BunPostgresProvider", async () => new ValidationDBProvider(await createJoinProvider()));
	testSQLMigrator("PostgresMigrator on BunPostgresProvider", options => new PostgresMigrator(provider, options));

	test("BunPostgresProvider: concurrent transactions retry and preserve every increment", async () => {
		await createProvider();
		await provider.deleteQuery(BASICS_COLLECTION, {});
		await provider.setItem(BASICS_COLLECTION, "counter", { ...basic999, num: 0 });
		await Promise.all(
			Array.from({ length: 3 }, () =>
				provider.transact(async tx => {
					const { id: _id, ...data } = await tx.requireItem(BASICS_COLLECTION, "counter");
					await tx.setItem(BASICS_COLLECTION, "counter", { ...data, num: (data.num as number) + 1 });
				}),
			),
		);
		expect((await provider.requireItem(BASICS_COLLECTION, "counter")).num).toBe(3);
	}, 30000); // Contended serializable transactions back off between retries, so allow extra time.

	describe("BunPostgresProvider: rows", () => {
		const ROWS = COLLECTION("rows", STRING, {
			name: STRING,
			nick: OPTIONAL(STRING),
			note: NULLABLE(STRING),
			count: OPTIONAL(NUMBER),
			stats: OPTIONAL(DICTIONARY(NUMBER)),
			deep: OPTIONAL(DATA({ a: OPTIONAL(DICTIONARY(NUMBER)) })),
			tags: OPTIONAL(ARRAY(STRING)),
		});
		const rows = ROWS as unknown as Collection<string, string, Data>; // `as` needed: the tests write rows that leave optional props out.
		const update = (id: string, updates: Data) => provider.updateItem(rows, id, updates as Updates<Item<string, Data>>); // `as` needed: the keys are update keys.

		test("reads a missing optional prop as missing, and a nullable prop as null", async () => {
			await provider.exec`DROP TABLE IF EXISTS ${provider.sqlIdentifier("rows")}`;
			await new PostgresMigrator(provider).migrate(ROWS);
			await provider.setItem(rows, "a", { name: "A", note: null });
			const item = await provider.requireItem(rows, "a");
			expect(item).toEqual({ id: "a", name: "A", note: null });
			expect(() => ROWS.item.validate(item)).not.toThrow();
			expect(await provider.getQuery(rows, { name: "A" })).toEqual([item]);
		});

		test("setItem() replaces the whole row, so a prop it leaves out is gone", async () => {
			await provider.setItem(rows, "b", { name: "B", nick: "Bee", note: "x" });
			await provider.setItem(rows, "b", { name: "B", note: null });
			expect(await provider.getItem(rows, "b")).toEqual({ id: "b", name: "B", note: null });
		});

		test("updates sum a missing number from zero, and add to a missing array", async () => {
			await provider.setItem(rows, "c", { name: "C", note: null });
			await update("c", { "+=count": 2, "+[]tags": ["x"] });
			await update("c", { "+=count": 3, "+[]tags": ["y", "x"] });
			expect(await provider.getItem(rows, "c")).toMatchObject({ count: 5, tags: ["x", "y"] });
		});

		test("updates more than one nested key of a column, and make the missing objects on the path", async () => {
			await provider.setItem(rows, "d", { name: "D", note: null });
			await update("d", { "+=stats.a": 1, "+=stats.b": 2, "deep.a.x": 3, "+=deep.a.y": 4 });
			await update("d", { "+=stats.a": 10, "=stats.c": 5 });
			expect(await provider.getItem(rows, "d")).toMatchObject({ stats: { a: 11, b: 2, c: 5 }, deep: { a: { x: 3, y: 4 } } });
		});
	});

	describe("PostgresMigrator on BunPostgresProvider: vectors and locks", () => {
		const DOCS = COLLECTION("docs", STRING, { title: STRING, vector: VECTOR(3) }, { indexes: [["vector"]] });
		const LOCKED = COLLECTION("locked", STRING, { a: STRING, b: NUMBER }, { indexes: [["a"], { keys: ["!b"], unique: true }] });

		test("makes a vector column and an HNSW index, and sorts a nearest query the same as MemoryDBProvider", async () => {
			await provider.exec`DROP TABLE IF EXISTS ${provider.sqlIdentifier("docs")}`;
			const migrator = new PostgresMigrator(provider);
			await migrator.migrate(DOCS);
			expect(await migrator.getMigrations(DOCS)).toEqual([]);
			const rows = await provider.exec<{
				def: string;
			}>`SELECT indexdef AS ${provider.sqlIdentifier("def")} FROM pg_indexes WHERE indexname = ${DOCS.indexes[0]?.name}`;
			expect(rows[0]?.def).toContain("USING hnsw (vector vector_ip_ops)");

			// Write the same items to Postgres and to memory.
			const memory = new MemoryDBProvider<string, Data>();
			const docs = {
				a: { title: "A", vector: new Float32Array([1, 0, 0]) },
				b: { title: "B", vector: new Float32Array([0, 1, 0]) },
				c: { title: "C", vector: new Float32Array([0.5, 0.5, 0]) },
				d: { title: "D", vector: new Float32Array([-1, 0, 0]) },
			};
			for (const [id, data] of Object.entries(docs)) {
				await provider.setItem(DOCS, id, data);
				await memory.setItem(DOCS, id, data);
			}
			const query = { "vector~": new Float32Array([0.9, 0.1, 0]), $limit: 3 };
			const items = await provider.getQuery(DOCS, query);
			expect(items.map(({ id }) => id)).toEqual(["a", "c", "b"]);
			expect(items.map(({ id }) => id)).toEqual((await memory.getQuery(DOCS, query)).map(({ id }) => id));
			expect(items[0]?.vector).toEqual(new Float32Array([1, 0, 0]));
			expect((await provider.getItem(DOCS, "c"))?.vector).toEqual(new Float32Array([0.5, 0.5, 0]));
		});

		test("makes a GIN index on an array key, which a contains query can use", async () => {
			const TAGGED = COLLECTION("tagged", STRING, { tags: ARRAY(STRING) }, { indexes: [["tags[]"]] });
			await provider.exec`DROP TABLE IF EXISTS ${provider.sqlIdentifier("tagged")}`;
			const migrator = new PostgresMigrator(provider);
			await migrator.migrate(TAGGED);
			expect(await migrator.getMigrations(TAGGED)).toEqual([]);
			const rows = await provider.exec<{
				def: string;
			}>`SELECT indexdef AS ${provider.sqlIdentifier("def")} FROM pg_indexes WHERE indexname = ${TAGGED.indexes[0]?.name}`;
			expect(rows[0]?.def).toContain("USING gin (tags)");
			await provider.setItem(TAGGED, "a", { tags: ["x", "y"] });
			await provider.setItem(TAGGED, "b", { tags: ["y"] });
			expect((await provider.getQuery(TAGGED, { "tags[]": "x" })).map(({ id }) => id)).toEqual(["a"]);
		});

		test("makes a GIN index with btree_gin for an array key with other keys, which a query can use", async () => {
			const POSTS = COLLECTION(
				"posts",
				STRING,
				{ squads: ARRAY(STRING), challenge: STRING, when: NUMBER },
				{ indexes: [["squads[]", "challenge", "!when"]] },
			);
			await provider.exec`DROP TABLE IF EXISTS ${provider.sqlIdentifier("posts")}`;
			const migrator = new PostgresMigrator(provider);
			await migrator.migrate(POSTS);
			expect(await migrator.getMigrations(POSTS)).toEqual([]);
			const rows = await provider.exec<{
				def: string;
			}>`SELECT indexdef AS ${provider.sqlIdentifier("def")} FROM pg_indexes WHERE indexname = ${POSTS.indexes[0]?.name}`;
			expect(rows[0]?.def).toContain('USING gin (squads, challenge, "when")');
			await provider.setItem(POSTS, "a", { squads: ["s1", "s2"], challenge: "c1", when: 1 });
			await provider.setItem(POSTS, "b", { squads: ["s1"], challenge: "c1", when: 2 });
			await provider.setItem(POSTS, "c", { squads: ["s2"], challenge: "c1", when: 3 });
			const query = { "squads[]": "s1", challenge: "c1", $order: "!when" } as const;
			expect((await provider.getQuery(POSTS, query)).map(({ id }) => id)).toEqual(["b", "a"]);
		});

		test("makes an HNSW index on the vector key of an index with other keys", async () => {
			const FOUND = COLLECTION("found", STRING, { type: STRING, vector: VECTOR(3) }, { indexes: [["type", "vector"]] });
			await provider.exec`DROP TABLE IF EXISTS ${provider.sqlIdentifier("found")}`;
			const migrator = new PostgresMigrator(provider);
			await migrator.migrate(FOUND);
			expect(await migrator.getMigrations(FOUND)).toEqual([]);
			const rows = await provider.exec<{
				def: string;
			}>`SELECT indexdef AS ${provider.sqlIdentifier("def")} FROM pg_indexes WHERE indexname = ${FOUND.indexes[0]?.name}`;
			expect(rows[0]?.def).toContain("USING hnsw (vector vector_ip_ops)");
		});

		test("migrate() calls at the same time take turns and all succeed", async () => {
			await provider.exec`DROP TABLE IF EXISTS ${provider.sqlIdentifier("locked")}`;
			await Promise.all(Array.from({ length: 3 }, () => new PostgresMigrator(provider).migrate(LOCKED)));
			expect(await new PostgresMigrator(provider).getMigrations(LOCKED)).toEqual([]);
		}, 30000);

		test("migrateSQL() calls at the same time run the step one time", async () => {
			await provider.exec`DROP TABLE IF EXISTS ${provider.sqlIdentifier("migration")}`;
			const results = await Promise.all(
				Array.from({ length: 3 }, () => new PostgresMigrator(provider).migrateSQL("once", `UPDATE "locked" SET "b" = 1`)),
			);
			expect(results.filter(Boolean)).toHaveLength(1);
		}, 30000);
	});

	describe("PostgresMigrator on BunPostgresProvider: foreign keys", () => {
		const USERS = COLLECTION("fk_users", STRING_ID, { name: STRING });
		const POSTS = COLLECTION("fk_posts", STRING_ID, { owner: FOREIGN(USERS), title: STRING }, { indexes: [["owner"]] });
		const COMMENTS = COLLECTION("fk_comments", INTEGER_ID, { post: FOREIGN(POSTS, true), text: STRING }, { indexes: [["post"]] });
		const db = new BunPostgresProvider<Identifier, Data>(sql);

		test("makes foreign keys that block a missing target, block a delete, and cascade a delete", async () => {
			for (const table of ["fk_comments", "fk_posts", "fk_users"]) await db.exec`DROP TABLE IF EXISTS ${db.sqlIdentifier(table)}`;
			const migrator = new PostgresMigrator(db);
			await migrator.migrate(USERS, POSTS, COMMENTS);
			expect(await migrator.getMigrations(USERS, POSTS, COMMENTS)).toEqual([]);

			// String ids are 20-character keys, and number ids come from the identity column.
			const dave = await db.addItem(USERS, { name: "Dave" });
			expect(dave).toMatch(/^[0-9a-z]{20}$/);
			await expect(db.setItem(POSTS, "p1", { owner: "nobody", title: "One" })).rejects.toThrow();
			await db.setItem(POSTS, "p1", { owner: dave, title: "One" });
			const comment = await db.addItem(COMMENTS, { post: "p1", text: "Hi" });
			expect(comment).toBeNumber();

			// `FOREIGN()` blocks the delete of a user with posts, and `FOREIGN(x, true)` deletes the comments of a post.
			await expect(db.deleteItem(USERS, dave)).rejects.toThrow();
			await db.deleteItem(POSTS, "p1");
			expect(await db.getItem(COMMENTS, comment)).toBe(undefined);
			await db.deleteItem(USERS, dave);
			expect(await db.getItem(USERS, dave)).toBe(undefined);
		});

		test("makes a foreign key on the table itself for a SELF prop, and cascades through the chain", async () => {
			const FOLDERS = COLLECTION(
				"fk_folders",
				STRING_ID,
				{ parent: NULLABLE(FOREIGN(SELF, true)), name: STRING },
				{ indexes: [["parent"]] },
			);
			await db.exec`DROP TABLE IF EXISTS ${db.sqlIdentifier("fk_folders")}`;
			const migrator = new PostgresMigrator(db);
			await migrator.migrate(FOLDERS);
			expect(await migrator.getMigrations(FOLDERS)).toEqual([]);
			await db.setItem(FOLDERS, "root", { parent: null, name: "Root" });
			await db.setItem(FOLDERS, "a", { parent: "root", name: "A" });
			await db.setItem(FOLDERS, "b", { parent: "a", name: "B" });
			await expect(db.setItem(FOLDERS, "c", { parent: "nope", name: "C" })).rejects.toThrow();
			await db.deleteItem(FOLDERS, "root");
			expect(await db.countQuery(FOLDERS, {})).toBe(0);
		});

		test("drops the random UUID default that older versions gave text ids", async () => {
			await db.exec`DROP TABLE IF EXISTS ${db.sqlIdentifier("fk_legacy")}`;
			await db.exec`CREATE TABLE "fk_legacy" ("id" text PRIMARY KEY DEFAULT (gen_random_uuid())::text, "name" text NULL DEFAULT NULL)`;
			const LEGACY = COLLECTION("fk_legacy", STRING_ID, { name: STRING });
			const migrator = new PostgresMigrator(db);
			expect(await migrator.getMigrations(LEGACY)).toEqual([
				{ sql: `ALTER TABLE "fk_legacy" ALTER COLUMN "id" DROP DEFAULT;`, held: false },
			]);
			await migrator.migrate(LEGACY);
			expect(await migrator.getMigrations(LEGACY)).toEqual([]);
		});
	});
}

describe("BunPostgresProvider vectors (mock)", () => {
	const VECTORS = new Collection("vectors", STRING, { vector: VECTOR(2) });
	test("binds a vector as pgvector text", async () => {
		const mock = _createMockSQL({ rows: [[]] });
		const provider = new BunPostgresProvider<string, Data>(mock.sql);
		await provider.setItem(VECTORS, "v1", { vector: new Float32Array([0.5, 1]) });
		expect(mock.queries[0]).toMatchObject({
			text: `INSERT INTO "vectors" ("id", "vector") VALUES ($1, $2::vector) ON CONFLICT ("id") DO UPDATE SET "vector" = $3::vector`,
			values: ["v1", "[0.5,1]", "[0.5,1]"],
		});
	});
	test("sorts a nearest query by inner product, and leaves out rows with no vector", async () => {
		const mock = _createMockSQL({ rows: [[{ id: "v1", vector: "[0.5,1]" }]] });
		const provider = new BunPostgresProvider<string, Data>(mock.sql);
		const items = await provider.getQuery(VECTORS, { "vector~": new Float32Array([1, 0]), $limit: 5 });
		expect(mock.queries[0]).toMatchObject({
			text: `SELECT * FROM "vectors" WHERE "vector" IS NOT NULL ORDER BY "vector" <#> $1::vector LIMIT $2`,
			values: ["[1,0]", 5],
		});
		expect(items[0]?.vector).toEqual(new Float32Array([0.5, 1]));
	});
	test("reads a vector back as a VectorArray", async () => {
		const mock = _createMockSQL({ rows: [[{ id: "v1", vector: "[0.25,-1]" }]] });
		const provider = new BunPostgresProvider<string, Data>(mock.sql);
		expect((await provider.getItem(VECTORS, "v1"))?.vector).toEqual(new Float32Array([0.25, -1]));
	});
});
