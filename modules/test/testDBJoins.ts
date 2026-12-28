import { beforeAll, describe, expect, test } from "bun:test";
import { COLLECTION } from "../db/collection/Collection.js";
import { ID, INTEGER_ID, SELF, STRING_ID } from "../db/collection/IdentifierSchema.js";
import type { DBProvider } from "../db/provider/DBProvider.js";
import { MemoryDBProvider } from "../db/provider/MemoryDBProvider.js";
import { ARRAY } from "../schema/ArraySchema.js";
import { NULLABLE } from "../schema/NullableSchema.js";
import { STRING } from "../schema/StringSchema.js";
import type { Data } from "../util/data.js";
import type { Identifier, Items } from "../util/item.js";

const USERS = COLLECTION("join_users", STRING_ID, { name: STRING, status: STRING, inviter: NULLABLE(ID(SELF)) });
const MEMBERS = COLLECTION("join_members", STRING_ID, { squad: STRING, user: ID(USERS), role: STRING }, { indexes: [["user", "squad"]] });
const TAGS = COLLECTION("join_tags", INTEGER_ID, { title: STRING });
const CHALLENGES = COLLECTION("join_challenges", STRING_ID, { title: STRING, tags: ARRAY(ID(TAGS)) });
const ATTEMPTS = COLLECTION("join_attempts", STRING_ID, { user: ID(USERS), challenge: ID(CHALLENGES), note: STRING });
const POSTS = COLLECTION("join_posts", STRING_ID, { value: STRING, mentions: ARRAY(ID(USERS)) });

/** The collections that `testDBJoins()` needs a table for. */
export const JOIN_COLLECTIONS = [USERS, MEMBERS, TAGS, CHALLENGES, ATTEMPTS, POSTS] as const;

/** Write every item but the tags to a provider. */
async function _setItems(db: DBProvider<Identifier, Data>): Promise<void> {
	await db.setItem(USERS, "u1", { name: "Dave", status: "active", inviter: null });
	await db.setItem(USERS, "u2", { name: "Sharna", status: "active", inviter: "u1" });
	await db.setItem(USERS, "u3", { name: "Sam", status: "banned", inviter: "u2" });
	await db.setItem(MEMBERS, "m1", { squad: "s1", user: "u1", role: "admin" });
	await db.setItem(MEMBERS, "m2", { squad: "s2", user: "u1", role: "member" });
	await db.setItem(MEMBERS, "m3", { squad: "s2", user: "u2", role: "member" });
	await db.setItem(CHALLENGES, "c1", { title: "Run to the Moon", tags: [1, 2] });
	await db.setItem(CHALLENGES, "c2", { title: "Three Peaks", tags: [2] });
	await db.setItem(CHALLENGES, "c3", { title: "Rest", tags: [] });
	await db.setItem(ATTEMPTS, "a1", { user: "u1", challenge: "c1", note: "x" });
	await db.setItem(ATTEMPTS, "a2", { user: "u1", challenge: "c2", note: "" });
	await db.setItem(ATTEMPTS, "a3", { user: "u2", challenge: "gone", note: "x" });
	await db.setItem(ATTEMPTS, "a4", { user: "u3", challenge: "c1", note: "x" });
	await db.setItem(ATTEMPTS, "a5", { user: "u2", challenge: "c3", note: "x" });
	await db.setItem(POSTS, "p1", { value: "Hi", mentions: ["u1", "u3"] });
	await db.setItem(POSTS, "p2", { value: "Yo", mentions: ["u2"] });
	await db.setItem(POSTS, "p3", { value: "Hi", mentions: [] });
}

/** Queries with filters through each kind of join, and the ids of the items that match. */
const _QUERIES: {
	readonly [name: string]: readonly [
		run: (db: DBProvider<Identifier, Data>) => Promise<{ readonly items: Items<Identifier, Data> }>,
		ids: readonly string[],
	];
} = {
	"a forward join": [
		db => db.getJoinQuery(ATTEMPTS, { $join: { user: "user" }, "user.status": "active", $order: "id" }),
		["a1", "a2", "a3", "a5"],
	],
	"a forward join, with a negative filter": [
		db => db.getJoinQuery(ATTEMPTS, { $join: { user: "user" }, "!user.status": "active", $order: "id" }),
		["a4"],
	],
	"a join of a collection to itself": [
		db => db.getJoinQuery(USERS, { $join: { inviter: "inviter" }, "inviter.name": "Dave", $order: "id" }),
		["u2"],
	],
	"a join of a collection to itself in two steps": [
		db => db.getJoinQuery(USERS, { $join: { grandinviter: "inviter.inviter" }, "grandinviter.name": "Dave", $order: "id" }),
		["u3"],
	],
	"a forward join on an array prop": [
		db => db.getJoinQuery(POSTS, { $join: { mentions: "mentions" }, "mentions.status": "active", value: "Hi", $order: "id" }),
		["p1"],
	],
	"a path to an array of number ids": [
		db => db.getJoinQuery(ATTEMPTS, { $join: { tag: "challenge.tags" }, "tag.title": "Running", $order: "id" }),
		["a1", "a4"],
	],
	"a reverse join": [
		db =>
			db.getJoinQuery(USERS, {
				$join: { member: [MEMBERS, "user"] },
				"member.squad": "s2",
				"!member.role": "admin",
				$order: "id",
			}),
		["u1", "u2"],
	],
	"a reverse join, with filters that no one item matches": [
		db =>
			db.getJoinQuery(USERS, {
				$join: { member: [MEMBERS, "user"] },
				"member.squad": "s1",
				"!member.role": "admin",
				$order: "id",
			}),
		[],
	],
	"a reverse join on an array prop": [
		db => db.getJoinQuery(USERS, { $join: { post: [POSTS, "mentions"] }, "post.value": "Hi", $order: "id" }),
		["u1", "u3"],
	],
	"a reverse join on an array of number ids": [
		db => db.getJoinQuery(TAGS, { $join: { challenge: [CHALLENGES, "tags"] }, "challenge.title": "Three Peaks", $order: "id" }),
		["2"],
	],
	"a reverse join through a path": [
		db => db.getJoinQuery(ATTEMPTS, { $join: { member: [MEMBERS, "user", "user"] }, "member.squad": "s1", $order: "id" }),
		["a1", "a2"],
	],
	"a reverse join from an array prop to an array prop": [
		db => db.getJoinQuery(POSTS, { $join: { post: [POSTS, "mentions", "mentions"] }, "post.value": "Hi", $order: "id" }),
		["p1"],
	],
	"a reverse join through a path of two steps": [
		db => db.getJoinQuery(ATTEMPTS, { $join: { member: [MEMBERS, "user", "user.inviter"] }, "member.squad": "s1", $order: "id" }),
		["a3", "a5"],
	],
	"an empty list": [db => db.getJoinQuery(ATTEMPTS, { $join: { user: "user" }, "user.status": [], $order: "id" }), []],
	"two joins, with base filters, order and limit": [
		db =>
			db.getJoinQuery(ATTEMPTS, {
				$join: { user: "user", challenge: "challenge", member: [MEMBERS, "user", "user"] },
				"user.status": "active",
				"member.squad": "s2",
				"!challenge": "gone",
				$order: "!id",
				$limit: 2,
			}),
		["a5", "a2"],
	],
};

/**
 * Register tests that filter through joins on a provider, and check that it gives the same result as `MemoryDBProvider`.
 *
 * @param name Name for the provider, used in the test names.
 * @param createProvider Create (or return) the provider to test, with empty tables for `JOIN_COLLECTIONS`.
 * @see https://shelving.cc/test/testDBJoins
 */
export function testDBJoins(name: string, createProvider: () => PromiseLike<DBProvider<Identifier, Data>>): void {
	describe(`DBProvider joins: ${name}`, () => {
		const memory = new MemoryDBProvider<Identifier, Data>();
		let provider: DBProvider<Identifier, Data>;
		beforeAll(async () => {
			provider = await createProvider();
			// The database makes number ids (1, then 2), so copy them to memory.
			for (const title of ["Running", "Hiking"]) await memory.setItem(TAGS, await provider.addItem(TAGS, { title }), { title });
			await _setItems(memory);
			await _setItems(provider);
		});
		for (const [title, [run, ids]] of Object.entries(_QUERIES))
			test(`filters through ${title}`, async () => {
				const result = await run(provider);
				expect(result.items.map(({ id }) => id.toString())).toEqual([...ids]);
				expect(_sortLists(result)).toEqual(_sortLists(await run(memory)));
			});
		test("reads the items of joins with no filters, for a query and for one item", async () => {
			const joins = {
				user: "user",
				challenge: "challenge",
				tags: "challenge.tags",
				inviter: "user.inviter",
				member: [MEMBERS, "user", "user"],
				post: [POSTS, "mentions", "user"],
			} as const;
			const query = { $join: joins, $order: "!id", $limit: 3 } as const;
			const result = await provider.getJoinQuery(ATTEMPTS, query);
			expect(result.items.map(({ id }) => id)).toEqual(["a5", "a4", "a3"]);
			expect(_sortLists(result)).toEqual(_sortLists(await memory.getJoinQuery(ATTEMPTS, query)));
			for (const id of ["a1", "a3", "nope"]) {
				const { item, ...lists } = await provider.getJoinItem(ATTEMPTS, id, joins);
				const { item: expected, ...expectedLists } = await memory.getJoinItem(ATTEMPTS, id, joins);
				expect(item).toEqual(expected);
				expect(_sortLists(lists)).toEqual(_sortLists(expectedLists));
			}
		});
	});
}

/** Sort each list of a result by id, because the lists of joins have no order. */
function _sortLists(result: object): { [alias: string]: unknown } {
	const lists: [string, Items<Identifier, Data>][] = Object.entries(result);
	return Object.fromEntries(lists.map(([alias, items]) => [alias, items.toSorted((a, b) => (a.id < b.id ? -1 : 1))]));
}
