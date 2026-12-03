import { describe, expect, test } from "bun:test";
import { NetworkError } from "shelving/error";

describe("NetworkError", () => {
	test("says there is no network connection", () => {
		expect(new NetworkError().message).toBe("No network connection");
		expect(new NetworkError("").message).toBe("No network connection");
	});
	test("a message passed in wins", () => {
		expect(new NetworkError("Server unreachable").message).toBe("Server unreachable");
	});
});
