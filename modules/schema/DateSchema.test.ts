import { describe, expect, test } from "bun:test";
import { DATE, DateSchema, NULLABLE_DATE, type Schema } from "shelving/schema";
import { formatDate } from "shelving/util/format";

// Tests.
test("TypeScript", () => {
	const s1: Schema<string | null> = NULLABLE_DATE;
	const r1: string | null = s1.validate("2015-09-12");

	const s2: Schema<string> = DATE;
	const r2: string = s2.validate("2015-09-12");

	const s3: Schema<string | null> = new DateSchema({});
	const r3: string | null = s3.validate("2015-09-12");
	const s4: Schema<string> = new DateSchema({});
	const r4: string = s4.validate("2015-09-12");
	const s5: Schema<string | null> = new DateSchema({});
	const r5: string | null = s5.validate("2015-09-12");
	const s6: Schema<string | null> = new DateSchema({});
	const r6: string | null = s6.validate("2015-09-12");
});
test("constructor()", () => {
	const schema1 = new DateSchema({});
	expect(schema1).toBeInstanceOf(DateSchema);
	const schema2 = DATE;
	expect(schema2).toBeInstanceOf(DateSchema);
	const schema3 = DATE;
	expect(schema3).toBeInstanceOf(DateSchema);
});
// A local time on 3 July 2018, so the expected date is the same in every time zone.
const JULY_3 = new Date(2018, 6, 3, 2, 52, 37).getTime();

describe("validate()", () => {
	const schema = new DateSchema({});
	test("Date instances are converted to strings", () => {
		const d1 = new Date(2018, 7, 9);
		expect(schema.validate(d1)).toBe("2018-08-09");
		const d2 = new Date(1970, 0, 1);
		expect(schema.validate(d2)).toBe("1970-01-01");
		const d3 = new Date(1998, 0, 1);
		expect(schema.validate(d3)).toBe("1998-01-01");
	});
	test("Strings are converted to YMD date strings", () => {
		expect(schema.validate("    1995-12-17    ")).toBe("1995-12-17");
		expect(schema.validate("1995-12-17T03:24:00")).toBe("1995-12-17");
		expect(schema.validate("December 17, 1995 03:24:00")).toBe("1995-12-17");
		expect(schema.validate("1995-11-18")).toBe("1995-11-18");
	});
	test("Invalid strings are invalid", () => {
		expect(() => schema.validate("abc")).toThrow();
		expect(() => schema.validate("7 1995")).toThrow();
	});
	test("Numbers are converted to YMD date strings", () => {
		expect(schema.validate(new Date(1970, 0, 1).getTime())).toEqual("1970-01-01");
		expect(schema.validate(JULY_3)).toEqual("2018-07-03");
	});
	test("Infinite numbers are invalid", () => {
		expect(() => schema.validate(Number.POSITIVE_INFINITY)).toThrow();
		expect(() => schema.validate(Number.NEGATIVE_INFINITY)).toThrow();
	});
	test("Invalid values are invalid", () => {
		expect(() => schema.validate(false)).toThrow("Required");
		expect(() => schema.validate(null)).toThrow("Required");
		expect(() => schema.validate("")).toThrow("Required");
		expect(() => schema.validate(true)).toThrow("Invalid date format");
		expect(() => schema.validate(() => {})).toThrow("Invalid date format");
		expect(() => schema.validate({})).toThrow("Invalid date format");
	});
});
describe("options.value", () => {
	test("No default value is invalid", () => {
		const schema = new DateSchema({});
		expect(() => schema.validate(undefined)).toThrow("Required");
	});
	test("Undefined with default value returns default value", () => {
		const schema0 = new DateSchema({ value: "now" });
		expect(typeof schema0.validate(undefined)).toEqual("string");
		const schema1 = new DateSchema({ value: "1995" });
		expect(schema1.validate(undefined)).toEqual("1995-01-01");
		const schema2 = new DateSchema({ value: JULY_3 });
		expect(schema2.validate(undefined)).toEqual("2018-07-03");
		const schema3 = new DateSchema({ value: new Date(1995, 0, 1) });
		expect(schema3.validate(undefined)).toEqual("1995-01-01");
	});
});
describe("options.min", () => {
	test("Date outside minimum is invalid", () => {
		const schema1 = new DateSchema({ min: new Date(2016, 0, 1) });
		expect(schema1.validate("2016")).toBe("2016-01-01");
		expect(() => schema1.validate("2015")).toThrow();
		const schema2 = new DateSchema({ min: "2016-01-01" });
		expect(schema2.validate("2016")).toBe("2016-01-01");
		expect(() => schema2.validate("2015")).toThrow();
		const schema3 = new DateSchema({ min: new Date(JULY_3 + 1) });
		expect(schema3.validate(JULY_3 + 1)).toBe("2018-07-03");
		expect(() => schema3.validate(JULY_3)).toThrow();
	});
});
describe("options.max", () => {
	test("Date outside maximum is invalid", () => {
		const schema1 = new DateSchema({ max: new Date(2016, 0, 1) });
		expect(schema1.validate("2016")).toBe("2016-01-01");
		expect(() => schema1.validate("2017")).toThrow();
		const schema2 = new DateSchema({ max: new Date(JULY_3) });
		expect(schema2.validate(JULY_3)).toBe("2018-07-03");
		expect(() => schema2.validate(JULY_3 + 1)).toThrow();
	});
});
describe("options.input", () => {
	test("Should be date", () => {
		const schema1 = new DateSchema({});
		expect(schema1.input).toBe("date");
		const schema2 = DATE;
		expect(schema2.input).toBe("date");
	});
});
describe("options.step", () => {
	// Times without a zone are local, so these tests pass in every time zone.
	const DAY_IN_MS = 24 * 60 * 60 * 1000;
	test("Rounds date to the nearest step interval", () => {
		const schema = new DateSchema({ step: DAY_IN_MS });
		expect(schema.validate("2025-01-15T11:59:59")).toBe("2025-01-15");
		expect(schema.validate("2025-01-15T12:00:01")).toBe("2025-01-16");
		expect(schema.validate("2025-01-15T12:00:00")).toBe("2025-01-16");
		expect(schema.validate("2025-01-15T00:00:00")).toBe("2025-01-15");
	});
	test("Rounds a day step to local midnight in every time zone", () => {
		const schema = new DateSchema({ step: DAY_IN_MS });
		expect(schema.validate("2018-01-09")).toBe("2018-01-09");
		expect(schema.validate(new Date(2018, 0, 9, 11, 59))).toBe("2018-01-09");
		expect(schema.validate(new Date(2018, 0, 9, 12, 1))).toBe("2018-01-10");
	});
	test("Rounded value is checked against min/max constraints", () => {
		const schema = new DateSchema({
			step: DAY_IN_MS,
			min: "2025-01-15",
			max: "2025-01-16",
		});
		expect(schema.validate("2025-01-14T20:00:00")).toBe("2025-01-15");
		expect(() => schema.validate("2025-01-14T08:00:00")).toThrow();
		expect(schema.validate("2025-01-16T08:00:00")).toBe("2025-01-16");
		expect(() => schema.validate("2025-01-16T14:00:00")).toThrow();
	});
});
describe("format()", () => {
	test("Defaults to formatDate()", () => {
		const schema = new DateSchema({});
		const value = "2025-01-15T12:34:56.000Z";
		expect(schema.format(value)).toBe(formatDate(value));
	});
});
