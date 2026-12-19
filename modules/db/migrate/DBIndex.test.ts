import { describe, expect, test } from "bun:test";
import { COLLECTION, INDEX, isDBIndex, isDBIndexName } from "shelving/db";
import { RequiredError } from "shelving/error";
import { NUMBER, STRING } from "shelving/schema";

const POSTS = COLLECTION("posts", STRING, { owner: STRING, when: NUMBER });

describe("INDEX()", () => {
	test("names the index from the table, the keys and the directions", () => {
		expect(INDEX(POSTS, ["owner", "!when"])).toMatchObject({
			name: "shelving_posts_owner_when_desc",
			orders: [
				{ key: ["owner"], direction: "asc" },
				{ key: ["when"], direction: "desc" },
			],
			unique: false,
		});
	});
	test("adds a suffix for a unique index", () => {
		expect(INDEX(POSTS, ["owner"], { unique: true }).name).toBe("shelving_posts_owner_unique");
	});
	test("keeps a long name within 63 bytes, and different from other long names", () => {
		const LONG = COLLECTION("a_very_long_collection_name_that_goes_on_and_on", STRING, { first_long_key: STRING, second_long_key: STRING });
		const a = INDEX(LONG, ["first_long_key", "second_long_key"]).name;
		const b = INDEX(LONG, ["second_long_key", "first_long_key"]).name;
		expect(new TextEncoder().encode(a).length).toBeLessThanOrEqual(63);
		expect(a).toStartWith("shelving_a_very_long");
		expect(a).not.toBe(b);
		expect(INDEX(LONG, ["first_long_key", "second_long_key"]).name).toBe(a);
	});
	test("throws when there are no keys", () => {
		expect(() => INDEX(POSTS, [])).toThrow(RequiredError);
	});
});

describe("isDBIndex()", () => {
	test("checks for an index", () => {
		expect(isDBIndex(INDEX(POSTS, ["owner"]))).toBe(true);
		expect(isDBIndex(POSTS)).toBe(false);
	});
});

describe("isDBIndexName()", () => {
	test("checks for the name prefix", () => {
		expect(isDBIndexName("shelving_posts_owner")).toBe(true);
		expect(isDBIndexName("posts_pkey")).toBe(false);
	});
});
