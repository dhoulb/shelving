import { describe, expect, test } from "bun:test";
import { ResponseError } from "shelving/error";

describe("ResponseError", () => {
	test("uses the standard message for its code", () => {
		expect(new ResponseError(undefined, { code: 404 }).message).toBe("Not found");
		expect(new ResponseError("", { code: 404 }).message).toBe("Not found");
		expect(new ResponseError(undefined, { code: 503 }).message).toBe("Unknown server error");
	});
	test("a message passed in wins", () => {
		expect(new ResponseError("Teapot", { code: 418 }).message).toBe("Teapot");
	});
});
