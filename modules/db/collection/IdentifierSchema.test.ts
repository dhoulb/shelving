import { describe, expect, test } from "bun:test";
import {
	CASCADE,
	COLLECTION,
	type Collection,
	type DBForeignKey,
	FOREIGN,
	getDBForeignKeys,
	ID,
	IdentifierSchema,
	SELF,
} from "shelving/db";
import { UnexpectedError } from "shelving/error";
import { ARRAY, type ArraySchema, DATA, type DataSchema, KEY, NULLABLE, OPTIONAL, POSITIVE_INTEGER, STRING } from "shelving/schema";
import type { ImmutableArray } from "shelving/util/array";
import type { Data } from "shelving/util/data";
import { getSource } from "shelving/util/source";

const USERS = COLLECTION("users", KEY, { name: STRING });
const ORDERS = COLLECTION("orders", POSITIVE_INTEGER, { total: STRING });
const POSTS = COLLECTION(
	"posts",
	KEY,
	{
		owner: FOREIGN(USERS),
		order: NULLABLE(CASCADE(ORDERS)),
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
		const s5: IdentifierSchema<number> = CASCADE(ORDERS);
		const v1: string = FOREIGN(USERS).validate("abc");
		const v2: number = CASCADE(ORDERS).validate(1);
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
		const TREES = COLLECTION("trees", POSITIVE_INTEGER, {
			parent: NULLABLE(CASCADE<number>(SELF)),
			links: ARRAY(ID<number>(SELF)),
			meta: DATA({ by: FOREIGN<number>(SELF) }),
		});
		expect(getSource(IdentifierSchema, TREES.props.parent)?.collection).toBe(TREES);
		expect(getSource(IdentifierSchema, (TREES.props.links as ArraySchema<number>).items)?.collection).toBe(TREES);
		expect(getSource(IdentifierSchema, (TREES.props.meta as DataSchema<{ by: number }>).props.by)?.collection).toBe(TREES);
		expect(TREES.validate({ parent: 1, links: [2], meta: { by: 3 } })).toEqual({ parent: 1, links: [2], meta: { by: 3 } });
		expect(() => TREES.validate({ parent: "x", links: [], meta: { by: 3 } })).toThrow();
		expect(getDBForeignKeys(TREES)).toEqual([
			{ name: "shelving_trees_parent_fkey", table: "trees", key: "parent", collection: TREES, foreign: "cascade" },
		]);
		const s1: IdentifierSchema<string> = ID(SELF);
		expect(s1).toBeInstanceOf(IdentifierSchema);
	});
	test("throws for a SELF identifier that is not in a collection", () => {
		expect(() => ID(SELF).validate("a")).toThrow(UnexpectedError);
		expect(() => ID(SELF).collection).toThrow(UnexpectedError);
	});
	test("Collection.id is an IdentifierSchema for the collection itself", () => {
		expect(USERS.id).toBeInstanceOf(IdentifierSchema);
		expect(USERS.id.collection).toBe(USERS);
		expect(USERS.id.source).toBe(KEY);
		expect(USERS.id.foreign).toBe(undefined);
		expect(USERS.item.props.id).toBe(USERS.id);
	});
	test("validates like the source of the target's ids", () => {
		expect(USERS.id.validate("a1b2-c3")).toBe("a1b2c3");
		expect(FOREIGN(USERS).validate("a1b2-c3")).toBe("a1b2c3");
		expect(() => FOREIGN(USERS).validate("")).toThrow();
		expect(() => ID(USERS).validate("x".repeat(33))).toThrow();
		expect(CASCADE(ORDERS).validate("12")).toBe(12);
		expect(() => CASCADE(ORDERS).validate(0)).toThrow();
		expect(() => ID(ORDERS).validate("abc")).toThrow();
	});
	test("ID(), FOREIGN() and CASCADE() point at the collection, with the foreign key rule", () => {
		for (const schema of [ID(USERS), FOREIGN(USERS), CASCADE(USERS)]) {
			expect(schema).toBeInstanceOf(IdentifierSchema);
			expect(schema.collection).toBe(USERS);
			expect(schema.source).toBe(KEY);
		}
		expect(ID(USERS).foreign).toBe(undefined);
		expect(FOREIGN(USERS).foreign).toBe(true);
		expect(CASCADE(USERS).foreign).toBe("cascade");
	});
	test("getSource() finds an IdentifierSchema through NULLABLE() and OPTIONAL()", () => {
		expect(getSource(IdentifierSchema, POSTS.props.order)?.collection).toBe(ORDERS);
		expect(getSource(IdentifierSchema, POSTS.props.editor)?.collection).toBe(USERS);
	});
});

describe("getDBForeignKeys()", () => {
	test("gets each top-level FOREIGN() and CASCADE() prop, and leaves out ID(), arrays and nested data", () => {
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
