import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { COLLECTION, getDBLintPlugin, INDEX } from "shelving/db";
import { RequiredError } from "shelving/error";
import { STRING } from "shelving/schema";

const DB = join(import.meta.dir, "../index.ts");
const SCHEMA = join(import.meta.dir, "../../schema/index.ts");
let dir = "";

/** Lint some code with the plugin, and get each problem as `line: message`. */
function _lint(code: string, config = "eslint.config.js"): string[] {
	writeFileSync(
		join(dir, "code.ts"),
		`import { db, getPagedQuery, MEMBERS, other, POSTS, USERS } from "./collections.ts";\nimport type { CollectionItem, CollectionQuery, Query } from "${DB}";\n\n${code}\n`,
	);
	const { stdout, stderr } = Bun.spawnSync([process.execPath, "lint", "--format=json", `--config=${config}`, "code.ts"], { cwd: dir });
	const output = stdout.toString();
	const start = output.indexOf("[");
	if (start < 0) throw new Error(`bun lint gave no results:\n${output}${stderr.toString()}`);
	const files = JSON.parse(output.slice(start, output.lastIndexOf("]") + 1)) as {
		readonly messages: { readonly line: number; readonly message: string; readonly fatal?: boolean }[];
	}[];
	const messages = files.flatMap(file => file.messages);
	const fatal = messages.find(message => message.fatal || !("line" in message));
	if (fatal) throw new Error(`bun lint failed:\n${fatal.message}\n${stderr.toString()}`);
	return messages.map(({ line, message }) => `${line - 3}: ${message}`);
}

beforeAll(() => {
	dir = mkdtempSync(join(tmpdir(), "shelving-lint-"));
	writeFileSync(join(dir, "package.json"), `{ "name": "lint", "type": "module" }`);
	writeFileSync(
		join(dir, "collections.ts"),
		`import { COLLECTION, ID, INDEX } from "${DB}";
import { ARRAY, NUMBER, STRING } from "${SCHEMA}";
export const USERS = COLLECTION("users", STRING, { status: STRING });
export const POSTS = COLLECTION("posts", STRING, { owner: ID(USERS), when: NUMBER, tags: ARRAY(STRING), body: STRING }, { indexes: [["owner", "!when"]] });
export const MEMBERS = COLLECTION("members", STRING, { user: ID(USERS), squad: STRING, role: STRING }, { indexes: [["user", "squad"]] });
export const TAGGED = INDEX("posts", ["tags[]", "!when"]);
export const db = {} as any;
export const other = {} as any;
export const getPagedQuery = (..._args: unknown[]) => [];
`,
	);
	writeFileSync(
		join(dir, "eslint.config.js"),
		`import { getDBLintPlugin } from "${DB}";
import * as COLLECTIONS from "./collections.ts";
export default [{ files: ["**/*.ts"], plugins: { shelving: getDBLintPlugin(COLLECTIONS) }, rules: { "shelving/query-index": "error" } }];
`,
	);
	writeFileSync(
		join(dir, "firestore.config.js"),
		`import { getDBLintPlugin } from "${DB}";
import * as COLLECTIONS from "./collections.ts";
export default [{ files: ["**/*.ts"], plugins: { shelving: getDBLintPlugin(COLLECTIONS, { joinFilters: false }) }, rules: { "shelving/query-index": "error" } }];
`,
	);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("getDBLintPlugin()", () => {
	test("passes queries that a declared index covers, or that need none", () => {
		expect(
			_lint(`db.getQuery(POSTS, { owner: "a", $order: "!when", $limit: 5 });
db.countQuery(POSTS, { owner: "a" });
db.deleteQuery(POSTS, { "tags[]": "a", $order: "!when" });
db.getQuery(POSTS, { id: ["a", "b"] });
db.getQuery(POSTS);
db.getQuery(POSTS, getPostsQuery("a"));
getPagedQuery(db, POSTS, { owner: "a" });
db.setItem(POSTS, "a", { owner: "a" });
db.getQuery(other, { id: "a" });
db.getQuery(other, { id: "b" } as any);
const query = { owner: "a" };
db.getQuery(POSTS, query);
export function getPostsQuery(owner: string): CollectionQuery<typeof POSTS> {
	return owner ? { owner, $order: "!when" } : { owner: "x" };
}
export function getOwnerQuery(owner: string): Query<CollectionItem<typeof POSTS>> {
	return { owner };
}`),
		).toEqual([]);
	});
	test("names the index that a query needs", () => {
		expect(
			_lint(`db.getQuery(POSTS, { body: "a" });
db.updateQuery(POSTS, { owner: "a", $order: "when" }, {});
getPagedQuery(db, POSTS, { body: "a" });
const query = { "when>": 1 };
db.getQuery(POSTS, query);
export function getBodyQuery(body: string): CollectionQuery<typeof POSTS> {
	return { body };
}
const getWhenQuery = (): CollectionQuery<typeof POSTS> => ({ $order: "!when" });
const tagged: CollectionQuery<typeof POSTS> = { "tags[]": "a", owner: "b" };`),
		).toEqual([
			`1: Query on "posts" needs an index: INDEX("posts", ["body"])`,
			`2: Query on "posts" needs an index: INDEX("posts", ["owner", "when"])`,
			`3: Query on "posts" needs an index: INDEX("posts", ["body"])`,
			`4: Query on "posts" needs an index: INDEX("posts", ["when"])`,
			`7: Query on "posts" needs an index: INDEX("posts", ["body"])`,
			`9: Query on "posts" needs an index: INDEX("posts", ["!when"])`,
			`10: Query on "posts" needs an index: INDEX("posts", ["tags[]", "owner"])`,
		]);
	});
	test("reports a query that it can not read", () => {
		expect(
			_lint(`db.getQuery(POSTS, { owner: "a", ...{} });
db.getQuery(POSTS, { owner: "a", $order: db.order });
db.getQuery(POSTS, { [db.key]: "a" });
function read(query: CollectionQuery<typeof POSTS>) {
	return db.getQuery(POSTS, query);
}
db.getQuery(other, { owner: "a" });
export function getQuery(owner: string): Query<{ owner: string }> {
	return { owner };
}`),
		).toEqual([
			"1: Query can not use a spread: write each key out, so its index can be checked",
			"2: Query $order needs to be a string, or an array of strings, written out here",
			"3: Query key needs to be written out, so its index can be checked",
			"5: Query from a parameter or import can not be checked: write it out here, or get it from a CollectionQuery function",
			"7: Query needs a collection constant, so its index can be checked",
			"8: Query type needs to name a declared collection: use CollectionQuery<typeof COLLECTION>",
		]);
	});
	test("checks the filters of a query with joins", () => {
		const code = `db.getJoinedQuery(POSTS, { $join: { owner: "owner" }, owner: "a", $order: "!when" });
db.getJoinedQuery(POSTS, { $join: { owner: "owner" }, "owner.status": "active", owner: "a", $order: "!when" });
db.getJoinedQuery(POSTS, { $join: { member: [MEMBERS, "user", "owner"] }, "member.squad": "s", owner: "a", $order: "!when" });
db.getJoinedQuery(USERS, { $join: { member: [MEMBERS, "user"] }, "member.role": "admin" });
db.getJoinedQuery(POSTS, { $join: { owner: "owner" }, body: "a" });
db.getJoinedQuery(POSTS, { $join: { x: "body" } });
db.getJoinedQuery(POSTS, { $join: db.joins });
db.getJoinedQuery(POSTS, { $join: { member: [other, "user"] } });`;
		expect(_lint(code)).toEqual([
			`4: Query on "members" needs an index: INDEX("members", ["role", "user"])`,
			`5: Query on "posts" needs an index: INDEX("posts", ["body"])`,
			`6: Join path "body" must follow identifier props`,
			`7: Query $join needs each join written out here: a path string, or [COLLECTION, "prop", "path"?]`,
			`8: Query $join needs each join written out here: a path string, or [COLLECTION, "prop", "path"?]`,
		]);
		expect(_lint(code, "firestore.config.js").slice(0, 2)).toEqual([
			`2: Query on "posts" filters through join "owner", which this database can not do`,
			`3: Query on "posts" filters through join "member", which this database can not do`,
		]);
	});
	test("throws for an index on a table that no collection has", () => {
		const POSTS = COLLECTION("posts", STRING, { owner: STRING });
		expect(() => getDBLintPlugin({ POSTS, USERS: INDEX("users", ["name"]) })).toThrow(RequiredError);
		expect(Object.keys(getDBLintPlugin({ POSTS }).rules)).toEqual(["query-index"]);
	});
});
