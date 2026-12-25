import { describe, expect, test } from "bun:test";
import { DATA, REQUIRED_STRING } from "shelving/schema";
import { callNotifiedForm, FormStore } from "shelving/ui";

const SCHEMA = DATA({ name: REQUIRED_STRING });
const ERROR = new Error("Failed");

/** The notices need only an element to dispatch events on. */
const FORM = new EventTarget() as HTMLFormElement;

describe("submit()", () => {
	test("returns true with no callback", () => {
		expect(new FormStore(SCHEMA, { name: "a" }).submit()).toBe(true);
	});

	test("validates with no callback", () => {
		const store = new FormStore(SCHEMA, { name: "" });
		expect(store.submit()).toBe(false);
		expect(store.messages.value).toEqual({ name: "Required" });
	});

	test("returns false and does not run the callback when the value is invalid", () => {
		const store = new FormStore(SCHEMA, { name: "" });
		expect(store.submit(() => expect.unreachable())).toBe(false);
		expect(store.messages.value).toEqual({ name: "Required" });
	});

	test("returns true when the callback returns nothing", async () => {
		const store = new FormStore(SCHEMA, { name: "a" });
		expect(store.submit(() => {})).toBe(true);
		expect(await store.submit(async () => {})).toBe(true);
	});

	test("returns false when the callback returns false", async () => {
		const store = new FormStore(SCHEMA, { name: "a" });
		expect(store.submit(() => false)).toBe(false);
		expect(await store.submit(async () => false)).toBe(false);
	});

	test("returns false and stores the reason when the callback throws", async () => {
		const store = new FormStore(SCHEMA, { name: "a" });
		expect(
			store.submit(() => {
				throw "name: Already in use";
			}),
		).toBe(false);
		expect(store.messages.value).toEqual({ name: "Already in use" });
		expect(await store.submit(() => Promise.reject(ERROR))).toBe(false);
		expect(store.reason).toBe(ERROR);
	});

	test("is busy only while an async callback runs", async () => {
		const store = new FormStore(SCHEMA, { name: "a" });
		const pending = store.submit(async () => {});
		expect(store.busy.value).toBe(true);
		await pending;
		expect(store.busy.value).toBe(false);
	});
});

describe("submit() with callNotifiedForm()", () => {
	const refuse = (thrown: unknown) => () => {
		throw thrown;
	};
	const refuseAsync = (thrown: unknown) => () => Promise.reject(thrown);

	test("returns false and keeps the message when the form throws a string", async () => {
		for (const callback of [refuse("name: Already in use"), refuseAsync("name: Already in use")]) {
			const store = new FormStore(SCHEMA, { name: "a" });
			expect(await store.submit(callNotifiedForm, store, FORM, callback)).toBe(false);
			expect(store.messages.value).toEqual({ name: "Already in use" });
		}
	});

	test("returns false and keeps the reason when the form throws an error", async () => {
		for (const callback of [refuse(ERROR), refuseAsync(ERROR)]) {
			const store = new FormStore(SCHEMA, { name: "a" });
			expect(await store.submit(callNotifiedForm, store, FORM, callback)).toBe(false);
			expect(store.reason).toBe(ERROR);
		}
	});

	test("returns true when the form succeeds", async () => {
		const store = new FormStore(SCHEMA, { name: "a" });
		expect(await store.submit(callNotifiedForm, store, FORM, () => {})).toBe(true);
		expect(await store.submit(callNotifiedForm, store, FORM, async () => {})).toBe(true);
	});
});
