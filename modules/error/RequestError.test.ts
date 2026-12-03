import { describe, expect, test } from "bun:test";
import {
	ForbiddenError,
	getStatusMessage,
	NetworkError,
	NotFoundError,
	RequestError,
	ResponseError,
	STATUS_MESSAGES,
	UnauthorizedError,
	UnprocessableError,
} from "shelving/error";

describe("RequestError", () => {
	test("code is correct", () => {
		expect(new RequestError().code).toBe(400);
	});
	test("caller argument works correctly in RequestError", () => {
		function myFunctionA() {
			throw new RequestError("abc", { caller: myFunctionA });
		}
		function myFunctionB() {
			myFunctionA();
		}

		try {
			myFunctionB();
			expect.unreachable();
		} catch (error) {
			expect(error).toBeInstanceOf(RequestError);
			if (error instanceof RequestError) {
				expect(error.stack).toInclude("myFunctionB");
				expect(error.stack).not.toInclude("myFunctionA");
			} else {
				expect.unreachable();
			}
		}
	});
});
describe("NotFoundError", () => {
	test("code is correct", () => {
		expect(new NotFoundError().code).toBe(404);
	});
	test("caller argument works correctly in NotFoundError", () => {
		function myFunctionA() {
			throw new NotFoundError("abc", { caller: myFunctionA });
		}
		function myFunctionB() {
			myFunctionA();
		}

		try {
			myFunctionB();
			expect.unreachable();
		} catch (error) {
			expect(error).toBeInstanceOf(NotFoundError);
			if (error instanceof NotFoundError) {
				expect(error.stack).toInclude("myFunctionB");
				expect(error.stack).not.toInclude("myFunctionA");
			} else {
				expect.unreachable();
			}
		}
	});
});
describe("UnauthorizedError", () => {
	test("code is correct", () => {
		expect(new UnauthorizedError().code).toBe(401);
	});
	test("caller argument works correctly in UnauthorizedError", () => {
		function myFunctionA() {
			throw new UnauthorizedError("abc", { caller: myFunctionA });
		}
		function myFunctionB() {
			myFunctionA();
		}

		try {
			myFunctionB();
			expect.unreachable();
		} catch (error) {
			expect(error).toBeInstanceOf(UnauthorizedError);
			if (error instanceof UnauthorizedError) {
				expect(error.stack).toInclude("myFunctionB");
				expect(error.stack).not.toInclude("myFunctionA");
			} else {
				expect.unreachable();
			}
		}
	});
});
describe("UnprocessableError", () => {
	test("code is correct", () => {
		expect(new UnprocessableError().code).toBe(422);
	});
	test("caller argument works correctly in UnprocessableError", () => {
		function myFunctionA() {
			throw new UnprocessableError("abc", { caller: myFunctionA });
		}
		function myFunctionB() {
			myFunctionA();
		}

		try {
			myFunctionB();
			expect.unreachable();
		} catch (error) {
			expect(error).toBeInstanceOf(UnprocessableError);
			if (error instanceof UnprocessableError) {
				expect(error.stack).toInclude("myFunctionB");
				expect(error.stack).not.toInclude("myFunctionA");
			} else {
				expect.unreachable();
			}
		}
	});
});
describe("ForbiddenError", () => {
	test("code is correct", () => {
		expect(new ForbiddenError().code).toBe(403);
	});
	test("caller argument works correctly in ForbiddenError", () => {
		function myFunctionA() {
			throw new ForbiddenError("abc", { caller: myFunctionA });
		}
		function myFunctionB() {
			myFunctionA();
		}

		try {
			myFunctionB();
			expect.unreachable();
		} catch (error) {
			expect(error).toBeInstanceOf(ForbiddenError);
			if (error instanceof ForbiddenError) {
				expect(error.stack).toInclude("myFunctionB");
				expect(error.stack).not.toInclude("myFunctionA");
			} else {
				expect.unreachable();
			}
		}
	});
});
describe("default messages", () => {
	test("request errors use the standard message for their code", () => {
		expect(new RequestError().message).toBe("Invalid request");
		expect(new UnauthorizedError().message).toBe("Not signed in");
		expect(new ForbiddenError().message).toBe("Not allowed");
		expect(new NotFoundError().message).toBe("Not found");
		expect(new UnprocessableError().message).toBe("Invalid data");
		expect(new RequestError(undefined, { code: 429 }).message).toBe("Too many requests");
	});
	test("a message passed in wins", () => {
		expect(new NotFoundError("User not found").message).toBe("User not found");
	});
	test("response errors use the standard message for their code", () => {
		expect(new ResponseError(undefined, { code: 404 }).message).toBe("Not found");
		expect(new ResponseError(undefined, { code: 503 }).message).toBe("Unknown server error");
		expect(new ResponseError(undefined, { code: 418 }).message).toBe("Unknown server error");
	});
	test("network errors say there is no connection", () => {
		expect(new NetworkError().message).toBe("No network connection");
	});
	test("getStatusMessage() falls back to the server error message", () => {
		expect(getStatusMessage(409)).toBe("Already exists");
		expect(getStatusMessage(500)).toBe("Unknown server error");
		expect(getStatusMessage(599)).toBe("Unknown server error");
		expect(STATUS_MESSAGES[413]).toBe("Too big");
	});
});
