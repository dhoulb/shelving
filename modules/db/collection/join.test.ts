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
import { RequiredError } from "shelving/error";
import { ARRAY, NULLABLE, OPTIONAL, STRING } from "shelving/schema";

const USERS = COLLECTION("users", STRING_ID, { name: STRING });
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
const FOLDERS = COLLECTION("folders", STRING_ID, { name: STRING, parent: NULLABLE(ID(SELF)) });

async function _getProvider(): Promise<MemoryDBProvider> {
	const db = new MemoryDBProvider();
	await db.setItem(USERS, "u1", { name: "Dave" });
	await db.setItem(USERS, "u2", { name: "Sharna" });
	await db.setItem(BADGES, "b1", { image: "moon.png" });
	await db.setItem(TAGS, 1, { title: "Running" });
	await db.setItem(TAGS, 2, { title: "Hiking" });
	await db.setItem(CHALLENGES, "c1", { title: "Run to the Moon", badge: "b1", tags: [1, 2] });
	await db.setItem(CHALLENGES, "c2", { title: "Three Peaks", badge: null, tags: [2] });
	await db.setItem(ATTEMPTS, "a1", { user: "u1", challenge: "c1", editor: undefined, note: "" });
	await db.setItem(ATTEMPTS, "a2", { user: "u1", challenge: "c2", editor: "u2", note: "" });
	await db.setItem(ATTEMPTS, "a3", { user: "u2", challenge: "gone", editor: undefined, note: "" });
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
		const [attempts, users, challenges, badges, tags] = await db.getJoinedQuery(ATTEMPTS, {}, [
			"user",
			"challenge",
			"challenge.badge",
			"challenge.tags",
		]);
		const t1: CollectionItems<typeof ATTEMPTS> = attempts;
		const t2: CollectionItems<typeof USERS> = users;
		const t3: CollectionItems<typeof CHALLENGES> = challenges;
		const t4: CollectionItems<typeof BADGES> = badges;
		const t5: CollectionItems<typeof TAGS> = tags;
		const n1: number = tags[0]?.id ?? 0;
		const [folders, parents, grandparents] = await db.getJoinedQuery(FOLDERS, {}, ["parent", "parent.parent"]);
		const t6: CollectionItems<typeof FOLDERS> = parents;
		const t7: CollectionItems<typeof FOLDERS> = grandparents;
		const k1: JoinKey<typeof ATTEMPTS> = "challenge.tags";
		// @ts-expect-error A typo is not a join key.
		const e1: JoinKey<typeof ATTEMPTS> = "usr";
		// @ts-expect-error A prop that is not an identifier is not a join key.
		const e2: JoinKey<typeof ATTEMPTS> = "note";
		// @ts-expect-error A badge has no joins of its own.
		const e3: JoinKey<typeof ATTEMPTS> = "challenge.badge.image";
		// @ts-expect-error The result has only as many lists as keys.
		const [, , extra] = await db.getJoinedQuery(ATTEMPTS, {}, ["user"]);
		expect([t1, t2, t3, t4, t5, n1, folders, t6, t7, k1, e1, e2, e3, extra]).toBeDefined();
	});
	test("gets the items, then the targets of each key in order", async () => {
		const db = await _getProvider();
		const [attempts, users, challenges, badges, tags] = await db.getJoinedQuery(ATTEMPTS, { user: "u1" }, [
			"user",
			"challenge",
			"challenge.badge",
			"challenge.tags",
		]);
		expect(_ids(attempts)).toEqual(["a1", "a2"]);
		expect(users).toEqual([{ id: "u1", name: "Dave" }]);
		expect(_ids(challenges)).toEqual(["c1", "c2"]);
		expect(badges).toEqual([{ id: "b1", image: "moon.png" }]);
		expect(_ids(tags)).toEqual([1, 2]);
	});
	test("leaves out targets that do not exist, and skips empty props", async () => {
		const db = await _getProvider();
		const [attempts, challenges, editors] = await db.getJoinedQuery(ATTEMPTS, { user: "u2" }, ["challenge", "editor"]);
		expect(_ids(attempts)).toEqual(["a3"]);
		expect(challenges).toEqual([]);
		expect(editors).toEqual([]);
	});
	test("follows SELF identifiers step by step", async () => {
		const db = await _getProvider();
		const [folders, parents, grandparents] = await db.getJoinedQuery(FOLDERS, { id: "f3" }, ["parent", "parent.parent"]);
		expect(_ids(folders)).toEqual(["f3"]);
		expect(_ids(parents)).toEqual(["f2"]);
		expect(_ids(grandparents)).toEqual(["f1"]);
	});
	test("reads more than 30 targets", async () => {
		const db = new MemoryDBProvider();
		for (let i = 0; i < 75; i++) {
			await db.setItem(USERS, `u${i}`, { name: `User ${i}` });
			await db.setItem(ATTEMPTS, `a${i}`, { user: `u${i}`, challenge: "c1", editor: undefined, note: "" });
		}
		const [attempts, users] = await db.getJoinedQuery(ATTEMPTS, {}, ["user"]);
		expect(attempts.length).toBe(75);
		expect(users.length).toBe(75);
	});
	test("works through wrapper providers", async () => {
		const memory = await _getProvider();
		const db = new ConstraintsDBProvider(new ThroughDBProvider(memory), USERS, BADGES, TAGS, CHALLENGES, ATTEMPTS, FOLDERS);
		const [attempts, users] = await db.getJoinedQuery(ATTEMPTS, { user: "u1" }, ["user"]);
		expect(_ids(attempts)).toEqual(["a1", "a2"]);
		expect(_ids(users)).toEqual(["u1"]);
	});
	test("throws for a key that is not an identifier prop", async () => {
		const db = await _getProvider();
		await expect(db.getJoinedQuery(ATTEMPTS, {}, ["note" as never])).rejects.toThrow(RequiredError);
		await expect(db.getJoinedQuery(ATTEMPTS, {}, ["nope" as never])).rejects.toThrow(RequiredError);
	});
});

describe("getJoinedItem()", () => {
	test("gets the item first, then the targets of each key", async () => {
		const db = await _getProvider();
		const [attempt, users, challenges, badges] = await db.getJoinedItem(ATTEMPTS, "a1", ["user", "challenge", "challenge.badge"]);
		const t1: OptionalCollectionItem<typeof ATTEMPTS> = attempt;
		expect(t1?.id).toBe("a1");
		expect(_ids(users)).toEqual(["u1"]);
		expect(_ids(challenges)).toEqual(["c1"]);
		expect(_ids(badges)).toEqual(["b1"]);
	});
	test("gives undefined and empty lists for an item that does not exist", async () => {
		const db = await _getProvider();
		expect(await db.getJoinedItem(ATTEMPTS, "nope", ["user", "challenge"])).toEqual([undefined, [], []]);
	});
});

describe("getDBJoins()", () => {
	test("gets one step for each key, with its parent and target", () => {
		expect(getDBJoins(ATTEMPTS, ["user", "challenge", "challenge.badge", "challenge.tags"])).toEqual([
			{ key: "user", parent: 0, prop: "user", collection: USERS },
			{ key: "challenge", parent: 0, prop: "challenge", collection: CHALLENGES },
			{ key: "challenge.badge", parent: 2, prop: "badge", collection: BADGES },
			{ key: "challenge.tags", parent: 2, prop: "tags", collection: TAGS },
		]);
	});
	test("throws when a dotted key's parent does not come earlier", () => {
		expect(() => getDBJoins(ATTEMPTS, ["challenge.badge", "challenge"])).toThrow(RequiredError);
		expect(() => getDBJoins(ATTEMPTS, ["challenge.badge"])).toThrow(RequiredError);
	});
});
