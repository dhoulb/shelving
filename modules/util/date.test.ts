import { describe, expect, test } from "bun:test";
import {
	getDate,
	getDateString,
	getMidnight,
	type PossibleDate,
	requireDate,
	requireDateString,
	requireTimeString,
} from "shelving/util/date";
import { formatDate } from "shelving/util/format";

/** Make a `Date` at local midnight (works for years 0–99 too, unlike `new Date(y, m, d)`). */
function _local(year: number, month: number, day: number): Date {
	const date = new Date(0);
	date.setFullYear(year, month - 1, day);
	date.setHours(0, 0, 0, 0);
	return date;
}

describe("date-only strings", () => {
	// These tests pass in every time zone. Run them west of UTC with `TZ=America/New_York bun test modules/util/date.test.ts`.
	test("getDate() reads a date-only string as local midnight", () => {
		const date = requireDate("2003-09-12");
		expect(date.getFullYear()).toBe(2003);
		expect(date.getMonth()).toBe(8);
		expect(date.getDate()).toBe(12);
		expect(date.getHours()).toBe(0);
		expect(date.getMinutes()).toBe(0);
		expect(date.getTime()).toBe(_local(2003, 9, 12).getTime());
	});
	test("getDate() reads year-month and year-only strings as local midnight", () => {
		expect(requireDate("2003-09").getTime()).toBe(_local(2003, 9, 1).getTime());
		expect(requireDate("2003").getTime()).toBe(_local(2003, 1, 1).getTime());
		expect(requireDate("  2003-09-12  ").getTime()).toBe(_local(2003, 9, 12).getTime());
	});
	test("getDate() keeps years 0 to 99", () => {
		expect(requireDate("0001-01-01").getFullYear()).toBe(1);
		expect(requireDate("0099-12-31").getFullYear()).toBe(99);
	});
	test("getDate() keeps the old rules for out-of-range days and months", () => {
		expect(getDateString("2019-02-30")).toBe("2019-03-02");
		expect(getDate("2019-13-01")).toBe(undefined);
		expect(getDate("2019-11-32")).toBe(undefined);
		expect(getDate("2019-00-10")).toBe(undefined);
	});
	test("getDate() reads a full ISO datetime with a zone unchanged", () => {
		expect(requireDate("2003-09-12T00:00:00Z").getTime()).toBe(Date.UTC(2003, 8, 12));
		expect(requireDate("2003-09-12T18:30:00.000Z").toISOString()).toBe("2003-09-12T18:30:00.000Z");
		expect(requireDate("2003-09-12T18:30:00+02:00").toISOString()).toBe("2003-09-12T16:30:00.000Z");
	});
	test("getDate() reads a datetime without a zone as local time", () => {
		expect(requireDate("2003-09-12T18:30").getTime()).toBe(new Date(2003, 8, 12, 18, 30).getTime());
	});
	test("a date-only string round-trips through getDateString() in every time zone", () => {
		expect(getDateString("2003-09-12")).toBe("2003-09-12");
		expect(requireDateString("2003-01-01")).toBe("2003-01-01");
		expect(requireDateString("2003-12-31")).toBe("2003-12-31");
		expect(getDateString(getMidnight("2003-09-12"))).toBe("2003-09-12");
	});
	test("formatDate() shows the same date as the date-only string", () => {
		expect(formatDate("2003-09-12", { locale: new Intl.Locale("en-GB"), day: "numeric", month: "long", year: "numeric" })).toBe(
			"12 September 2003",
		);
	});
});

describe("getDate()", () => {
	test("getDate(): Parses valid possible dates to Date instances", () => {
		expect(getDate(_local(2019, 11, 27))).toBeInstanceOf(Date);
		expect(getDate(new Date())).toBeInstanceOf(Date);
		expect(getDate("2019-11-27")).toBeInstanceOf(Date);
		expect(getDate("20:30")).toBeInstanceOf(Date);
		expect(getDate("11:22:33")).toBeInstanceOf(Date);
		expect(getDate("2019-11-27T11:22:33")).toBeInstanceOf(Date);
		expect(getDate("2019-11-27 11:22:33")).toBeInstanceOf(Date);
		expect(getDate("2019-11-27T11:22")).toBeInstanceOf(Date);
		expect(getDate("2019-11-27 11:22")).toBeInstanceOf(Date);
		expect(getDate("now")).toBeInstanceOf(Date);
		expect(getDate("yesterday")).toBeInstanceOf(Date);
		expect(getDate("today")).toBeInstanceOf(Date);
		expect(getDate("tomorrow")).toBeInstanceOf(Date);
		expect(getDate(_local(9999, 12, 31).getTime())).toBeInstanceOf(Date);
		expect(getDate(0)).toBeInstanceOf(Date);
		expect(getDate(_local(0, 1, 1).getTime())).toBeInstanceOf(Date);
	});
	test("getDate(): Parses invalid values to undefined", () => {
		expect<Date | undefined>(getDate(undefined)).toBe(undefined);
		expect<Date | undefined>(getDate(null)).toBe(undefined);
		expect<Date | undefined>(getDate("")).toBe(undefined);
		expect<Date | undefined>(getDate(true)).toBe(undefined);
		expect<Date | undefined>(getDate(false)).toBe(undefined);
		expect<Date | undefined>(getDate(new Date(""))).toBe(undefined);
		expect<Date | undefined>(getDate(() => null)).toBe(undefined);
		expect<Date | undefined>(getDate(() => "")).toBe(undefined);
		expect<Date | undefined>(getDate(() => true)).toBe(undefined);
		expect<Date | undefined>(getDate(() => false)).toBe(undefined);
		expect<Date | undefined>(getDate(() => new Date(""))).toBe(undefined);
	});
});
describe("getDateString()", () => {
	test("getDateString(): Correctly converts date to string", () => {
		expect(getDateString(_local(2019, 11, 27))).toBe("2019-11-27");
		expect(getDateString(_local(1, 1, 1))).toBe("0001-01-01");
		expect(getDateString(_local(9999, 12, 31))).toBe("9999-12-31");
	});
	test("getDateString(): Correctly converts possible dates to sring", () => {
		expect(getDateString("2019-11-27")).toBe("2019-11-27");
		expect(getDateString("0001-01-01")).toBe("0001-01-01");
		expect(getDateString("9999-12-31")).toBe("9999-12-31");
		expect(getDateString(_local(2019, 11, 27).getTime())).toBe("2019-11-27");
		expect(getDateString(_local(1, 1, 1).getTime())).toBe("0001-01-01");
		expect(getDateString(_local(9999, 12, 31).getTime())).toBe("9999-12-31");
		expect(typeof getDateString("now")).toBe("string");
	});
	test("getDateString(): Correctly converts invalid dates and other things to undefined", () => {
		expect<string | undefined>(getDateString(null)).toBe(undefined);
		expect<string | undefined>(getDateString("nope")).toBe(undefined);
		expect<string | undefined>(getDateString(new Date(Number.POSITIVE_INFINITY))).toBe(undefined);
		expect<string | undefined>(getDateString(new Date("nope"))).toBe(undefined);
	});
});
describe("requireDateString()", () => {
	test("requireDateString(): Correctly converts date to string", () => {
		expect(requireDateString(_local(2019, 11, 27))).toBe("2019-11-27");
		expect(requireDateString(_local(2019, 7, 27))).toBe("2019-07-27");
		expect(requireDateString(_local(1, 1, 1))).toBe("0001-01-01");
		expect(requireDateString(_local(9999, 12, 31))).toBe("9999-12-31");
	});
	test("requireDateString(): Correctly converts possible dates to sring", () => {
		expect(requireDateString("2019-11-27")).toBe("2019-11-27");
		expect(requireDateString("0001-01-01")).toBe("0001-01-01");
		expect(requireDateString("9999-12-31")).toBe("9999-12-31");
		expect(requireDateString(_local(2019, 11, 27).getTime())).toBe("2019-11-27");
		expect(requireDateString(_local(1, 1, 1).getTime())).toBe("0001-01-01");
		expect(requireDateString(_local(9999, 12, 31).getTime())).toBe("9999-12-31");
	});
	test("requireDateString(): Correctly throws on invalid dates", () => {
		expect(() => requireDateString(null as unknown as PossibleDate)).toThrow(Error);
		expect(() => requireDateString("nope")).toThrow(Error);
		expect(() => requireDateString(new Date(Number.POSITIVE_INFINITY))).toThrow(Error);
		expect(() => requireDateString(new Date("nope"))).toThrow(Error);
	});
});
describe("requireTimeString()", () => {
	test("requireTimeString(): Correctly converts possible timestamp to string", () => {
		expect(requireTimeString("20:30")).toBe("20:30:00");
		expect(requireTimeString("20:19")).toBe("20:19:00");
		expect(requireTimeString("01:15:20")).toBe("01:15:20");
		expect(requireTimeString("12:34:56")).toBe("12:34:56");
		expect(requireTimeString("2019-11-27T12:34:56")).toBe("12:34:56");
		expect(requireTimeString("0001-01-01T12:34:56")).toBe("12:34:56");
		expect(requireTimeString("9999-12-31T12:34:56")).toBe("12:34:56");
		expect(requireTimeString(new Date("2019-11-27T12:34:56").getTime())).toBe("12:34:56");
		expect(requireTimeString(new Date("0001-01-01T12:34:56").getTime())).toBe("12:34:56");
		expect(requireTimeString(new Date("9999-12-31T12:34:56").getTime())).toBe("12:34:56");
	});
	test("requireTimeString(): Correctly throws on invalid dates", () => {
		expect(() => requireDateString(null as unknown as PossibleDate)).toThrow(Error);
		expect(() => requireDateString("nope")).toThrow(Error);
		expect(() => requireDateString(new Date(Number.POSITIVE_INFINITY))).toThrow(Error);
		expect(() => requireDateString(new Date("nope"))).toThrow(Error);
	});
});
