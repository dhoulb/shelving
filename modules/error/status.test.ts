import { describe, expect, test } from "bun:test";
import { getStatusMessage, STATUS_MESSAGES } from "shelving/error";

describe("getStatusMessage()", () => {
	test("gives the standard message for a listed code", () => {
		expect(getStatusMessage(404)).toBe("Not found");
		expect(getStatusMessage(409)).toBe("Already exists");
		expect(STATUS_MESSAGES[413]).toBe("Too big");
		expect(getStatusMessage(413)).toBe("Too big");
	});
	test("says unknown server error for a server error", () => {
		expect(getStatusMessage(500)).toBe("Unknown server error");
		expect(getStatusMessage(599)).toBe("Unknown server error");
	});
	test("says unknown server error for an unlisted code", () => {
		expect(getStatusMessage(418)).toBe("Unknown server error");
	});
});
