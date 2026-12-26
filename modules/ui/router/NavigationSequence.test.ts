import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { type NavigationEvent, NavigationSequence } from "shelving/ui";

/** Records the last event, so tests can read its direction straight away. */
class TestSequence extends NavigationSequence {
	last: NavigationEvent | undefined;
	override resolve(event: NavigationEvent): void {
		this.last = event;
		super.resolve(event);
	}
}

// A small fake of the browser Navigation API and `window.history`, enough for `NavigationSequence`.

type Listener = (e: Record<string, unknown>) => void;

class FakeEntry {
	readonly url: string;
	readonly key: string;
	readonly index: number;
	state: unknown;
	constructor(url: string, key: string, index: number, state: unknown) {
		this.url = url;
		this.key = key;
		this.index = index;
		this.state = state;
	}
	getState(): unknown {
		return this.state;
	}
}

class FakeNavigation {
	list: FakeEntry[] = [];
	index = 0;
	count = 0;
	readonly listeners = new Map<string, Set<Listener>>();
	constructor(url: string) {
		this.list = [new FakeEntry(url, "k0", 0, undefined)];
	}
	entries(): FakeEntry[] {
		return this.list;
	}
	get currentEntry(): FakeEntry {
		return this.list[this.index] as FakeEntry;
	}
	updateCurrentEntry({ state }: { state: unknown }): void {
		if (!this.currentEntry) throw new DOMException("The object is in an invalid state.", "InvalidStateError");
		this.currentEntry.state = state;
	}
	addEventListener(type: string, listener: Listener): void {
		this.listeners.set(type, (this.listeners.get(type) ?? new Set()).add(listener));
	}
	removeEventListener(type: string, listener: Listener): void {
		this.listeners.get(type)?.delete(listener);
	}
	fire(type: string, e: Record<string, unknown>): void {
		for (const l of this.listeners.get(type) ?? []) l(e);
	}
	/** Go back to an entry that the browser has but the API does not know: Safari then has no `currentEntry`, and fires only `popstate`. */
	lose(url: string): void {
		this.index = -1;
		fakeWindow.location.href = url;
		for (const l of popListeners) l();
	}
	push(url: string): void {
		const from = this.currentEntry;
		// Safari changes the URL but not the API's entries after it has lost the current one.
		if (!from) return;
		this.fire("navigate", { info: undefined, hasUAVisualTransition: false });
		this.index++;
		this.list = [...this.list.slice(0, this.index), new FakeEntry(new URL(url, from.url).href, `k${++this.count}`, this.index, undefined)];
		this.fire("currententrychange", { navigationType: "push", from });
	}
	replace(url: string): void {
		const from = this.currentEntry;
		if (!from) return;
		this.list[this.index] = new FakeEntry(new URL(url, from.url).href, from.key, this.index, undefined);
		this.fire("currententrychange", { navigationType: "replace", from });
	}
	traverseTo(key: string, { info }: { info?: unknown } = {}): { finished: Promise<void> } {
		const from = this.currentEntry;
		this.fire("navigate", { info, hasUAVisualTransition: false });
		this.index = this.list.findIndex(e => e.key === key);
		this.fire("currententrychange", { navigationType: "traverse", from });
		return { finished: Promise.resolve() };
	}
	go(delta: number): void {
		const target = this.list[this.index + delta];
		if (target) this.traverseTo(target.key);
	}
}

const ORIGIN = "https://app.test";
const STACKS = ["/home", "/discover", "/profile"] as const;
const globals = globalThis as { navigation?: unknown; window?: unknown };
let fake: FakeNavigation;
let fakeWindow: { location: { href: string } };
const popListeners = new Set<() => void>();

/** Open the app at `path`, in `stack` (by default the stack whose root is `path`, else `/`). */
function setup(path = "/home", stack: string | null = (STACKS as readonly string[]).includes(path) ? path : null): TestSequence {
	fake = new FakeNavigation(`${ORIGIN}${path}`);
	globals.navigation = fake;
	popListeners.clear();
	fakeWindow = { location: { href: `${ORIGIN}${path}` } };
	globals.window = {
		location: fakeWindow.location,
		history: {
			pushState: (_s: unknown, _t: string, url: string) => fake.push(url),
			replaceState: (_s: unknown, _t: string, url: string) => fake.replace(url),
		},
		addEventListener: (type: string, listener: () => void) => void (type === "popstate" && popListeners.add(listener)),
		removeEventListener: (_type: string, listener: () => void) => void popListeners.delete(listener),
	};
	const nav = new TestSequence(`${ORIGIN}${path}`, `${ORIGIN}/`, stack as `/${string}` | null, undefined, ...STACKS);
	nav.listen();
	return nav;
}

function getEntries(): string[] {
	return fake.list.map(e => {
		const s = e.state as { stack: string | null; ordinal: number } | undefined;
		return `${new URL(e.url).pathname}${s ? ` ${s.stack}@${s.ordinal}` : ""}`;
	});
}

beforeEach(() => {
	delete globals.navigation;
	delete globals.window;
});

afterEach(() => {
	delete globals.navigation;
	delete globals.window;
});

describe("NavigationSequence", () => {
	test("has no history without the Navigation API", () => {
		const nav = new TestSequence(`${ORIGIN}/home`, `${ORIGIN}/`, "/home", undefined, ...STACKS);
		expect(nav.stack).toBe("/home");
		expect(nav.history("/home")).toEqual([]);
		expect(nav.current().ordinal).toBe(undefined);
	});

	test("floats every page with no stacks", () => {
		expect(new TestSequence(`${ORIGIN}/home`, `${ORIGIN}/`).stack).toBe(null);
		fake = new FakeNavigation(`${ORIGIN}/a/b`);
		globals.navigation = fake;
		globals.window = { location: { href: `${ORIGIN}/a/b` } };
		const nav = new TestSequence(`${ORIGIN}/a/b`, `${ORIGIN}/`);
		expect(nav.stack).toBe(null);
		expect(nav.history()).toEqual(["/a/b"]);
	});

	test("keeps the starting stack without the Navigation API", () => {
		globals.window = {
			location: { href: `${ORIGIN}/home` },
			history: { pushState: () => undefined, replaceState: () => undefined },
		};
		const nav = new TestSequence(`${ORIGIN}/home`, `${ORIGIN}/`, "/home", undefined, ...STACKS);
		nav.forward("/profile/settings");
		nav.back("/discover");
		expect(nav.stack).toBe("/home");
	});

	test("opens in the starting stack", () => {
		const nav = setup("/profile/settings", "/profile");
		expect(nav.stack).toBe("/profile");
		expect(getEntries()).toEqual(["/profile/settings /profile@1"]);
	});

	test("opens a stack root at ordinal 0", () => {
		setup("/profile", "/profile");
		expect(getEntries()).toEqual(["/profile /profile@0"]);
	});

	test("keeps the stack root below a deep page the app opens at", () => {
		const nav = setup("/discover/fitness", "/discover");
		expect(nav.history()).toEqual(["/discover", "/discover/fitness"]);
		expect(nav.history().at(-2)).toBe("/discover");
		nav.back("/discover");
		expect(getEntries()).toEqual(["/discover/fitness /discover@1", "/discover /discover@0"]);
		expect(nav.history()).toEqual(["/discover"]);
	});

	test("keeps the root below a deep page in a single-stack app", () => {
		fake = new FakeNavigation(`${ORIGIN}/a/b`);
		globals.navigation = fake;
		globals.window = { location: { href: `${ORIGIN}/a/b` } };
		const nav = new TestSequence(`${ORIGIN}/a/b`, `${ORIGIN}/`, "/", undefined, "/");
		expect(nav.history()).toEqual(["/", "/a/b"]);
	});

	test("treats / as a normal stack when it is listed", () => {
		fake = new FakeNavigation(`${ORIGIN}/post/1`);
		globals.navigation = fake;
		globals.window = { location: { href: `${ORIGIN}/post/1` } };
		const nav = new TestSequence(`${ORIGIN}/post/1`, `${ORIGIN}/`, null, undefined, "/", "/discover");
		expect(nav.stack).toBe(null);
		expect(nav.history("/")).toEqual([]);
	});

	test("opens a stack root as floating with no starting stack", () => {
		const nav = setup("/profile", null);
		expect(nav.stack).toBe(null);
		expect(getEntries()).toEqual(["/profile null@0"]);
	});

	test("floats a starting stack that is not listed", () => {
		const nav = setup("/other/1", "/other");
		expect(nav.stack).toBe(null);
	});

	test("keeps the saved stack after a reload", () => {
		fake = new FakeNavigation(`${ORIGIN}/home/post/1`);
		(fake.list[0] as FakeEntry).state = { stack: "/home", ordinal: 1 };
		globals.navigation = fake;
		globals.window = { location: { href: `${ORIGIN}/home/post/1` } };
		const nav = new TestSequence(`${ORIGIN}/home/post/1`, `${ORIGIN}/`, "/profile", undefined, ...STACKS);
		expect(nav.stack).toBe("/home");
	});

	// The scenarios from the log-out leak (Trajectory "Clear old account state on log out"). Each test is one scenario.
	describe("session and expiry scenarios", () => {
		const HOURS = 60 * 60 * 1000;

		/** Open a new sequence on the same history, as an app does when it mounts again (a session change) or reloads. */
		function mount(scope: string | undefined): TestSequence {
			const nav = new TestSequence(fake.currentEntry.url, `${ORIGIN}/`, "/home", scope, ...STACKS);
			nav.listen();
			return nav;
		}

		/** Ada searches Discover for "secret", then goes back to Home (where a log out lands). */
		function adaSearches(): TestSequence {
			setup("/home");
			const ada = mount("ada");
			ada.forward("/discover", "/discover");
			ada.forward("/discover?q=secret");
			ada.forward("/home", "/home");
			return ada;
		}

		/** Make every history entry look as if it was last on screen `ago` ms ago. */
		function age(ago: number): void {
			for (const entry of fake.list) entry.state = { ...(entry.state as object), time: Date.now() - ago };
		}

		test("saves the scope and the time on each entry", () => {
			adaSearches();
			for (const entry of fake.list) expect(entry.state).toMatchObject({ scope: "ada", time: expect.any(Number) });
		});

		test("log out, then tap Discover: it opens at its root", () => {
			adaSearches();
			const out = mount("signed-out");
			expect(out.history("/discover")).toEqual([]);
			out.forward("/discover", "/discover");
			expect(fake.currentEntry.url).toBe(`${ORIGIN}/discover`);
		});

		test("log in as another account: no tab opens the old account's pages", () => {
			adaSearches();
			const bob = mount("bob");
			for (const stack of STACKS) expect(bob.history(stack).some(path => path.includes("secret"))).toBe(false);
			expect(bob.current()).toMatchObject({ stack: "/home", ordinal: 0 });
		});

		test("same person logs in again within the hour: their tabs come back", () => {
			adaSearches();
			mount("signed-out");
			fake.push(`${ORIGIN}/home`); // The log-in page sends them home.
			const again = mount("ada");
			expect(again.history("/discover")).toEqual(["/discover", "/discover?q=secret"]);
		});

		test("reload, or iOS drops the page, within the hour: the tabs stay", () => {
			adaSearches();
			age(30 * 60 * 1000);
			expect(mount("ada").history("/discover")).toEqual(["/discover", "/discover?q=secret"]);
		});

		test("back after 5 days: the page stays, and each other tab opens at its root", () => {
			adaSearches();
			age(5 * 24 * HOURS);
			const later = mount("ada");
			expect(later.current()).toMatchObject({ stack: "/home", ordinal: 0 });
			expect(later.history("/discover")).toEqual([]);
		});

		test("hidden for over an hour, then shown with no reload: each other tab opens at its root", () => {
			setup("/home");
			const listeners = new Map<string, () => void>();
			const doc = { visibilityState: "visible" };
			(globals.window as { addEventListener: unknown }).addEventListener = (type: string, listener: () => void) =>
				listeners.set(type, listener);
			const ada = mount("ada");
			ada.forward("/discover", "/discover");
			ada.forward("/discover?q=secret");
			ada.forward("/home", "/home");
			// Only now, so the moves above do not look for an on-screen keyboard in the fake document.
			(globalThis as { document?: unknown }).document = doc;
			try {
				doc.visibilityState = "hidden";
				listeners.get("visibilitychange")?.();
				ada.expires = -1; // Any time away is too long.
				doc.visibilityState = "visible";
				listeners.get("visibilitychange")?.();
				expect(ada.history("/discover")).toEqual([]);
				expect(ada.history("/home")).toEqual(["/home"]);
			} finally {
				delete (globalThis as { document?: unknown }).document;
			}
		});

		test("hidden for a short time: the tabs stay", () => {
			setup("/home");
			const listeners = new Map<string, () => void>();
			const doc = { visibilityState: "visible" };
			(globals.window as { addEventListener: unknown }).addEventListener = (type: string, listener: () => void) =>
				listeners.set(type, listener);
			const ada = mount("ada");
			ada.forward("/discover", "/discover");
			ada.forward("/discover?q=mine");
			ada.forward("/home", "/home");
			(globalThis as { document?: unknown }).document = doc;
			try {
				doc.visibilityState = "hidden";
				listeners.get("visibilitychange")?.();
				doc.visibilityState = "visible";
				listeners.get("visibilitychange")?.();
				expect(ada.history("/discover")).toEqual(["/discover", "/discover?q=mine"]);
			} finally {
				delete (globalThis as { document?: unknown }).document;
			}
		});

		test("log out in another browser tab, then reload this one: every tab starts again", () => {
			adaSearches();
			// The reload reads the new session from storage, so the app mounts with the signed-out scope.
			const reloaded = mount("signed-out");
			expect(reloaded.history("/discover")).toEqual([]);
		});

		test("browser back to an old account's page: it opens as a blank page, with no old stack", () => {
			adaSearches();
			const bob = mount("bob");
			fake.go(-1); // The browser back button, to Ada's search.
			expect(fake.currentEntry.url).toBe(`${ORIGIN}/discover?q=secret`);
			expect(bob.stack).toBe("/home");
			expect(bob.history("/discover")).toEqual([]);
		});

		test("app back button or swipe-back: it stays in the current stacks and stops at the tab's root", () => {
			adaSearches();
			const bob = mount("bob");
			bob.forward("/discover", "/discover");
			bob.forward("/discover/hiking");
			bob.back("/discover");
			expect(fake.currentEntry.url).toBe(`${ORIGIN}/discover`);
			expect(bob.history("/discover")).toEqual(["/discover"]);
		});

		test("no scope ignores entries that have one", () => {
			adaSearches();
			expect(mount(undefined).history("/discover")).toEqual([]);
		});
	});

	describe("floating pages", () => {
		test("open any other page in the floating stack", () => {
			const nav = setup("/profile/settings");
			expect(nav.stack).toBe(null);
			expect(getEntries()).toEqual(["/profile/settings null@0"]);
		});

		test("push links deeper in the floating stack", () => {
			const nav = setup("/login");
			nav.forward("/login/reset");
			expect(nav.stack).toBe(null);
			expect(nav.history()).toEqual(["/login", "/login/reset"]);
		});

		test("stay floating when a link or a replace goes to a stack root", () => {
			const nav = setup("/login");
			nav.forward("/home");
			expect(getEntries().at(-1)).toBe("/home null@1");
			nav.replace("/profile");
			expect(getEntries().at(-1)).toBe("/profile null@1");
			expect(nav.stack).toBe(null);
		});

		test("move back into the floating stack when forward names it", () => {
			const nav = setup("/home");
			nav.forward("/login", null);
			expect(nav.stack).toBe(null);
			expect(getEntries().at(-1)).toBe("/login null@0");
		});

		test("move into a stack when forward names it", () => {
			const nav = setup("/login");
			nav.forward("/home", "/home");
			expect(nav.stack).toBe("/home");
			expect(getEntries().at(-1)).toBe("/home /home@0");
		});

		test("move into a stack when a replace names it", () => {
			const nav = setup("/login");
			nav.replace("/home", "/home");
			expect(nav.stack).toBe("/home");
			expect(getEntries()).toEqual(["/home /home@0"]);
		});

		test("move onto the top of a stack when a replace names it", () => {
			const nav = setup("/home");
			nav.forward("/home/post/1");
			nav.forward("/login", null);
			nav.replace("/home/post/2", "/home");
			expect(getEntries().at(-1)).toBe("/home/post/2 /home@2");
			expect(nav.history("/home")).toEqual(["/home", "/home/post/1", "/home/post/2"]);
		});

		test("redirect to a new page in place of the current one, sliding forward", () => {
			const nav = setup("/home");
			nav.forward("/home/new");
			nav.redirect("/home/post/1");
			expect(nav.last?.direction).toBe("forward");
			expect(nav.last?.redirects).toBe(1);
			expect(getEntries()).toEqual(["/home /home@0", "/home/post/1 /home@1"]);
			expect(nav.history("/home")).toEqual(["/home", "/home/post/1"]);
		});

		test("move into a stack when back names it", () => {
			const nav = setup("/home/post/1");
			nav.back("/home", "/home");
			expect(nav.stack).toBe("/home");
			expect(getEntries().at(-1)).toBe("/home /home@0");
		});

		test("have no parent", () => {
			const nav = setup("/home/post/1");
			expect(nav.history().at(-2)).toBe(undefined);
		});
	});

	describe("forward()", () => {
		test("keeps the root below the first page of an empty stack", () => {
			const nav = setup("/login");
			nav.forward("/discover/fitness", "/discover");
			expect(getEntries().at(-1)).toBe("/discover/fitness /discover@1");
			expect(nav.history("/discover")).toEqual(["/discover", "/discover/fitness"]);
		});

		test("pushes one level deeper in the current stack", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.forward("/home/post/1/comments");
			expect(nav.history("/home")).toEqual(["/home", "/home/post/1", "/home/post/1/comments"]);
			expect(nav.last?.direction ?? null).toBe("forward");
		});

		test("pushes onto the current stack wherever the link points", () => {
			const nav = setup();
			nav.forward("/profile/settings");
			expect(nav.stack).toBe("/home");
			expect(nav.history("/home")).toEqual(["/home", "/profile/settings"]);
		});

		test("switches stack at the same ordinal and slides by tab order", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.forward("/profile", "/profile");
			expect(nav.last?.direction ?? null).toBe("forward");
			nav.forward("/home/post/1", "/home");
			expect(nav.last?.direction ?? null).toBe("back");
			expect(nav.stack).toBe("/home");
			expect(getEntries().at(-1)).toBe("/home/post/1 /home@1");
			expect(nav.history("/home")).toEqual(["/home", "/home/post/1"]);
			expect(nav.history("/profile")).toEqual(["/profile"]);
		});

		test("replaces when the URL is the current one", () => {
			const nav = setup();
			nav.forward("/home");
			expect(fake.list.length).toBe(1);
			expect(nav.last?.direction ?? null).toBe(null);
		});
	});

	describe("back()", () => {
		test("goes back in the browser history when the page is the previous entry", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.back("/home");
			expect(fake.index).toBe(0);
			expect(fake.list.length).toBe(2);
			expect(nav.last?.direction ?? null).toBe("back");
			expect(nav.history("/home")).toEqual(["/home"]);
		});

		test("falls back to history.back() when traverseTo() throws", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			const win = globals.window as { history: { back?: () => void } };
			const traverse = fake.traverseTo.bind(fake);
			win.history.back = () => void traverse(fake.list[fake.index - 1]?.key ?? "");
			fake.traverseTo = () => {
				throw new Error("Invalid state");
			};
			nav.back("/home");
			expect(fake.index).toBe(0);
			expect(nav.history("/home")).toEqual(["/home"]);
		});

		test("falls back to history.back() when traverseTo() rejects", async () => {
			const nav = setup();
			nav.forward("/home/post/1");
			let backs = 0;
			const win = globals.window as { history: { back?: () => void } };
			win.history.back = () => void backs++;
			const fail = Object.assign(new Error("Invalid state"), { name: "SecurityError" });
			fake.traverseTo = () => ({ committed: Promise.reject(fail), finished: Promise.reject(fail) }) as never;
			nav.back("/home");
			await Promise.resolve();
			await Promise.resolve();
			expect(backs).toBe(1);
		});

		test("does not fall back when a newer navigation stops the traverse", async () => {
			const nav = setup();
			nav.forward("/home/post/1");
			let backs = 0;
			const win = globals.window as { history: { back?: () => void } };
			win.history.back = () => void backs++;
			const abort = Object.assign(new Error("Stopped"), { name: "AbortError" });
			fake.traverseTo = () => ({ committed: Promise.reject(abort), finished: Promise.reject(abort) }) as never;
			nav.back("/home");
			await Promise.resolve();
			await Promise.resolve();
			expect(backs).toBe(0);
		});

		test("pushes the page again when other stacks are in between", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.forward("/profile", "/profile");
			nav.forward("/profile/settings");
			nav.forward("/home/post/1", "/home");
			nav.back("/home");
			expect(getEntries().at(-1)).toBe("/home /home@0");
			expect(nav.history("/home")).toEqual(["/home"]);
			expect(nav.history("/profile")).toEqual(["/profile", "/profile/settings"]);
		});

		test("goes back to the root of another stack when it is named", () => {
			const nav = setup("/profile");
			nav.forward("/profile/settings");
			nav.forward("/discover", "/discover");
			nav.back("/profile", "/profile");
			expect(getEntries().at(-1)).toBe("/profile /profile@0");
			expect(nav.history("/profile")).toEqual(["/profile"]);
		});
	});

	describe("replace()", () => {
		test("keeps the stack and ordinal", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.replace("/home/post/1/info");
			expect(getEntries().at(-1)).toBe("/home/post/1/info /home@1");
			expect(nav.last?.direction ?? null).toBe(null);
		});

		test("puts the state back after another script replaces the entry", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			fake.replace(`${ORIGIN}/home/post/1?x=1`);
			expect(getEntries().at(-1)).toBe("/home/post/1 /home@1");
			expect(nav.url.href).toBe(`${ORIGIN}/home/post/1?x=1`);
		});
	});

	describe("history()", () => {
		test("allows the same page twice in one stack", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.forward("/home/user/ada");
			nav.forward("/home/post/1");
			expect(nav.history("/home")).toEqual(["/home", "/home/post/1", "/home/user/ada", "/home/post/1"]);
		});

		test("starts with the root when its entry is gone", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			fake.list = fake.list.slice(1).map((e, i) => new FakeEntry(e.url, e.key, i, e.state));
			fake.index = 0;
			expect(nav.history("/home")).toEqual(["/home", "/home/post/1"]);
		});

		test("ignores entries with no state", () => {
			fake = new FakeNavigation(`${ORIGIN}/landing`);
			const nav = setup();
			fake.list = [
				new FakeEntry(`${ORIGIN}/landing`, "x", 0, undefined),
				...fake.list.map((e, i) => new FakeEntry(e.url, e.key, i + 1, e.state)),
			];
			fake.index = 1;
			expect(nav.history("/home")).toEqual(["/home"]);
		});

		test("returns the current stack with no stack", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.forward("/profile", "/profile");
			expect(nav.history()).toEqual(["/profile"]);
		});

		test("keeps the query", () => {
			const nav = setup();
			nav.forward("/home/search?q=birds");
			expect(nav.history("/home")).toEqual(["/home", "/home/search?q=birds"]);
		});
	});

	describe("browser back and forward", () => {
		test("slides by ordinal in a stack and by tab order across stacks", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.forward("/profile", "/profile");
			fake.go(-1);
			expect(nav.last?.direction ?? null).toBe("back");
			expect(nav.stack).toBe("/home");
			fake.go(-1);
			expect(nav.last?.direction ?? null).toBe("back");
			expect(nav.url.pathname).toBe("/home");
			fake.go(1);
			expect(nav.last?.direction ?? null).toBe("forward");
		});

		test("slides forward when undoing a pushed back", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.forward("/profile", "/profile");
			nav.forward("/home/post/1", "/home");
			nav.back("/home");
			fake.go(-1);
			expect(nav.last?.direction ?? null).toBe("forward");
		});
	});

	describe("when the browser loses its current entry", () => {
		test("shows the page the browser went back to", () => {
			const nav = setup("/discover");
			nav.forward("/discover/new");
			fake.lose(`${ORIGIN}/discover`);
			expect(nav.url.pathname).toBe("/discover");
			expect(nav.last).toEqual({ url: nav.url, stack: "/discover", ordinal: undefined, direction: undefined, redirects: 0 });
		});

		test("still moves to other pages", () => {
			const nav = setup("/discover");
			nav.forward("/discover/new");
			fake.lose(`${ORIGIN}/discover`);
			nav.forward("/home");
			expect(nav.last?.url.pathname).toBe("/home");
			nav.back("/profile");
			expect(nav.last?.url.pathname).toBe("/profile");
			nav.replace("/profile/edit");
			expect(nav.last?.url.pathname).toBe("/profile/edit");
			nav.redirect("/home/post/1");
			expect(nav.last?.url.pathname).toBe("/home/post/1");
		});

		test("selects the stack whose root it opens", () => {
			const nav = setup("/discover");
			fake.lose(`${ORIGIN}/discover/new`);
			expect(nav.stack).toBe("/discover");
			nav.forward("/home");
			expect(nav.stack).toBe("/home");
			nav.forward("/home/post/1");
			expect(nav.stack).toBe("/home");
		});

		test("ignores `popstate` while the browser has a current entry", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			const { last } = nav;
			for (const l of popListeners) l();
			expect(nav.last).toBe(last);
		});
	});

	test("path is the current path relative to the root", () => {
		const nav = setup("/home");
		nav.forward("/home/post/1?x=1");
		expect(nav.path).toBe("/home/post/1");
	});

	test("current() has the stack and ordinal of the history entry", () => {
		const nav = setup();
		nav.forward("/home/post/1");
		nav.forward("/profile", "/profile");
		nav.forward("/home/post/1", "/home");
		expect(nav.current()).toEqual({ url: nav.url, stack: "/home", ordinal: 1, redirects: 0 });
		expect(nav.history().at(-2)).toBe("/home");
	});

	test("each change publishes one event", async () => {
		const nav = setup();
		const next = nav.next();
		nav.forward("/home/post/1");
		const { value } = await next;
		expect(value).toEqual({ url: nav.url, stack: "/home", ordinal: 1, direction: "forward", redirects: 0 });
	});

	test("publish() resolves when committed() is called", async () => {
		const nav = setup();
		let done = false;
		const promise = nav.publish({ ...nav.current(), direction: "back" }).then(() => {
			done = true;
		});
		await Promise.resolve();
		expect(done).toBe(false);
		nav.committed();
		await promise;
		expect(done).toBe(true);
	});
});
