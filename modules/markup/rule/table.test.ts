import { expect, test } from "bun:test";
import { MarkupParser } from "shelving/markup";

const PARSER = new MarkupParser();

test("a block of pipe lines with no delimiter row is not a table", () => {
	expect(PARSER.parse("| a | b |\n| c | d |")).toMatchObject({ type: "p" });
});

test("a table is wrapped in a div, so a wide table can scroll sideways", () => {
	expect(PARSER.parse("| a | b |\n|---|---|\n| 1 | 2 |")).toMatchObject({ type: "div", props: { children: { type: "table" } } });
});
