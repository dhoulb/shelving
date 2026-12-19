import { describe, expect, test } from "bun:test";
import { COLLECTION, formatDBIndexKeys, INDEX, isDBIndex, isDBIndexName, UNIQUE_INDEX } from "shelving/db";
import { RequiredError } from "shelving/error";
import { STRING } from "shelving/schema";

describe("INDEX()", () => {
	test("makes a named index on a table", () => {
		expect(INDEX("posts", ["owner", "!when", "tags[]"])).toEqual({
			name: "shelving_posts_owner_when_desc_tags_contains",
			table: "posts",
			keys: [
				{ key: ["owner"], mode: "asc" },
				{ key: ["when"], mode: "desc" },
				{ key: ["tags"], mode: "contains" },
			],
			unique: false,
		});
	});
	test("keeps why", () => {
		expect(INDEX("posts", ["owner"], "The posts of a user.").why).toBe("The posts of a user.");
	});
	test("names a nested key with its path", () => {
		expect(INDEX("posts", ["address.city"]).name).toBe("shelving_posts_address_city");
		expect(INDEX("posts", ["address.city"]).keys).toEqual([{ key: ["address", "city"], mode: "asc" }]);
	});
	test("throws for no keys, or a bad key", () => {
		expect(() => INDEX("posts", [])).toThrow(RequiredError);
		expect(() => INDEX("posts", ["!tags[]"])).toThrow(RequiredError);
		expect(() => INDEX("posts", ["!"])).toThrow(RequiredError);
	});
});

describe("UNIQUE_INDEX()", () => {
	test("makes a unique index", () => {
		expect(UNIQUE_INDEX("users", ["username"])).toEqual({
			name: "shelving_users_username_unique",
			table: "users",
			keys: [{ key: ["username"], mode: "asc" }],
			unique: true,
		});
	});
	test("has the same name as a unique index on a collection", () => {
		const USERS = COLLECTION("users", STRING, { username: STRING }, { indexes: [{ keys: ["username"], unique: true }] });
		expect(USERS.indexes[0]?.name).toBe(UNIQUE_INDEX("users", ["username"]).name);
	});
});

describe("formatDBIndexKeys()", () => {
	test("formats keys back into $order syntax", () => {
		expect(formatDBIndexKeys(INDEX("posts", ["owner", "!when", "tags[]", "a.b"]).keys)).toEqual(["owner", "!when", "tags[]", "a.b"]);
	});
});

describe("isDBIndex()", () => {
	test("checks for an index", () => {
		expect(isDBIndex(INDEX("posts", ["owner"]))).toBe(true);
		expect(isDBIndex(COLLECTION("posts", STRING, { owner: STRING }))).toBe(false);
		expect(isDBIndex(null)).toBe(false);
	});
});

describe("isDBIndexName()", () => {
	test("checks for the name prefix", () => {
		expect(isDBIndexName("shelving_posts_owner")).toBe(true);
		expect(isDBIndexName("posts_pkey")).toBe(false);
	});
});
