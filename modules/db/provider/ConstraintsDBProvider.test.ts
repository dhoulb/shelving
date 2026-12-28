import { describe, expect, test } from "bun:test";
import { COLLECTION, ConstraintsDBProvider, FOREIGN, INDEX, MemoryDBProvider, SELF, STRING_ID } from "shelving/db";
import { RequiredError, ValueError } from "shelving/error";
import { ARRAY, BOOLEAN, NULLABLE, NUMBER, STRING, VECTOR } from "shelving/schema";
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
	test("passes a query on the whole table or by id with no index", () => {
		const provider = _provider();
		expect(() => provider.checkQuery(POSTS, undefined)).not.toThrow();
		expect(() => provider.checkQuery(POSTS, {})).not.toThrow();
		expect(() => provider.checkQuery(POSTS, { $limit: 10 })).not.toThrow();
		expect(() => provider.checkQuery(POSTS, { id: ["a", "b"], owner: "dave", $order: "!when" })).not.toThrow();
		expect(() => provider.checkQuery(POSTS, { $order: "id" })).not.toThrow();
	});
	test("needs an index for a query on one key", () => {
		const provider = _provider();
		expect(() => provider.checkQuery(POSTS, { $order: "!when", $limit: 10 })).toThrow(`INDEX("posts", ["!when"])`);
		expect(() => provider.checkQuery(POSTS, { "when>": 3, $order: "!when" })).toThrow(`INDEX("posts", ["!when"])`);
		expect(() => provider.checkQuery(POSTS, { public: true, "id>": "a", $order: "id" })).toThrow(`INDEX("posts", ["public"])`);
	});
	test("passes a query with only equality keys, or one key, that starts a longer index", () => {
		const provider = _provider();
		expect(() => provider.checkQuery(POSTS, { owner: "dave" })).not.toThrow();
		expect(() => provider.checkQuery(POSTS, { owner: "dave", $order: "owner" })).not.toThrow();
		expect(() => provider.checkQuery(POSTS, { owner: "dave", "id>": "a", $order: "id" })).not.toThrow();
		expect(() => provider.checkQuery(POSTS, { public: true, owner: "dave" })).not.toThrow();
		expect(() => provider.checkQuery(POSTS, { "tags[]": "x", public: true })).not.toThrow();
		expect(() => provider.checkQuery(POSTS, { "tags[]": "x" })).not.toThrow();
		expect(() => provider.checkQuery(POSTS, { owner: "dave", "tags[]": "x" })).toThrow(`INDEX("posts", ["owner", "tags[]"])`);
		expect(() => provider.checkQuery(POSTS, { public: true })).toThrow(`INDEX("posts", ["public"])`);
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
		expect(() => other.checkQuery(DOCS, { id: "a", "vector~": VECTOR_QUERY })).not.toThrow();
	});
	test("needs an index with exactly its keys for a query that reads an unindexed key", () => {
		const provider = _provider();
		expect(() => provider.checkQuery(POSTS, { body: "x" })).toThrow(`INDEX("posts", ["body"])`);
		const BODIES = new ConstraintsDBProvider(new MemoryDBProvider<string>(), POSTS, INDEX("posts", ["body", "!when"]));
		expect(() => BODIES.checkQuery(POSTS, { body: "x" })).toThrow(`INDEX("posts", ["body"])`);
		expect(() => BODIES.checkQuery(POSTS, { body: "x", $order: "!when" })).not.toThrow();
	});
	test("passes a query on an unindexed key that a declared index covers", () => {
		const SEARCH = COLLECTION(
			"search",
			STRING,
			{ type: STRING, vector: VECTOR(2) },
			{ indexes: [["type", "vector"]], unindexed: { vector: "Big." } },
		);
		const provider = new ConstraintsDBProvider(new MemoryDBProvider<string>(), SEARCH);
		expect(() => provider.checkQuery(SEARCH, { type: "a", "vector~": VECTOR_QUERY })).not.toThrow();
		expect(() => provider.checkQuery(SEARCH, { "vector~": VECTOR_QUERY })).toThrow(RequiredError);
	});
	test("needs an index for a collection that is not declared", () => {
		const provider = _provider();
		const OTHER = COLLECTION("other", STRING, { a: STRING, b: NUMBER });
		expect(() => provider.checkQuery(OTHER, { a: "x" })).toThrow(`INDEX("other", ["a"])`);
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

describe("ConstraintsDBProvider: foreign keys", () => {
	const USERS = COLLECTION("users", STRING_ID, { name: STRING });
	const ARTICLES = COLLECTION("articles", STRING_ID, { owner: FOREIGN(USERS), title: STRING }, { indexes: [["owner"]] });
	const COMMENTS = COLLECTION("comments", STRING_ID, { article: FOREIGN(ARTICLES, true), text: STRING }, { indexes: [["article"]] });
	const REPLIES = COLLECTION(
		"replies",
		STRING_ID,
		{ comment: NULLABLE(FOREIGN(COMMENTS, true)), text: STRING },
		{ indexes: [["comment"]] },
	);
	const LIKES = COLLECTION("likes", STRING_ID, { reply: FOREIGN(REPLIES) }, { indexes: [["reply"]] });

	/** Get a provider with a user `dave`, an article `a1` by dave, comments `c1` and `c2` on it, and a reply `r1` to `c1`. */
	async function _setup(): Promise<ConstraintsDBProvider<string, Data>> {
		const provider = new ConstraintsDBProvider(new MemoryDBProvider<string>(), USERS, ARTICLES, COMMENTS, REPLIES, LIKES);
		await provider.setItem(USERS, "dave", { name: "Dave" });
		await provider.setItem(ARTICLES, "a1", { owner: "dave", title: "One" });
		await provider.setItem(COMMENTS, "c1", { article: "a1", text: "Hi" });
		await provider.setItem(COMMENTS, "c2", { article: "a1", text: "Hello" });
		await provider.setItem(REPLIES, "r1", { comment: "c1", text: "Reply" });
		return provider;
	}

	test("passes writes that point at items that exist", async () => {
		const provider = await _setup();
		const id = await provider.addItem(ARTICLES, { owner: "dave", title: "Two" });
		await provider.updateItem(ARTICLES, id, { owner: "dave" });
		await provider.upsertItem(ARTICLES, "a3", { title: "Three" }, { owner: "dave", title: "Three" });
		expect(await provider.countQuery(ARTICLES, {})).toBe(3);
	});
	test("throws RequiredError for a write that points at an item that does not exist", async () => {
		const provider = await _setup();
		await expect(provider.addItem(ARTICLES, { owner: "nobody", title: "Two" })).rejects.toThrow(RequiredError);
		await expect(provider.setItem(ARTICLES, "a2", { owner: "nobody", title: "Two" })).rejects.toThrow(
			`Foreign key "articles.owner" must point at an item in "users"`,
		);
		await expect(provider.updateItem(ARTICLES, "a1", { owner: "nobody" })).rejects.toThrow(RequiredError);
		await expect(provider.upsertItem(ARTICLES, "a2", {}, { owner: "nobody", title: "Two" })).rejects.toThrow(RequiredError);
		await expect(provider.setQuery(ARTICLES, { owner: "dave" }, { owner: "nobody", title: "X" })).rejects.toThrow(RequiredError);
		await expect(provider.updateQuery(ARTICLES, { owner: "dave" }, { owner: "nobody" })).rejects.toThrow(RequiredError);
		await expect(provider.setItem(REPLIES, "r2", { comment: "nope", text: "X" })).rejects.toThrow(RequiredError);
		await provider.setItem(REPLIES, "r2", { comment: null, text: "No comment" }); // A `null` points at nothing.
		expect(await provider.countQuery(ARTICLES, {})).toBe(1);
	});
	test("throws ValueError for a delete of an item that a FOREIGN() prop points at, and deletes nothing", async () => {
		const provider = await _setup();
		await expect(provider.deleteItem(USERS, "dave")).rejects.toThrow(ValueError);
		await expect(provider.deleteQuery(USERS, {})).rejects.toThrow(ValueError);
		expect(await provider.getItem(USERS, "dave")).toMatchObject({ name: "Dave" });
	});
	test("deletes the items that FOREIGN(x, true) props point at the deleted item with, and their own cascades", async () => {
		const provider = await _setup();
		await provider.deleteItem(COMMENTS, "c1");
		expect(await provider.getItem(REPLIES, "r1")).toBe(undefined);
		await provider.setItem(REPLIES, "r2", { comment: "c2", text: "Again" });
		await provider.deleteItem(ARTICLES, "a1");
		expect(await provider.countQuery(COMMENTS, {})).toBe(0);
		expect(await provider.countQuery(REPLIES, {})).toBe(0);
		await provider.deleteItem(USERS, "dave");
		expect(await provider.countQuery(USERS, {})).toBe(0);
	});
	test("throws for a cascade that reaches an item that a FOREIGN() prop points at, and deletes nothing", async () => {
		const provider = await _setup();
		await provider.setItem(LIKES, "l1", { reply: "r1" });
		await expect(provider.deleteItem(ARTICLES, "a1")).rejects.toThrow(ValueError);
		expect(await provider.countQuery(COMMENTS, {})).toBe(2);
		expect(await provider.countQuery(REPLIES, {})).toBe(1);
		expect(await provider.getItem(ARTICLES, "a1")).toMatchObject({ title: "One" });
	});
	test("deletes with cascades in a query delete", async () => {
		const provider = await _setup();
		await provider.deleteQuery(ARTICLES, { owner: "dave" });
		expect(await provider.countQuery(ARTICLES, {})).toBe(0);
		expect(await provider.countQuery(COMMENTS, {})).toBe(0);
		expect(await provider.countQuery(REPLIES, {})).toBe(0);
	});
	test("checks and cascades SELF props in the same collection", async () => {
		const FOLDERS = COLLECTION(
			"folders",
			STRING_ID,
			{ parent: NULLABLE(FOREIGN(SELF, true)), link: NULLABLE(FOREIGN(SELF)) },
			{ indexes: [["parent"], ["link"]] },
		);
		const provider = new ConstraintsDBProvider(new MemoryDBProvider<string>(), FOLDERS);
		await provider.setItem(FOLDERS, "root", { parent: null, link: null });
		await provider.setItem(FOLDERS, "a", { parent: "root", link: null });
		await provider.setItem(FOLDERS, "b", { parent: "a", link: null });
		await provider.updateItem(FOLDERS, "b", { link: "b" }); // Points at itself.
		await expect(provider.setItem(FOLDERS, "c", { parent: "nope", link: null })).rejects.toThrow(RequiredError);
		await provider.setItem(FOLDERS, "d", { parent: null, link: "a" });
		await expect(provider.deleteItem(FOLDERS, "root")).rejects.toThrow(ValueError); // "d" links to "a".
		await provider.deleteItem(FOLDERS, "d");
		await provider.deleteItem(FOLDERS, "root");
		expect(await provider.countQuery(FOLDERS, {})).toBe(0);
	});
	test("checks foreign keys inside a transaction", async () => {
		const provider = await _setup();
		await expect(provider.transact(db => db.deleteItem(USERS, "dave"))).rejects.toThrow(ValueError);
		await provider.transact(db => db.deleteItem(ARTICLES, "a1"));
		expect(await provider.countQuery(COMMENTS, {})).toBe(0);
	});
});

describe("ConstraintsDBProvider: unique indexes", () => {
	const USERS = COLLECTION(
		"users",
		STRING_ID,
		{ username: NULLABLE(STRING), team: STRING, number: NUMBER },
		{
			indexes: [
				{ keys: ["username"], unique: true },
				{ keys: ["team", "number"], unique: true },
			],
		},
	);
	async function _setup(): Promise<ConstraintsDBProvider<string, Data>> {
		const provider = new ConstraintsDBProvider(new MemoryDBProvider<string>(), USERS);
		await provider.setItem(USERS, "a", { username: "dave", team: "red", number: 1 });
		await provider.setItem(USERS, "b", { username: null, team: "red", number: 2 });
		return provider;
	}

	test("passes writes with unique values, and writes that keep an item's own values", async () => {
		const provider = await _setup();
		await provider.setItem(USERS, "a", { username: "dave", team: "red", number: 1 });
		await provider.addItem(USERS, { username: "sharna", team: "blue", number: 1 });
		await provider.updateItem(USERS, "a", { number: 3 });
		await provider.upsertItem(USERS, "c", { number: 4 }, { username: "c", team: "red", number: 4 });
		expect(await provider.countQuery(USERS, {})).toBe(4);
	});
	test("does not check null values", async () => {
		const provider = await _setup();
		await provider.setItem(USERS, "c", { username: null, team: "green", number: 1 });
		expect(await provider.countQuery(USERS, {})).toBe(3);
	});
	test("throws ValueError for a write that repeats the values of a unique index", async () => {
		const provider = await _setup();
		await expect(provider.addItem(USERS, { username: "dave", team: "blue", number: 9 })).rejects.toThrow(ValueError);
		await expect(provider.setItem(USERS, "c", { username: "x", team: "red", number: 1 })).rejects.toThrow(
			`Item in "users" must have unique "team", "number"`,
		);
		await expect(provider.updateItem(USERS, "b", { username: "dave" })).rejects.toThrow(ValueError);
		await expect(provider.upsertItem(USERS, "b", { number: 1 }, { username: null, team: "red", number: 1 })).rejects.toThrow(ValueError);
		await expect(provider.upsertItem(USERS, "c", {}, { username: "dave", team: "red", number: 5 })).rejects.toThrow(ValueError);
		expect(await provider.countQuery(USERS, {})).toBe(2);
	});
	test("throws ValueError for a query write that gives two items the same values", async () => {
		const provider = await _setup();
		await expect(provider.updateQuery(USERS, { team: "red" }, { number: 7 })).rejects.toThrow(ValueError);
		await provider.updateQuery(USERS, { team: "red" }, { "+=number": 10 });
		expect(await provider.getItem(USERS, "a")).toMatchObject({ number: 11 });
		await expect(provider.setQuery(USERS, { team: "red" }, { username: null, team: "red", number: 1 })).rejects.toThrow(ValueError);
	});
});
