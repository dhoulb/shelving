import { describe, expect, test } from "bun:test";
import { GET, JSONAPIProvider, POST } from "shelving/api";
import { ResponseError } from "shelving/error";
import { DATA, STRING } from "shelving/schema";

describe("JSONAPIProvider", () => {
	test("createRequest() serializes POST payloads as JSON bodies", async () => {
		const provider = new JSONAPIProvider({ url: "https://api.example.com/" });
		const endpoint = POST("/items", DATA({ name: STRING }), STRING);
		const request = provider.createRequest(endpoint, { name: "abc" });

		expect(request.headers.get("Content-Type")).toBe("application/json");
		expect(await request.text()).toBe('{"name":"abc"}');
	});

	test("fetch() parses JSON responses even without a JSON content type", async () => {
		const originalFetch = globalThis.fetch;
		try {
			// @ts-expect-error Testing replacement.
			globalThis.fetch = async () => new Response('{"value":"ok"}', { status: 200, headers: { "Content-Type": "text/plain" } });

			const provider = new JSONAPIProvider({ url: "https://api.example.com/" });
			const endpoint = GET("/echo", DATA({ id: STRING }), DATA({ value: STRING }));

			expect(await provider.call(endpoint, { id: "1" })).toEqual({ value: "ok" });
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test("fetch() throws ResponseError for non-ok responses using a JSON message", async () => {
		const originalFetch = globalThis.fetch;
		try {
			// @ts-expect-error Testing replacement.
			globalThis.fetch = async () => new Response('{"message":"Teapot"}', { status: 418, headers: { "Content-Type": "text/plain" } });

			const provider = new JSONAPIProvider({ url: "https://api.example.com/" });
			const endpoint = GET("/echo", DATA({ id: STRING }), STRING);

			await expect(provider.call(endpoint, { id: "1" })).rejects.toMatchObject({ message: "Teapot", code: 418 });
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test('fetch() throws ResponseError with "Unknown server error" for a server error with an HTML body', async () => {
		const originalFetch = globalThis.fetch;
		try {
			// @ts-expect-error Testing replacement.
			globalThis.fetch = async () => new Response("<html>Bad gateway</html>", { status: 502, headers: { "Content-Type": "text/html" } });

			const provider = new JSONAPIProvider({ url: "https://api.example.com/" });
			const endpoint = GET("/echo", DATA({ id: STRING }), STRING);

			await expect(provider.call(endpoint, { id: "1" })).rejects.toMatchObject({ message: "Unknown server error", code: 502 });
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test("fetch() throws ResponseError with the standard message for a client error whose body is not JSON", async () => {
		const originalFetch = globalThis.fetch;
		try {
			// @ts-expect-error Testing replacement.
			globalThis.fetch = async () => new Response("<html>Not found</html>", { status: 404, headers: { "Content-Type": "text/html" } });

			const provider = new JSONAPIProvider({ url: "https://api.example.com/" });
			const endpoint = GET("/echo", DATA({ id: STRING }), STRING);

			await expect(provider.call(endpoint, { id: "1" })).rejects.toMatchObject({ message: "Not found", code: 404 });
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test("fetch() throws ResponseError for invalid JSON", async () => {
		const originalFetch = globalThis.fetch;
		try {
			// @ts-expect-error Testing replacement.
			globalThis.fetch = async () => new Response("not json", { status: 200, headers: { "Content-Type": "text/plain" } });

			const provider = new JSONAPIProvider({ url: "https://api.example.com/" });
			const endpoint = GET("/echo", DATA({ id: STRING }), STRING);

			await expect(provider.call(endpoint, { id: "1" })).rejects.toBeInstanceOf(ResponseError);
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test("fetch() throws ResponseError with a plain text message for a client error", async () => {
		const originalFetch = globalThis.fetch;
		try {
			// @ts-expect-error Testing replacement.
			globalThis.fetch = async () =>
				new Response("Must be 12 characters or fewer", { status: 422, headers: { "Content-Type": "text/plain" } });

			const provider = new JSONAPIProvider({ url: "https://api.example.com/" });
			const endpoint = GET("/echo", DATA({ id: STRING }), STRING);

			await expect(provider.call(endpoint, { id: "1" })).rejects.toMatchObject({ message: "Must be 12 characters or fewer", code: 422 });
		} finally {
			globalThis.fetch = originalFetch;
		}
	});
});
