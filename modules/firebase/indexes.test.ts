import { describe, expect, test } from "bun:test";
import { CASCADE, COLLECTION, FOREIGN, INDEX, UNIQUE } from "shelving/db";
import { RequiredError, UnsupportedError } from "shelving/error";
import { type FirestoreIndexConfig, getFirestoreIndexes } from "shelving/firebase";
import { ARRAY, BOOLEAN, DATA, DICTIONARY, NUMBER, STRING, StringSchema, VECTOR } from "shelving/schema";

const USERS = COLLECTION(
	"user",
	STRING,
	{ tags: ARRAY(STRING), public: BOOLEAN, popularity: NUMBER, info: STRING, address: DATA({ city: STRING }) },
	{
		indexes: [
			{ keys: ["tags[]", "public", "!popularity"], why: "Public users with a tag, the most popular first." },
			["!popularity"], // One key: Firestore makes it on its own.
		],
		unindexed: { info: "Profile info. No query reads it." },
	},
);
const SEARCH = COLLECTION("search", STRING, { type: STRING, vector: VECTOR(1026) }, { indexes: [["type", "vector"]] });

describe("getFirestoreIndexes()", () => {
	test("keeps FOREIGN() and CASCADE() props as links", () => {
		const POSTS = COLLECTION("posts", STRING, { owner: FOREIGN(USERS), when: NUMBER }, { indexes: [["owner", "!when"]] });
		expect(getFirestoreIndexes(USERS, POSTS).indexes.at(-1)).toMatchObject({
			collection: "posts",
			fields: [
				{ field: "owner", order: "ASCENDING" },
				{ field: "when", order: "DESCENDING" },
			],
		});
		const COMMENTS = COLLECTION("comments", STRING, { post: CASCADE(POSTS) }, { indexes: [["post"]] });
		expect(getFirestoreIndexes(USERS, POSTS, COMMENTS).indexes.some(({ collection }) => collection === "comments")).toBe(false);
	});
	test("makes the index config in the shape that Terraform reads", () => {
		const config: FirestoreIndexConfig = getFirestoreIndexes(
			USERS,
			SEARCH,
			INDEX("user", ["address.city", "!id"], "Users in a city, newest id first."),
		);
		expect(config).toEqual({
			indexes: [
				{
					name: "shelving_user_tags_contains_public_popularity_desc",
					why: "Public users with a tag, the most popular first.",
					collection: "user",
					fields: [
						{ field: "tags", array: "CONTAINS" },
						{ field: "public", order: "ASCENDING" },
						{ field: "popularity", order: "DESCENDING" },
					],
				},
				{
					name: "shelving_user_address_city_id_desc",
					why: "Users in a city, newest id first.",
					collection: "user",
					fields: [
						{ field: "address.city", order: "ASCENDING" },
						{ field: "__name__", order: "DESCENDING" },
					],
				},
				{
					name: "shelving_search_type_vector",
					collection: "search",
					fields: [
						{ field: "type", order: "ASCENDING" },
						{ field: "__name__", order: "ASCENDING" },
						{ field: "vector", vector: 1026 },
					],
				},
			],
			fields: [{ collection: "user", field: "info", why: "Profile info. No query reads it." }],
		});
	});
	test("keeps an index on one vector, because Firestore never makes it on its own", () => {
		const DOCS = COLLECTION("docs", STRING, { vector: VECTOR(3) }, { indexes: [["vector"]] });
		expect(getFirestoreIndexes(DOCS).indexes).toEqual([
			{
				name: "shelving_docs_vector",
				collection: "docs",
				fields: [
					{ field: "__name__", order: "ASCENDING" },
					{ field: "vector", vector: 3 },
				],
			},
		]);
	});
	test("leaves out an index with one key", () => {
		expect(getFirestoreIndexes(USERS, INDEX("user", ["tags[]"])).indexes.map(i => i.name)).toEqual([
			"shelving_user_tags_contains_public_popularity_desc",
		]);
	});
	test("turns off single-field indexes for costly props that no index reads", () => {
		const POSTS = COLLECTION(
			"posts",
			STRING,
			{
				owner: STRING,
				when: NUMBER,
				code: new StringSchema({ max: 3 }),
				title: new StringSchema({ max: 100 }),
				body: new StringSchema({ max: 5000 }),
				notes: STRING,
				tags: ARRAY(STRING),
				counts: DICTIONARY(NUMBER),
				meta: DATA({ a: STRING }),
				vector: VECTOR(2),
				text: new StringSchema({ max: 5000 }),
			},
			{ indexes: [["owner", "!when", "text"]], unindexed: { title: "Set by hand." } },
		);
		const CACHE = COLLECTION("cache", STRING, { value: NUMBER, expires: NUMBER });
		expect(getFirestoreIndexes(POSTS, CACHE).fields).toEqual([
			{ collection: "posts", field: "title", why: "Set by hand." },
			{ collection: "posts", field: "body", why: "No index reads it, and it is long text." },
			{ collection: "posts", field: "notes", why: "No index reads it, and it is text with no max length." },
			{ collection: "posts", field: "tags", why: "No index reads it, and it is a list, with one index entry per item." },
			{ collection: "posts", field: "counts", why: "No index reads it, and it is a map, with one index entry per key." },
			{ collection: "posts", field: "meta", why: "No index reads it, and it is an object, with one index entry per prop." },
			{ collection: "posts", field: "vector", why: "No index reads it, and it is a vector." },
			{ collection: "cache", field: "value", why: "No index is on its table: only its id reads it." },
			{ collection: "cache", field: "expires", why: "No index is on its table: only its id reads it." },
		]);
	});
	test("returns empty lists for no declarations", () => {
		expect(getFirestoreIndexes()).toEqual({ indexes: [], fields: [] });
	});
	test("throws for an index Firestore can not make", () => {
		expect(() => getFirestoreIndexes(USERS, UNIQUE("user", ["public", "popularity"]))).toThrow(UnsupportedError);
		expect(() => getFirestoreIndexes(USERS, INDEX("user", ["tags[]", "public", "tags[]"]))).toThrow(UnsupportedError);
		expect(() => getFirestoreIndexes(SEARCH, INDEX("search", ["vector", "type"]))).toThrow(UnsupportedError);
		expect(() => getFirestoreIndexes(SEARCH, INDEX("search", ["type", "!vector"]))).toThrow(UnsupportedError);
		const TWO = COLLECTION("two", STRING, { a: VECTOR(3), b: VECTOR(3) }, { indexes: [["a", "b"]] });
		expect(() => getFirestoreIndexes(TWO)).toThrow(UnsupportedError);
		const BIG = COLLECTION("big", STRING, { vector: VECTOR(4096) }, { indexes: [["vector"]] });
		expect(() => getFirestoreIndexes(BIG)).toThrow(UnsupportedError);
	});
	test("throws for a key that is not a prop, or a table with no collection", () => {
		expect(() => getFirestoreIndexes(USERS, INDEX("user", ["public", "nope"]))).toThrow(RequiredError);
		expect(() => getFirestoreIndexes(USERS, INDEX("user", ["public", "address.nope"]))).toThrow(RequiredError);
		expect(() => getFirestoreIndexes(USERS, INDEX("post", ["owner", "!when"]))).toThrow(RequiredError);
	});
});
