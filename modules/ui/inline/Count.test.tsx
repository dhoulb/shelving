import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Count, CountCurrency, CountPercent, CountUnit } from "shelving/ui";
import { LENGTH_UNITS } from "shelving/util/units";

describe("Count", () => {
	test("shows the formatted number in a data element", () => {
		expect(renderToStaticMarkup(<Count value={1250} />)).toMatch(/^<data value="1250"[^>]*><span>1,250<\/span><\/data>$/);
	});
	test("takes number format options as props", () => {
		expect(renderToStaticMarkup(<Count value={1250} notation="compact" />)).toContain(">1.3K<");
	});
	test("does not pop on the first render", () => {
		expect(renderToStaticMarkup(<Count value={5} />)).toContain("<span>5</span>");
	});
});

describe("CountUnit", () => {
	test("takes a unit reference", () => {
		expect(renderToStaticMarkup(<CountUnit value={12} unit="kilometer" />)).toContain(">12 km<");
	});
	test("takes a Unit", () => {
		expect(renderToStaticMarkup(<CountUnit value={12} unit={LENGTH_UNITS.require("kilometer")} unitDisplay="long" />)).toContain(
			">12 kilometers<",
		);
	});
});

describe("CountPercent", () => {
	test("shows a part of a total", () => {
		expect(renderToStaticMarkup(<CountPercent value={3} total={4} />)).toContain(">75%<");
	});
});

describe("CountCurrency", () => {
	test("shows an amount of money", () => {
		expect(renderToStaticMarkup(<CountCurrency value={3.99} currency="GBP" />)).toContain(">£3.99<");
	});
});
