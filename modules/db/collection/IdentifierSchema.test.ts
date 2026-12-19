import { describe, expect, test } from "bun:test";
import {
	COLLECTION,
	type Collection,
	type DBForeignKey,
	FOREIGN,
	getDBForeignKeys,
	ID,
	IdentifierSchema,
	INTEGER_ID,
	SELF,
	STRING_ID,
} from "shelving/db";
import { UnexpectedError } from "shelving/error";
import { ARRAY, type ArraySchema, DATA, type DataSchema, NULLABLE, OPTIONAL, STRING } from "shelving/schema";
import type { ImmutableArray } from "shelving/util/array";
import type { Data } from "shelving/util/data";
import { getSource } from "shelving/util/source";

const USERS = COLLECTION("users", STRING_ID, { name: STRING });
const ORDERS = COLLECTION("orders", INTEGER_ID, { total: STRING });
const POSTS = COLLECTION(
	"posts",
	STRING_ID,
	{
		owner: FOREIGN(USERS),
		order: NULLABLE(FOREIGN(ORDERS, true)),
		editor: OPTIONAL(ID(USERS)),
		readers: ARRAY(FOREIGN(USERS)),
		meta: DATA({ by: FOREIGN(USERS) }),
	},
	{ indexes: [["owner"], ["order"]] },
);

describe("IdentifierSchema", () => {
	test("TypeScript", () => {
		const s1: IdentifierSchema<string> = USERS.id;
		const s2: IdentifierSchema<number> = ORDERS.id;
		const s3: IdentifierSchema<string> = ID(USERS);
		const s4: IdentifierSchema<string> = FOREIGN(USERS);
		const s5: IdentifierSchema<number> = FOREIGN(ORDERS, true);
		const v1: string = FOREIGN(USERS).validate("abc");
		const v2: number = FOREIGN(ORDERS, true).validate(1);
		const c1: Collection<string, string, Data> = FOREIGN(USERS).collection;
		const p1: { owner: string; order: number | null; editor?: string | undefined } = POSTS.validate({
			owner: "a",
			order: null,
			readers: [],
			meta: { by: "b" },
		});
		// @ts-expect-error A number collection does not give a string id.
		const e1: IdentifierSchema<string> = ID(ORDERS);
	});
	test("SELF binds to the collection that the prop is in, through wrappers, arrays and nested data", () => {
		const TREES = COLLECTION("trees", INTEGER_ID, {
			parent: NULLABLE(FOREIGN(SELF, true)),
			links: ARRAY(ID(SELF)),
			meta: DATA({ by: FOREIGN(SELF) }),
		});
		expect(getSource(IdentifierSchema, TREES.props.parent)?.collection).toBe(TREES);
		expect(getSource(IdentifierSchema, TREES.props.links.items)?.collection).toBe(TREES);
		expect(getSource(IdentifierSchema, TREES.props.meta.props.by)?.collection).toBe(TREES);
		expect(TREES.validate({ parent: 1, links: [2], meta: { by: 3 as never } })).toEqual({
			parent: 1,
			links: [2],
			meta: { by: 3 as never },
		});
		expect(() => TREES.validate({ parent: "x" as never, links: [], meta: { by: 3 as never } })).toThrow();
		expect(getDBForeignKeys(TREES)).toEqual([
			{ name: "shelving_trees_parent_fkey", table: "trees", key: "parent", collection: TREES, foreign: "cascade" },
		]);
		const FOLDERS = COLLECTION("folders", STRING_ID, { parent: NULLABLE(FOREIGN(SELF)) });
		expect(getSource(IdentifierSchema, FOLDERS.props.parent)?.collection).toBe(FOLDERS);
		expect(FOLDERS.validate({ parent: "a1" })).toEqual({ parent: "a1" });
	});
	test("SELF takes the type of the collection's own ids", () => {
		const TREES = COLLECTION("trees", INTEGER_ID, { parent: NULLABLE(ID(SELF)), links: ARRAY(ID(SELF)) });
		const FOLDERS = COLLECTION("folders", STRING_ID, { parent: NULLABLE(ID(SELF)) });
		const t1: { readonly parent: number | null; readonly links: ImmutableArray<number> } = TREES.validate({ parent: 1, links: [] });
		const f1: { readonly parent: string | null } = FOLDERS.validate({ parent: null });
		// @ts-expect-error An integer collection's SELF id is not a string.
		const e1: { readonly parent: string | null } = TREES.validate({ parent: 1, links: [] });
		expect([t1, f1, e1]).toEqual([{ parent: 1, links: [] }, { parent: null }, { parent: 1, links: [] }]);
	});
	test("throws for a SELF identifier that is not in a collection", () => {
		expect(() => ID(SELF).validate("a")).toThrow(UnexpectedError);
		expect(() => ID(SELF).collection).toThrow(UnexpectedError);
	});
	test("Collection.id is an IdentifierSchema for the collection itself", () => {
		expect(USERS.id).toBeInstanceOf(IdentifierSchema);
		expect(USERS.id.collection).toBe(USERS);
		expect(USERS.id.source).toBe(STRING_ID);
		expect(USERS.id.foreign).toBe(undefined);
		expect(USERS.item.props.id).toBe(USERS.id);
	});
	test("validates like the source of the target's ids", () => {
		expect(USERS.id.validate("a1b2-c3")).toBe("a1b2-c3");
		expect(FOREIGN(USERS).validate("A1b2-c3")).toBe("A1b2-c3");
		expect(() => FOREIGN(USERS).validate("")).toThrow();
		expect(() => FOREIGN(USERS).validate("a_b")).toThrow();
		expect(() => FOREIGN(USERS).validate("a b")).toThrow();
		expect(ID(USERS).validate("x".repeat(36))).toBe("x".repeat(36));
		expect(() => ID(USERS).validate("x".repeat(37))).toThrow();
		expect(FOREIGN(ORDERS, true).validate("12")).toBe(12);
		expect(() => FOREIGN(ORDERS, true).validate(0)).toThrow();
		expect(() => ID(ORDERS).validate("abc")).toThrow();
		expect(() => ID(ORDERS).validate(2147483648)).toThrow();
	});
	test("ID() and FOREIGN() point at the collection, with the foreign key rule", () => {
		for (const schema of [ID(USERS), FOREIGN(USERS), FOREIGN(USERS, true)]) {
			expect(schema).toBeInstanceOf(IdentifierSchema);
			expect(schema.collection).toBe(USERS);
			expect(schema.source).toBe(STRING_ID);
		}
		expect(ID(USERS).foreign).toBe(undefined);
		expect(FOREIGN(USERS).foreign).toBe(true);
		expect(FOREIGN(USERS, true).foreign).toBe("cascade");
	});
	test("getSource() finds an IdentifierSchema through NULLABLE() and OPTIONAL()", () => {
		expect(getSource(IdentifierSchema, POSTS.props.order)?.collection).toBe(ORDERS);
		expect(getSource(IdentifierSchema, POSTS.props.editor)?.collection).toBe(USERS);
	});
});

describe("getDBForeignKeys()", () => {
	test("gets each top-level FOREIGN() prop, and leaves out ID(), arrays and nested data", () => {
		const keys: ImmutableArray<DBForeignKey> = getDBForeignKeys(POSTS);
		expect(keys).toEqual([
			{ name: "shelving_posts_owner_fkey", table: "posts", key: "owner", collection: USERS, foreign: true },
			{ name: "shelving_posts_order_fkey", table: "posts", key: "order", collection: ORDERS, foreign: "cascade" },
		]);
	});
	test("gets nothing for a collection with no foreign keys", () => {
		expect(getDBForeignKeys(USERS)).toEqual([]);
	});
});
