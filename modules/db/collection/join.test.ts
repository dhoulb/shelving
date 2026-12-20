import { describe, expect, test } from "bun:test";
import {
	COLLECTION,
	type CollectionItems,
	ConstraintsDBProvider,
	FOREIGN,
	getDBJoins,
	ID,
	INTEGER_ID,
	type JoinKey,
	MemoryDBProvider,
	type OptionalCollectionItem,
	SELF,
	STRING_ID,
	ThroughDBProvider,
} from "shelving/db";
import { RequiredError, ValueError } from "shelving/error";
import { ARRAY, NULLABLE, OPTIONAL, STRING } from "shelving/schema";

const USERS = COLLECTION("users", STRING_ID, { name: STRING, status: STRING });
const SQUADS = COLLECTION("squads", STRING_ID, { name: STRING });
const MEMBERS = COLLECTION(
	"members",
	STRING_ID,
	{ squad: ID(SQUADS), user: ID(USERS), role: STRING },
	{ indexes: [["user"], ["user", "squad"]] },
);
const BADGES = COLLECTION("badges", STRING_ID, { image: STRING });
const TAGS = COLLECTION("tags", INTEGER_ID, { title: STRING });
const CHALLENGES = COLLECTION("challenges", STRING_ID, { title: STRING, badge: NULLABLE(ID(BADGES)), tags: ARRAY(ID(TAGS)) });
const ATTEMPTS = COLLECTION(
	"attempts",
	STRING_ID,
	{
		user: FOREIGN(USERS),
		challenge: ID(CHALLENGES),
		editor: OPTIONAL(ID(USERS)),
		note: STRING,
	},
	{ indexes: [["user"]] },
);
const POSTS = COLLECTION("posts", STRING_ID, { text: STRING, mentions: ARRAY(ID(USERS)) }, { indexes: [["mentions[]"]] });
const FOLDERS = COLLECTION("folders", STRING_ID, { name: STRING, parent: NULLABLE(ID(SELF)) });

async function _getProvider(): Promise<MemoryDBProvider> {
	const db = new MemoryDBProvider();
	await db.setItem(USERS, "u1", { name: "Dave", status: "active" });
	await db.setItem(USERS, "u2", { name: "Sharna", status: "active" });
	await db.setItem(USERS, "u3", { name: "Sam", status: "banned" });
	await db.setItem(SQUADS, "s1", { name: "Runners" });
	await db.setItem(SQUADS, "s2", { name: "Walkers" });
	await db.setItem(MEMBERS, "m1", { squad: "s1", user: "u1", role: "admin" });
	await db.setItem(MEMBERS, "m2", { squad: "s2", user: "u1", role: "member" });
	await db.setItem(MEMBERS, "m3", { squad: "s2", user: "u2", role: "member" });
	await db.setItem(BADGES, "b1", { image: "moon.png" });
	await db.setItem(TAGS, 1, { title: "Running" });
	await db.setItem(TAGS, 2, { title: "Hiking" });
	await db.setItem(CHALLENGES, "c1", { title: "Run to the Moon", badge: "b1", tags: [1, 2] });
	await db.setItem(CHALLENGES, "c2", { title: "Three Peaks", badge: null, tags: [2] });
	await db.setItem(ATTEMPTS, "a1", { user: "u1", challenge: "c1", editor: undefined, note: "" });
	await db.setItem(ATTEMPTS, "a2", { user: "u1", challenge: "c2", editor: "u2", note: "" });
	await db.setItem(ATTEMPTS, "a3", { user: "u2", challenge: "gone", editor: undefined, note: "" });
	await db.setItem(ATTEMPTS, "a4", { user: "u3", challenge: "c1", editor: undefined, note: "" });
	await db.setItem(POSTS, "p1", { text: "Hi", mentions: ["u1", "u2"] });
	await db.setItem(POSTS, "p2", { text: "Yo", mentions: ["u2"] });
	await db.setItem(FOLDERS, "f1", { name: "Root", parent: null });
	await db.setItem(FOLDERS, "f2", { name: "Child", parent: "f1" });
	await db.setItem(FOLDERS, "f3", { name: "Grandchild", parent: "f2" });
	return db;
}

function _ids(items: ReadonlyArray<{ readonly id: unknown }>): unknown[] {
	return items.map(({ id }) => id).sort();
}

describe("getJoinedQuery()", () => {
	test("TypeScript", async () => {
		const db = await _getProvider();
		const { items, user, challenge, badge, tags, member } = await db.getJoinedQuery(ATTEMPTS, {
			$join: { user: "user", challenge: "challenge", badge: "challenge.badge", tags: "challenge.tags", member: [MEMBERS, "user", "user"] },
			"user.status": "active",
			"!member.role": "admin",
		});
		const t1: CollectionItems<typeof ATTEMPTS> = items;
		const t2: CollectionItems<typeof USERS> = user;
		const t3: CollectionItems<typeof CHALLENGES> = challenge;
		const t4: CollectionItems<typeof BADGES> = badge;
		const t5: CollectionItems<typeof TAGS> = tags;
		const t6: CollectionItems<typeof MEMBERS> = member;
		const n1: number = tags[0]?.id ?? 0;
		const { parent, grandparent } = await db.getJoinedQuery(FOLDERS, { $join: { parent: "parent", grandparent: "parent.parent" } });
		const t7: CollectionItems<typeof FOLDERS> = parent;
		const t8: CollectionItems<typeof FOLDERS> = grandparent;
		const k1: JoinKey<typeof ATTEMPTS> = "challenge.tags";
		// @ts-expect-error A typo is not a join key.
		const e1: JoinKey<typeof ATTEMPTS> = "usr";
		// @ts-expect-error A prop that is not an identifier is not a join key.
		const e2: JoinKey<typeof ATTEMPTS> = "note";
		// @ts-expect-error A badge has no joins of its own.
		const e3: JoinKey<typeof ATTEMPTS> = "challenge.badge.image";
		// @ts-expect-error A filter must name a prop of the join's target.
		await db.getJoinedQuery(ATTEMPTS, { $join: { user: "user" }, "user.nope": "x" }).catch(() => undefined);
		// @ts-expect-error A filter must have the type of the prop.
		await db.getJoinedQuery(ATTEMPTS, { $join: { user: "user" }, "user.status": 1 }).catch(() => undefined);
		// @ts-expect-error A reverse join's prop must be an identifier prop.
		await db.getJoinedQuery(ATTEMPTS, { $join: { member: [MEMBERS, "role"] } }).catch(() => undefined);
		// @ts-expect-error The result has only the aliases of the joins.
		const { extra } = await db.getJoinedQuery(ATTEMPTS, { $join: { user: "user" } });
		expect([t1, t2, t3, t4, t5, t6, n1, t7, t8, k1, e1, e2, e3, extra]).toBeDefined();
	});
	test("gets the items, and the items of each join by alias", async () => {
		const db = await _getProvider();
		const { items, user, challenge, badge, tags } = await db.getJoinedQuery(ATTEMPTS, {
			$join: { user: "user", challenge: "challenge", badge: "challenge.badge", tags: "challenge.tags" },
			user: "u1",
		});
		expect(_ids(items)).toEqual(["a1", "a2"]);
		expect(user).toEqual([{ id: "u1", name: "Dave", status: "active" }]);
		expect(_ids(challenge)).toEqual(["c1", "c2"]);
		expect(badge).toEqual([{ id: "b1", image: "moon.png" }]);
		expect(_ids(tags)).toEqual([1, 2]);
	});
	test("leaves out targets that do not exist, and skips empty props", async () => {
		const db = await _getProvider();
		const { items, challenge, editor } = await db.getJoinedQuery(ATTEMPTS, {
			$join: { challenge: "challenge", editor: "editor" },
			user: "u2",
		});
		expect(_ids(items)).toEqual(["a3"]);
		expect(challenge).toEqual([]);
		expect(editor).toEqual([]);
	});
	test("follows SELF identifiers step by step", async () => {
		const db = await _getProvider();
		const { items, parent, grandparent } = await db.getJoinedQuery(FOLDERS, {
			$join: { parent: "parent", grandparent: "parent.parent" },
			id: "f3",
		});
		expect(_ids(items)).toEqual(["f3"]);
		expect(_ids(parent)).toEqual(["f2"]);
		expect(_ids(grandparent)).toEqual(["f1"]);
	});
	test("gets the items of a reverse join", async () => {
		const db = await _getProvider();
		const { items, member } = await db.getJoinedQuery(USERS, { $join: { member: [MEMBERS, "user"] }, id: ["u1", "u3"] });
		expect(_ids(items)).toEqual(["u1", "u3"]);
		expect(_ids(member)).toEqual(["m1", "m2"]);
	});
	test("gets the items of a reverse join through a path", async () => {
		const db = await _getProvider();
		const { member } = await db.getJoinedQuery(ATTEMPTS, { $join: { member: [MEMBERS, "user", "user"] }, id: "a3" });
		expect(_ids(member)).toEqual(["m3"]);
	});
	test("gets the items of a reverse join on an array prop", async () => {
		const db = await _getProvider();
		const { post } = await db.getJoinedQuery(USERS, { $join: { post: [POSTS, "mentions"] }, id: "u1" });
		expect(_ids(post)).toEqual(["p1"]);
	});
	test("filters through a forward join", async () => {
		const db = await _getProvider();
		const { items, user } = await db.getJoinedQuery(ATTEMPTS, { $join: { user: "user" }, "user.status": "active", $order: "id" });
		expect(items.map(({ id }) => id)).toEqual(["a1", "a2", "a3"]);
		expect(_ids(user)).toEqual(["u1", "u2"]);
	});
	test("filters through a join with more than one step", async () => {
		const db = await _getProvider();
		const { items, badge } = await db.getJoinedQuery(ATTEMPTS, { $join: { badge: "challenge.badge" }, "badge.image": "moon.png" });
		expect(_ids(items)).toEqual(["a1", "a4"]);
		expect(_ids(badge)).toEqual(["b1"]);
	});
	test("filters through a reverse join: a member of a squad", async () => {
		const db = await _getProvider();
		const { items, member } = await db.getJoinedQuery(ATTEMPTS, { $join: { member: [MEMBERS, "user", "user"] }, "member.squad": "s2" });
		expect(_ids(items)).toEqual(["a1", "a2", "a3"]);
		expect(_ids(member)).toEqual(["m2", "m3"]);
	});
	test("applies every filter on an alias to the same joined item", async () => {
		const db = await _getProvider();
		// u1 is an admin of s1 and a member of s2, so a member of s2 who is not an admin matches.
		const { items } = await db.getJoinedQuery(USERS, {
			$join: { member: [MEMBERS, "user"] },
			"member.squad": "s2",
			"!member.role": "admin",
		});
		expect(_ids(items)).toEqual(["u1", "u2"]);
		const { items: none } = await db.getJoinedQuery(USERS, {
			$join: { member: [MEMBERS, "user"] },
			"member.squad": "s1",
			"!member.role": "admin",
		});
		expect(none).toEqual([]);
	});
	test("filters through more than one join, with base filters, order and limit", async () => {
		const db = await _getProvider();
		const { items, user, member } = await db.getJoinedQuery(ATTEMPTS, {
			$join: { user: "user", member: [MEMBERS, "user", "user"] },
			"user.status": "active",
			"member.squad": "s2",
			"!challenge": "gone",
			$order: "!id",
			$limit: 1,
		});
		expect(items.map(({ id }) => id)).toEqual(["a2"]);
		expect(_ids(user)).toEqual(["u1"]);
		expect(_ids(member)).toEqual(["m2"]);
	});
	test("reads more than 30 targets", async () => {
		const db = new MemoryDBProvider();
		for (let i = 0; i < 75; i++) {
			await db.setItem(USERS, `u${i}`, { name: `User ${i}`, status: i % 2 ? "active" : "banned" });
			await db.setItem(ATTEMPTS, `a${i}`, { user: `u${i}`, challenge: "c1", editor: undefined, note: "" });
		}
		const { items, user } = await db.getJoinedQuery(ATTEMPTS, { $join: { user: "user" } });
		expect(items.length).toBe(75);
		expect(user.length).toBe(75);
		const { items: active } = await db.getJoinedQuery(ATTEMPTS, { $join: { user: "user" }, "user.status": "active" });
		expect(active.length).toBe(37);
	});
	test("works through wrapper providers, which check the index of each read", async () => {
		const memory = await _getProvider();
		const db = new ConstraintsDBProvider(
			new ThroughDBProvider(memory),
			USERS,
			SQUADS,
			MEMBERS,
			BADGES,
			TAGS,
			CHALLENGES,
			ATTEMPTS,
			POSTS,
			FOLDERS,
		);
		const { items, user, member } = await db.getJoinedQuery(ATTEMPTS, {
			$join: { user: "user", member: [MEMBERS, "user", "user"] },
			user: "u1",
			"user.status": "active",
			"member.squad": "s1",
		});
		expect(_ids(items)).toEqual(["a1", "a2"]);
		expect(_ids(user)).toEqual(["u1"]);
		expect(_ids(member)).toEqual(["m1"]);
		// A reverse join filter needs an index on the join's prop and the filter's keys.
		await expect(
			db.getJoinedQuery(ATTEMPTS, { $join: { member: [MEMBERS, "user", "user"] }, user: "u1", "member.role": "admin" }),
		).rejects.toThrow(RequiredError);
	});
	test("throws for a join that is not an identifier prop", async () => {
		const db = await _getProvider();
		await expect(db.getJoinedQuery(ATTEMPTS, { $join: { note: "note" as never } })).rejects.toThrow(RequiredError);
		await expect(db.getJoinedQuery(ATTEMPTS, { $join: { nope: "nope" as never } })).rejects.toThrow(RequiredError);
		await expect(db.getJoinedQuery(ATTEMPTS, { $join: { role: [MEMBERS, "role"] as never } })).rejects.toThrow(RequiredError);
	});
});

describe("getJoinedItem()", () => {
	test("gets the item, and the items of each join by alias", async () => {
		const db = await _getProvider();
		const { item, user, challenge, badge, member } = await db.getJoinedItem(ATTEMPTS, "a1", {
			user: "user",
			challenge: "challenge",
			badge: "challenge.badge",
			member: [MEMBERS, "user", "user"],
		});
		const t1: OptionalCollectionItem<typeof ATTEMPTS> = item;
		expect(t1?.id).toBe("a1");
		expect(_ids(user)).toEqual(["u1"]);
		expect(_ids(challenge)).toEqual(["c1"]);
		expect(_ids(badge)).toEqual(["b1"]);
		expect(_ids(member)).toEqual(["m1", "m2"]);
	});
	test("gives undefined and empty lists for an item that does not exist", async () => {
		const db = await _getProvider();
		expect(await db.getJoinedItem(ATTEMPTS, "nope", { user: "user", challenge: "challenge" })).toEqual({
			item: undefined,
			user: [],
			challenge: [],
		});
	});
});

describe("getDBJoins()", () => {
	test("gets one join for each alias, with its steps", () => {
		const { joins } = getDBJoins(ATTEMPTS, {
			user: "user",
			badge: "challenge.badge",
			member: [MEMBERS, "user", "user"],
			post: [POSTS, "mentions"],
		});
		expect(joins).toEqual([
			{ alias: "user", collection: USERS, path: [{ prop: "user", collection: USERS }], reverse: undefined, query: {} },
			{
				alias: "badge",
				collection: BADGES,
				path: [
					{ prop: "challenge", collection: CHALLENGES },
					{ prop: "badge", collection: BADGES },
				],
				reverse: undefined,
				query: {},
			},
			{
				alias: "member",
				collection: MEMBERS,
				path: [{ prop: "user", collection: USERS }],
				reverse: { prop: "user", array: false },
				query: {},
			},
			{ alias: "post", collection: POSTS, path: [], reverse: { prop: "mentions", array: true }, query: {} },
		]);
	});
	test("splits the filters of a query into the base query and each join", () => {
		const { query, joins } = getDBJoins(ATTEMPTS, { user: "user", member: [MEMBERS, "user", "user"] }, {
			$join: {},
			note: "x",
			"user.status": "active",
			"!member.role": "admin",
			"member.squad": ["s1"],
			$order: "!id",
			$limit: 5,
		} as never);
		expect(query).toEqual({ note: "x", $order: "!id", $limit: 5 });
		expect(joins.map(j => j.query)).toEqual([{ status: "active" }, { "!role": "admin", squad: ["s1"] }]);
	});
	test("throws for an alias that is not allowed", () => {
		expect(() => getDBJoins(ATTEMPTS, { items: "user" })).toThrow(ValueError);
		expect(() => getDBJoins(ATTEMPTS, { item: "user" })).toThrow(ValueError);
		expect(() => getDBJoins(ATTEMPTS, { "a.b": "user" })).toThrow(ValueError);
		expect(() => getDBJoins(ATTEMPTS, { note: "user" })).toThrow(ValueError);
		expect(() => getDBJoins(ATTEMPTS, { user: [MEMBERS, "user"] })).toThrow(ValueError);
	});
	test("throws for a path that does not follow identifier props", () => {
		expect(() => getDBJoins(ATTEMPTS, { x: "challenge.title" })).toThrow(RequiredError);
		expect(() => getDBJoins(ATTEMPTS, { x: [MEMBERS, "user", "note"] })).toThrow(RequiredError);
	});
});
