import { describe, expect, test } from "bun:test";
import { COLLECTION, ConstraintsDBProvider, INDEX, MemoryDBProvider } from "shelving/db";
import { RequiredError } from "shelving/error";
import { ARRAY, BOOLEAN, NUMBER, STRING, VECTOR } from "shelving/schema";
import type { Data } from "shelving/util/data";

const POSTS = COLLECTION(
	"posts",
	STRING,
	{ owner: STRING, when: NUMBER, public: BOOLEAN, tags: ARRAY(STRING), body: STRING },
	{
		indexes: [
			["owner", "!when"],
			["tags[]", "public", "!when"],
		],
		unindexed: { body: "No query reads it." },
	},
);
const DOCS = COLLECTION("docs", STRING, { type: STRING, vector: VECTOR(2) }, { indexes: [["type", "vector"]] });
const VECTOR_QUERY = new Float32Array([1, 0]);

function _provider(): ConstraintsDBProvider<string, Data> {
	return new ConstraintsDBProvider(new MemoryDBProvider<string>(), POSTS, DOCS, INDEX("posts", ["owner", "public", "when"]));
}

/** Get the error that a query throws. */
function _thrown(callback: () => unknown): unknown {
	try {
		callback();
	} catch (thrown) {
		return thrown;
	}
	return expect.unreachable();
}

describe("ConstraintsDBProvider", () => {
	test("passes a query that a declared index covers", async () => {
		const provider = _provider();
		await provider.setItem(POSTS, "a", { owner: "dave", when: 1, public: true, tags: ["x"], body: "" });
		expect(await provider.getQuery(POSTS, { owner: "dave", $order: "!when" })).toHaveLength(1);
		expect(await provider.countQuery(POSTS, { owner: "dave", $order: "!when", $limit: 5 })).toBe(1);
		expect(await provider.getQuery(POSTS, { "tags[]": "x", public: true, $order: "!when" })).toHaveLength(1);
		expect(await provider.getQuery(POSTS, { "tags[]": ["x", "y"], public: true, $order: "!when" })).toHaveLength(1);
	});
	test("passes a query that an index from INDEX() covers, with the equality keys in any order", () => {
		const provider = _provider();
		expect(() => provider.checkQuery(POSTS, { public: true, owner: "dave", $order: "when" })).not.toThrow();
		expect(() => provider.checkQuery(POSTS, { public: true, owner: ["dave", "sam"], "when>": 3 })).not.toThrow();
	});
	test("passes a query with only equality filters, or on one field", () => {
		const provider = _provider();
		expect(() => provider.checkQuery(POSTS, undefined)).not.toThrow();
		expect(() => provider.checkQuery(POSTS, {})).not.toThrow();
		expect(() => provider.checkQuery(POSTS, { owner: "dave", public: true, "tags[]": "x" })).not.toThrow();
		expect(() => provider.checkQuery(POSTS, { $order: "!when", $limit: 10 })).not.toThrow();
		expect(() => provider.checkQuery(POSTS, { "when>": 3, $order: "!when" })).not.toThrow();
		expect(() => provider.checkQuery(POSTS, { owner: "dave", $order: "owner" })).not.toThrow();
		expect(() => provider.checkQuery(POSTS, { owner: "dave", $order: "id" })).not.toThrow();
	});
	test("throws for a query that no index covers, and names the index it needs", () => {
		const provider = _provider();
		const thrown = _thrown(() => provider.checkQuery(POSTS, { public: true, $order: "!when" }));
		expect(thrown).toBeInstanceOf(RequiredError);
		expect((thrown as RequiredError).message).toBe(`Query on "posts" needs an index: INDEX("posts", ["public", "!when"])`);
		expect((thrown as RequiredError).index).toEqual(["public", "!when"]);
		expect((thrown as RequiredError).collection).toBe("posts");
	});
	test("throws in every method that takes a query", async () => {
		const provider = _provider();
		const query = { public: true, $order: "!when" } as const;
		expect(() => provider.getQuery(POSTS, query)).toThrow(RequiredError);
		expect(() => provider.countQuery(POSTS, query)).toThrow(RequiredError);
		expect(() => provider.getQuerySequence(POSTS, query)).toThrow(RequiredError);
		await expect(provider.getFirst(POSTS, query)).rejects.toThrow(RequiredError);
		await expect(provider.setQuery(POSTS, query, { owner: "", when: 0, public: true, tags: [], body: "" })).rejects.toThrow(RequiredError);
		await expect(provider.updateQuery(POSTS, query, { when: 1 })).rejects.toThrow(RequiredError);
		await expect(provider.deleteQuery(POSTS, query)).rejects.toThrow(RequiredError);
	});
	test("checks the direction of each order key", () => {
		const provider = _provider();
		expect(() => provider.checkQuery(POSTS, { owner: "dave", $order: "when" })).toThrow(RequiredError);
		expect(() => provider.checkQuery(POSTS, { $order: ["owner", "when"] })).toThrow(RequiredError);
		expect(() => provider.checkQuery(POSTS, { $order: ["owner", "!when"] })).not.toThrow();
	});
	test("puts a range key after the order keys", () => {
		const provider = _provider();
		expect(() => provider.checkQuery(POSTS, { owner: "dave", "when<": 3 })).toThrow(`INDEX("posts", ["owner", "when"])`);
		expect(() => provider.checkQuery(POSTS, { owner: "dave", "when<": 3, $order: "!when" })).not.toThrow();
		expect(() => provider.checkQuery(POSTS, { owner: "dave", "!public": true })).toThrow(`INDEX("posts", ["owner", "public"])`);
	});
	test("needs an array key for a contains filter", () => {
		const provider = _provider();
		expect(() => provider.checkQuery(POSTS, { "tags[]": "x", $order: "!when" })).toThrow(`INDEX("posts", ["tags[]", "!when"])`);
	});
	test("needs a vector index for a nearest query, after the filter keys", () => {
		const provider = _provider();
		expect(() => provider.checkQuery(DOCS, { type: "a", "vector~": VECTOR_QUERY, $limit: 3 })).not.toThrow();
		expect(() => provider.checkQuery(DOCS, { "vector~": VECTOR_QUERY })).toThrow(`INDEX("docs", ["vector"])`);
		const other = new ConstraintsDBProvider(new MemoryDBProvider<string>(), DOCS, INDEX("docs", ["vector"]));
		expect(() => other.checkQuery(DOCS, { "vector~": VECTOR_QUERY })).not.toThrow();
		expect(() => other.checkQuery(DOCS, { id: "a", "vector~": VECTOR_QUERY })).toThrow(`INDEX("docs", ["id", "vector"])`);
	});
	test("throws for a query that reads an unindexed key", () => {
		const provider = _provider();
		expect(() => provider.checkQuery(POSTS, { body: "x" })).toThrow(`cannot read unindexed key "body"`);
		expect(() => provider.checkQuery(POSTS, { $order: "body" })).toThrow(RequiredError);
	});
	test("needs an index for a collection that is not declared", () => {
		const provider = _provider();
		const OTHER = COLLECTION("other", STRING, { a: STRING, b: NUMBER });
		expect(() => provider.checkQuery(OTHER, { a: "x" })).not.toThrow();
		expect(() => provider.checkQuery(OTHER, { a: "x", $order: "b" })).toThrow(`INDEX("other", ["a", "b"])`);
	});
	test("throws for an index on a table that is not declared", () => {
		expect(() => new ConstraintsDBProvider(new MemoryDBProvider<string>(), POSTS, INDEX("users", ["name"]))).toThrow(RequiredError);
	});
	test("checks queries inside a transaction", async () => {
		const provider = _provider();
		await expect(provider.transact(async db => db.getQuery(POSTS, { public: true, $order: "!when" }))).rejects.toThrow(RequiredError);
	});
});
