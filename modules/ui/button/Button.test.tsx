import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Button, getButtonClass, getRadiusClass } from "shelving/ui";

describe("Button", () => {
	test("has no radius class by default", () => {
		const names = getButtonClass({}).split(" ");
		expect(names).not.toContain(getRadiusClass({ radius: "none" }) as string);
		expect(names).not.toContain(getRadiusClass({ radius: "round" }) as string);
	});

	test("adds the class of its radius", () => {
		const round = getRadiusClass({ radius: "round" }) as string;
		expect(round).toBeString();
		expect(getButtonClass({ radius: "round" }).split(" ")).toContain(round);
		expect(renderToStaticMarkup(<Button radius="round">Save</Button>)).toContain(round);
	});
});
