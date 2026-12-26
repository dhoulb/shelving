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

// A small fake of `window.history`, enough for `NavigationSequence`.

interface FakeEntry {
	readonly url: string;
	readonly state: unknown;
}

interface FakeState {
	readonly stack: string | null;
	readonly stacks: { readonly [stack: string]: readonly string[] };
	readonly time: number;
}

type Listener = (e: { hasUAVisualTransition?: boolean }) => void;

class FakeHistory {
	list: FakeEntry[] = [];
	index = 0;
	readonly listeners = new Map<string, Set<Listener>>();
	/** Does `back()` move? A browser that has dropped its oldest entries stays where it is. */
	stuck = false;
	/** What each `popstate` event says about its own animation, or `undefined` for a browser that says nothing. */
	animated: boolean | undefined = false;
	constructor(url: string) {
		this.list = [{ url, state: null }];
	}
	get length(): number {
		return this.list.length;
	}
	get entry(): FakeEntry {
		return this.list[this.index] as FakeEntry;
	}
	get state(): unknown {
		return this.entry.state;
	}
	pushState(state: unknown, _title: string, url?: string): void {
		this.list = [...this.list.slice(0, this.index + 1), this._create(state, url, this.entry)];
		this.index++;
	}
	replaceState(state: unknown, _title: string, url?: string): void {
		this.list = this.list.with(this.index, this._create(state, url, this.entry));
	}
	private _create(state: unknown, url: string | undefined, { url: base }: FakeEntry): FakeEntry {
		return { url: new URL(url ?? base, base).href, state: structuredClone(state) };
	}
	back(): void {
		if (!this.stuck) this.go(-1);
	}
	/** Move at once, unlike a real browser. */
	go(delta: number): void {
		if (!this.list[this.index + delta]) return;
		this.index += delta;
		this.fire("popstate", this.animated === undefined ? {} : { hasUAVisualTransition: this.animated });
	}
	fire(type: string, e: { hasUAVisualTransition?: boolean } = {}): void {
		for (const l of this.listeners.get(type) ?? []) l(e);
	}
	/** Reload the page: nothing is left in memory, and the history stays. */
	reload(): void {
		this.listeners.clear();
	}
}

const ORIGIN = "https://app.test";
const STACKS = ["/home", "/discover", "/profile"] as const;
const globals = globalThis as { window?: unknown };
let fake: FakeHistory;

/** Make a fake browser that is open at `path`. */
function open(path: string): void {
	fake = new FakeHistory(`${ORIGIN}${path}`);
	const { listeners } = fake;
	globals.window = {
		location: {
			get href() {
				return fake.entry.url;
			},
		},
		history: fake,
		addEventListener: (type: string, listener: Listener) => void listeners.set(type, (listeners.get(type) ?? new Set()).add(listener)),
		removeEventListener: (type: string, listener: Listener) => void listeners.get(type)?.delete(listener),
	};
}

/** Start a sequence on the fake browser as it is now, as an app does when it opens, reloads or mounts again. */
function mount(scope?: string | undefined, stack: string | null = null): TestSequence {
	const nav = new TestSequence(fake.entry.url, `${ORIGIN}/`, stack as `/${string}` | null, scope, ...STACKS);
	nav.listen();
	return nav;
}

/** Open the app at `path`, in `stack` (by default the stack whose root is `path`, else floating). */
function setup(path = "/home", stack: string | null = (STACKS as readonly string[]).includes(path) ? path : null): TestSequence {
	open(path);
	return mount(undefined, stack);
}

/** Drop the page and load it again. The stacks come from the history only. */
function reload(scope?: string | undefined): TestSequence {
	fake.reload();
	return mount(scope);
}

/** Wait for a move that the browser made: it is published after the `popstate` event. */
function settle(): Promise<void> {
	return new Promise(resolve => setTimeout(resolve));
}

function getEntries(): string[] {
	return fake.list.map(({ url, state }) => {
		const s = state as FakeState | null;
		return `${new URL(url).pathname}${s ? ` ${s.stack}@${(s.stacks[s.stack ?? ""]?.length ?? 0) - 1}` : ""}`;
	});
}

beforeEach(() => {
	delete globals.window;
});

afterEach(() => {
	delete globals.window;
});

// Each test is `test.serial()`, because they share the fake `window`.
describe("NavigationSequence", () => {
	test.serial("has no history in a server render", () => {
		const nav = new TestSequence(`${ORIGIN}/home`, `${ORIGIN}/`, "/home", undefined, ...STACKS);
		expect(nav.stack).toBe("/home");
		expect(nav.history("/home")).toEqual([]);
		expect(nav.current().ordinal).toBe(undefined);
	});

	test.serial("floats every page with no stacks", () => {
		expect(new TestSequence(`${ORIGIN}/home`, `${ORIGIN}/`).stack).toBe(null);
		open("/a/b");
		const nav = new TestSequence(`${ORIGIN}/a/b`, `${ORIGIN}/`);
		expect(nav.stack).toBe(null);
		expect(nav.history()).toEqual(["/a/b"]);
	});

	test.serial("opens in the starting stack", () => {
		const nav = setup("/profile/settings", "/profile");
		expect(nav.stack).toBe("/profile");
		expect(getEntries()).toEqual(["/profile/settings /profile@1"]);
	});

	test.serial("opens a stack root at ordinal 0", () => {
		setup("/profile", "/profile");
		expect(getEntries()).toEqual(["/profile /profile@0"]);
	});

	test.serial("keeps the stack root below a deep page the app opens at", () => {
		const nav = setup("/discover/fitness", "/discover");
		expect(nav.history()).toEqual(["/discover", "/discover/fitness"]);
		expect(nav.history().at(-2)).toBe("/discover");
		nav.back("/discover");
		expect(getEntries()).toEqual(["/discover/fitness /discover@1", "/discover /discover@0"]);
		expect(nav.history()).toEqual(["/discover"]);
	});

	test.serial("keeps the root below a deep page in a single-stack app", () => {
		open("/a/b");
		const nav = new TestSequence(`${ORIGIN}/a/b`, `${ORIGIN}/`, "/", undefined, "/");
		expect(nav.history()).toEqual(["/", "/a/b"]);
	});

	test.serial("treats / as a normal stack when it is listed", () => {
		open("/post/1");
		const nav = new TestSequence(`${ORIGIN}/post/1`, `${ORIGIN}/`, null, undefined, "/", "/discover");
		expect(nav.stack).toBe(null);
		expect(nav.history("/")).toEqual([]);
	});

	test.serial("opens a stack root as floating with no starting stack", () => {
		const nav = setup("/profile", null);
		expect(nav.stack).toBe(null);
		expect(getEntries()).toEqual(["/profile null@0"]);
	});

	test.serial("floats a starting stack that is not listed", () => {
		const nav = setup("/other/1", "/other");
		expect(nav.stack).toBe(null);
	});

	describe("after a reload", () => {
		test.serial("keeps every stack", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.forward("/profile", "/profile");
			nav.forward("/profile/settings");
			const later = reload();
			expect(later.current()).toMatchObject({ stack: "/profile", ordinal: 1 });
			expect(later.history()).toEqual(["/profile", "/profile/settings"]);
			expect(later.history("/home")).toEqual(["/home", "/home/post/1"]);
		});

		test.serial("goes back past the reload, again and again", async () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.forward("/home/post/2");
			const later = reload();
			later.forward("/home/post/3");
			for (const path of ["/home/post/2", "/home/post/1", "/home"] as const) {
				later.back(path);
				await settle();
				expect(later.last).toMatchObject({ stack: "/home", direction: "back" });
				expect(later.url.pathname).toBe(path);
			}
			expect(fake.list.length).toBe(4);
			later.forward("/home/post/4");
			expect(later.history()).toEqual(["/home", "/home/post/4"]);
		});

		test.serial("starts a new list at a page that has lost its state, and keeps the other stacks", async () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.forward("/profile", "/profile");
			nav.forward("/profile/settings");
			fake.list = fake.list.map(({ url }) => ({ url, state: null })); // Safari does this when it restores a tab.
			fake.reload();
			const later = mount(undefined, "/profile");
			expect(later.history()).toEqual(["/profile", "/profile/settings"]);
			fake.go(-1);
			await settle();
			expect(later.last).toMatchObject({ stack: "/profile", ordinal: 0, direction: "back" });
			fake.go(-1);
			await settle();
			expect(later.last).toMatchObject({ stack: "/profile", ordinal: 1 });
			expect(later.url.pathname).toBe("/home/post/1");
			fake.go(-1);
			await settle();
			expect(later.last).toMatchObject({ stack: "/home", ordinal: 0, direction: "back" });
			expect(later.history("/profile")).toEqual(["/profile", "/home/post/1"]);
			fake.go(1);
			await settle();
			expect(later.last).toMatchObject({ stack: "/profile", ordinal: 1, direction: "forward" });
		});
	});

	// The scenarios from the log-out leak (Trajectory "Clear old account state on log out"). Each test is one scenario.
	describe("session and expiry scenarios", () => {
		const HOURS = 60 * 60 * 1000;

		/** Ada searches Discover for "secret", then goes back to Home (where a log out lands). */
		function adaSearches(): TestSequence {
			open("/home");
			const ada = mount("ada", "/home");
			ada.forward("/discover", "/discover");
			ada.forward("/discover?q=secret");
			ada.forward("/home", "/home");
			return ada;
		}

		/** Make every history entry look as if it was last on screen `ago` ms ago. */
		function age(ago: number): void {
			fake.list = fake.list.map(({ url, state }) => ({ url, state: { ...(state as object), time: Date.now() - ago } }));
		}

		test.serial("saves the scope and the time on each entry", () => {
			adaSearches();
			for (const entry of fake.list) expect(entry.state).toMatchObject({ scope: "ada", time: expect.any(Number) });
		});

		test.serial("log out, then tap Discover: it opens at its root", () => {
			adaSearches();
			const out = mount("signed-out", "/home");
			expect(out.history("/discover")).toEqual([]);
			out.forward("/discover", "/discover");
			expect(fake.entry.url).toBe(`${ORIGIN}/discover`);
		});

		test.serial("log in as another account: no tab opens the old account's pages", () => {
			adaSearches();
			const bob = mount("bob", "/home");
			for (const stack of STACKS) expect(bob.history(stack).some(path => path.includes("secret"))).toBe(false);
			expect(bob.current()).toMatchObject({ stack: "/home", ordinal: 0 });
		});

		test.serial("same person logs in again: each tab opens at its root", () => {
			adaSearches();
			const out = mount("signed-out", "/home");
			out.forward("/home/welcome");
			const again = mount("ada", "/home");
			expect(again.history("/discover")).toEqual([]);
		});

		test.serial("reload, or iOS drops the page, within the hour: the tabs stay", () => {
			adaSearches();
			age(30 * 60 * 1000);
			expect(mount("ada").history("/discover")).toEqual(["/discover", "/discover?q=secret"]);
		});

		test.serial("back after 5 days: the current tab stays, and each other tab opens at its root", async () => {
			const ada = adaSearches();
			ada.forward("/home/post/1");
			age(5 * 24 * HOURS);
			const later = reload("ada");
			expect(later.current()).toMatchObject({ stack: "/home", ordinal: 1 });
			expect(later.history()).toEqual(["/home", "/home/post/1"]);
			expect(later.history("/discover")).toEqual([]);
			// An older entry still lists the old Discover pages. It does not bring them back.
			later.back("/home");
			await settle();
			expect(later.current()).toMatchObject({ stack: "/home", ordinal: 0 });
			expect(later.history("/discover")).toEqual([]);
			expect(reload("ada").history("/discover")).toEqual([]);
		});

		test.serial("hidden for over an hour, then shown with no reload: each other tab opens at its root", () => {
			const ada = adaSearches();
			const doc = { visibilityState: "visible" };
			// Only now, so the moves above do not look for an on-screen keyboard in the fake document.
			(globalThis as { document?: unknown }).document = doc;
			try {
				doc.visibilityState = "hidden";
				fake.fire("visibilitychange");
				ada.expires = -1; // Any time away is too long.
				doc.visibilityState = "visible";
				fake.fire("visibilitychange");
				expect(ada.history("/discover")).toEqual([]);
				expect(ada.history("/home")).toEqual(["/home"]);
			} finally {
				delete (globalThis as { document?: unknown }).document;
			}
		});

		test.serial("hidden for a short time: the tabs stay", () => {
			const ada = adaSearches();
			const doc = { visibilityState: "visible" };
			(globalThis as { document?: unknown }).document = doc;
			try {
				doc.visibilityState = "hidden";
				fake.fire("visibilitychange");
				doc.visibilityState = "visible";
				fake.fire("visibilitychange");
				expect(ada.history("/discover")).toEqual(["/discover", "/discover?q=secret"]);
			} finally {
				delete (globalThis as { document?: unknown }).document;
			}
		});

		test.serial("log out in another browser tab, then reload this one: every tab starts again", () => {
			adaSearches();
			// The reload reads the new session from storage, so the app mounts with the signed-out scope.
			const reloaded = reload("signed-out");
			expect(reloaded.history("/discover")).toEqual([]);
		});

		test.serial("browser back to an old account's page: it opens as a blank page, with no old stack", () => {
			adaSearches();
			const bob = mount("bob", "/home");
			fake.go(-1); // The browser back button, to Ada's search.
			expect(fake.entry.url).toBe(`${ORIGIN}/discover?q=secret`);
			expect(bob.stack).toBe("/home");
			expect(bob.history("/discover")).toEqual([]);
		});

		test.serial("browser back to an entry from another scope keeps the current stacks", () => {
			adaSearches();
			const bob = mount("bob", "/home");
			bob.forward("/profile", "/profile");
			bob.forward("/home", "/home");
			fake.go(-3);
			expect(bob.history("/profile")).toEqual(["/profile"]);
			expect(bob.history("/discover")).toEqual([]);
		});

		test.serial("app back button or swipe-back: it stays in the current stacks and stops at the tab's root", () => {
			adaSearches();
			const bob = mount("bob", "/home");
			bob.forward("/discover", "/discover");
			bob.forward("/discover/hiking");
			bob.back("/discover");
			expect(fake.entry.url).toBe(`${ORIGIN}/discover`);
			expect(bob.history("/discover")).toEqual(["/discover"]);
		});

		test.serial("no scope ignores entries that have one", () => {
			adaSearches();
			expect(mount(undefined).history("/discover")).toEqual([]);
		});
	});

	describe("floating pages", () => {
		test.serial("open any other page in the floating stack", () => {
			const nav = setup("/profile/settings");
			expect(nav.stack).toBe(null);
			expect(getEntries()).toEqual(["/profile/settings null@0"]);
		});

		test.serial("push links deeper in the floating stack", () => {
			const nav = setup("/login");
			nav.forward("/login/reset");
			expect(nav.stack).toBe(null);
			expect(nav.history()).toEqual(["/login", "/login/reset"]);
		});

		test.serial("stay floating when a link or a replace goes to a stack root", () => {
			const nav = setup("/login");
			nav.forward("/home");
			expect(getEntries().at(-1)).toBe("/home null@1");
			nav.replace("/profile");
			expect(getEntries().at(-1)).toBe("/profile null@1");
			expect(nav.stack).toBe(null);
		});

		test.serial("move back into the floating stack when forward names it", () => {
			const nav = setup("/home");
			nav.forward("/login", null);
			expect(nav.stack).toBe(null);
			expect(getEntries().at(-1)).toBe("/login null@0");
		});

		test.serial("move into a stack when forward names it", () => {
			const nav = setup("/login");
			nav.forward("/home", "/home");
			expect(nav.stack).toBe("/home");
			expect(getEntries().at(-1)).toBe("/home /home@0");
		});

		test.serial("move into a stack when a replace names it", () => {
			const nav = setup("/login");
			nav.replace("/home", "/home");
			expect(nav.stack).toBe("/home");
			expect(getEntries()).toEqual(["/home /home@0"]);
		});

		test.serial("move onto the top of a stack when a replace names it", () => {
			const nav = setup("/home");
			nav.forward("/home/post/1");
			nav.forward("/login", null);
			nav.replace("/home/post/2", "/home");
			expect(getEntries().at(-1)).toBe("/home/post/2 /home@2");
			expect(nav.history("/home")).toEqual(["/home", "/home/post/1", "/home/post/2"]);
		});

		test.serial("redirect to a new page in place of the current one, sliding forward", () => {
			const nav = setup("/home");
			nav.forward("/home/new");
			nav.redirect("/home/post/1");
			expect(nav.last?.direction).toBe("forward");
			expect(nav.last?.redirects).toBe(1);
			expect(getEntries()).toEqual(["/home /home@0", "/home/post/1 /home@1"]);
			expect(nav.history("/home")).toEqual(["/home", "/home/post/1"]);
		});

		test.serial("move into a stack when back names it", () => {
			const nav = setup("/home/post/1");
			nav.back("/home", "/home");
			expect(nav.stack).toBe("/home");
			expect(getEntries().at(-1)).toBe("/home /home@0");
		});

		test.serial("have no parent", () => {
			const nav = setup("/home/post/1");
			expect(nav.history().at(-2)).toBe(undefined);
			expect(nav.preview("back")).toBe(undefined);
		});
	});

	describe("forward()", () => {
		test.serial("keeps the root below the first page of an empty stack", () => {
			const nav = setup("/login");
			nav.forward("/discover/fitness", "/discover");
			expect(getEntries().at(-1)).toBe("/discover/fitness /discover@1");
			expect(nav.history("/discover")).toEqual(["/discover", "/discover/fitness"]);
		});

		test.serial("pushes one level deeper in the current stack", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.forward("/home/post/1/comments");
			expect(nav.history("/home")).toEqual(["/home", "/home/post/1", "/home/post/1/comments"]);
			expect(nav.last?.direction ?? null).toBe("forward");
		});

		test.serial("pushes onto the current stack wherever the link points", () => {
			const nav = setup();
			nav.forward("/profile/settings");
			expect(nav.stack).toBe("/home");
			expect(nav.history("/home")).toEqual(["/home", "/profile/settings"]);
		});

		test.serial("switches stack at the same ordinal and slides by tab order", () => {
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

		test.serial("replaces when the URL is the current one", () => {
			const nav = setup();
			nav.forward("/home");
			expect(fake.list.length).toBe(1);
			expect(nav.last?.direction ?? null).toBe(null);
		});
	});

	describe("back()", () => {
		test.serial("goes back in the browser history when the page is the previous entry", async () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.back("/home");
			await settle();
			expect(fake.index).toBe(0);
			expect(fake.list.length).toBe(2);
			expect(nav.last?.direction ?? null).toBe("back");
			expect(nav.history("/home")).toEqual(["/home"]);
		});

		test.serial("pushes the page when the browser does not move", async () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.forward("/home/post/2");
			fake.stuck = true;
			nav.back("/home/post/1");
			nav.back("/home/post/1"); // A second tap does nothing.
			await new Promise(resolve => setTimeout(resolve, 550));
			expect(getEntries()).toEqual(["/home /home@0", "/home/post/1 /home@1", "/home/post/2 /home@2", "/home/post/1 /home@1"]);
			expect(nav.last?.direction ?? null).toBe("back");
			expect(nav.history()).toEqual(["/home", "/home/post/1"]);
			// The entry before is now the page it left, so the next back pushes too.
			nav.back("/home");
			expect(getEntries().at(-1)).toBe("/home /home@0");
		});

		test.serial("puts another page in place of the top page", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.back("/home/list");
			expect(nav.history()).toEqual(["/home", "/home/list"]);
			expect(nav.last?.direction ?? null).toBe("back");
		});

		test.serial("pushes the page again when other stacks are in between", () => {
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

		test.serial("goes back to the root of another stack when it is named", () => {
			const nav = setup("/profile");
			nav.forward("/profile/settings");
			nav.forward("/discover", "/discover");
			nav.back("/profile", "/profile");
			expect(getEntries().at(-1)).toBe("/profile /profile@0");
			expect(nav.history("/profile")).toEqual(["/profile"]);
		});
	});

	describe("replace()", () => {
		test.serial("keeps the stack and ordinal", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.replace("/home/post/1/info");
			expect(getEntries().at(-1)).toBe("/home/post/1/info /home@1");
			expect(nav.last?.direction ?? null).toBe(null);
		});

		test.serial("keeps a stack root at ordinal 0 when it changes its path", () => {
			const nav = setup("/profile");
			nav.replace("/profile/posts");
			expect(getEntries()).toEqual(["/profile/posts /profile@0"]);
			expect(nav.history()).toEqual(["/profile/posts"]);
		});

		test.serial("leaves the old stack when it moves to another", () => {
			const nav = setup();
			nav.forward("/home/new");
			nav.replace("/profile", "/profile");
			expect(nav.history("/home")).toEqual(["/home"]);
			expect(nav.history("/profile")).toEqual(["/profile"]);
			// The entry before is in another stack, so a back button never goes to it.
			nav.forward("/profile/settings");
			nav.back("/profile");
			expect(fake.index).toBe(1);
		});

		test.serial("keeps the state when another script changes the URL and keeps it", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			fake.replaceState(fake.state, "", "/home/post/1?x=1");
			expect(reload().history()).toEqual(["/home", "/home/post/1?x=1"]);
			expect(nav.stack).toBe("/home");
		});
	});

	describe("history()", () => {
		test.serial("allows the same page twice in one stack", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.forward("/home/user/ada");
			nav.forward("/home/post/1");
			expect(nav.history("/home")).toEqual(["/home", "/home/post/1", "/home/user/ada", "/home/post/1"]);
		});

		test.serial("goes to the root of a very deep stack", () => {
			const nav = setup();
			for (let i = 1; i <= 150; i++) nav.forward(`/home/post/${i}`);
			expect(nav.current().ordinal).toBe(150);
			nav.back("/home");
			expect(nav.history()).toEqual(["/home"]);
		});

		test.serial("returns the current stack with no stack", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.forward("/profile", "/profile");
			expect(nav.history()).toEqual(["/profile"]);
		});

		test.serial("keeps the query", () => {
			const nav = setup();
			nav.forward("/home/search?q=birds");
			expect(nav.history("/home")).toEqual(["/home", "/home/search?q=birds"]);
		});
	});

	describe("browser back and forward", () => {
		test.serial("slides by ordinal in a stack and by tab order across stacks", async () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.forward("/profile", "/profile");
			fake.go(-1);
			await settle();
			expect(nav.last?.direction ?? null).toBe("back");
			expect(nav.stack).toBe("/home");
			fake.go(-1);
			await settle();
			expect(nav.last?.direction ?? null).toBe("back");
			expect(nav.url.pathname).toBe("/home");
			fake.go(1);
			await settle();
			expect(nav.last?.direction ?? null).toBe("forward");
		});

		test.serial("slides forward when undoing a pushed back", async () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.forward("/profile", "/profile");
			nav.forward("/home/post/1", "/home");
			nav.back("/home");
			fake.go(-1);
			await settle();
			expect(nav.last?.direction ?? null).toBe("forward");
		});

		test.serial("does not slide when the browser animated the move, or cannot say", async () => {
			const nav = setup();
			nav.forward("/home/post/1");
			fake.animated = true;
			fake.go(-1);
			await settle();
			expect(nav.last).toMatchObject({ ordinal: 0, direction: undefined });
			fake.animated = undefined;
			fake.go(1);
			await settle();
			expect(nav.last).toMatchObject({ ordinal: 1, direction: undefined });
		});

		test.serial("stays on the same page when only the hash changes", async () => {
			const nav = setup();
			nav.forward("/home/post/1");
			fake.pushState(null, "", "#more"); // The browser does this for an address typed by hand.
			fake.fire("popstate", { hasUAVisualTransition: false });
			await settle();
			expect(nav.last).toMatchObject({ stack: "/home", ordinal: 1, direction: undefined });
			fake.go(-1);
			await settle();
			expect(nav.last).toMatchObject({ stack: "/home", ordinal: 1, direction: undefined });
			expect(nav.url.hash).toBe("");
		});
	});

	describe("preview()", () => {
		test.serial("shows the page behind, and changes the history only on commit", async () => {
			const nav = setup();
			nav.forward("/home/post/1");
			const preview = nav.preview("back");
			expect(nav.last).toMatchObject({ stack: "/home", ordinal: 0, direction: "back" });
			expect(nav.last?.url.pathname).toBe("/home");
			expect(nav.url.pathname).toBe("/home/post/1");
			expect(nav.preview("back")).toBe(undefined); // One at a time.
			preview?.commit();
			await settle();
			expect(fake.index).toBe(0);
			expect(nav.current()).toMatchObject({ stack: "/home", ordinal: 0 });
			expect(nav.last).toEqual(nav.current() as NavigationEvent); // No second slide.
		});

		test.serial("shows the old page again on cancel", async () => {
			const nav = setup();
			nav.forward("/home/post/1");
			const cancelled = nav.preview("back")?.cancel();
			expect(nav.last).toEqual(nav.current() as NavigationEvent);
			let done = false;
			void cancelled?.then(() => {
				done = true;
			});
			await Promise.resolve();
			expect(done).toBe(false);
			nav.committed();
			await cancelled;
			expect(done).toBe(true);
			expect(nav.url.pathname).toBe("/home/post/1");
			expect(nav.preview("back")).toBeDefined();
		});

		test.serial("pushes the page behind when the entry before is in another stack", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.forward("/profile", "/profile");
			nav.forward("/home/post/1", "/home");
			nav.preview("back")?.commit();
			expect(getEntries().at(-1)).toBe("/home /home@0");
		});

		test.serial("a page that changes its URL changes only its own entry", async () => {
			const nav = setup();
			nav.forward("/home/old");
			nav.forward("/home/post/1");
			const preview = nav.preview("back");
			nav.replace("/home/canonical");
			expect(getEntries()).toEqual(["/home /home@0", "/home/old /home@1", "/home/post/1 /home@2"]);
			preview?.commit();
			await settle();
			expect(getEntries()).toEqual(["/home /home@0", "/home/canonical /home@1", "/home/post/1 /home@2"]);
			expect(nav.history()).toEqual(["/home", "/home/canonical"]);
		});

		test.serial("a cancelled page never changes the history", async () => {
			const nav = setup();
			nav.forward("/home/post/1");
			const preview = nav.preview("back");
			nav.replace("/home/canonical");
			void preview?.cancel();
			nav.replace("/home/post/1/info");
			expect(getEntries()).toEqual(["/home /home@0", "/home/post/1/info /home@1"]);
		});

		test.serial("ends when another move starts", () => {
			const nav = setup();
			nav.forward("/home/post/1");
			const preview = nav.preview("back");
			nav.forward("/profile", "/profile");
			preview?.commit();
			expect(nav.url.pathname).toBe("/profile");
			expect(fake.list.length).toBe(3);
		});

		test.serial("shows the page just left by going back", async () => {
			const nav = setup();
			expect(nav.preview("forward")).toBe(undefined);
			nav.forward("/home/post/1");
			nav.back("/home");
			await settle();
			const preview = nav.preview("forward");
			expect(nav.last).toMatchObject({ stack: "/home", ordinal: 1, direction: "forward" });
			preview?.commit();
			expect(nav.history()).toEqual(["/home", "/home/post/1"]);
			nav.back("/home");
			await settle();
			nav.forward("/profile", "/profile");
			expect(nav.preview("forward")).toBe(undefined);
		});

		test.serial("has no page ahead after a reload", async () => {
			const nav = setup();
			nav.forward("/home/post/1");
			nav.back("/home");
			await settle();
			expect(reload().preview("forward")).toBe(undefined);
		});
	});

	test.serial("path is the current path relative to the root", () => {
		const nav = setup("/home");
		nav.forward("/home/post/1?x=1");
		expect(nav.path).toBe("/home/post/1");
	});

	test.serial("current() has the stack and ordinal of the history entry", () => {
		const nav = setup();
		nav.forward("/home/post/1");
		nav.forward("/profile", "/profile");
		nav.forward("/home/post/1", "/home");
		expect(nav.current()).toEqual({ url: nav.url, stack: "/home", ordinal: 1, redirects: 0 });
		expect(nav.history().at(-2)).toBe("/home");
	});

	test.serial("each change publishes one event", async () => {
		const nav = setup();
		const next = nav.next();
		nav.forward("/home/post/1");
		const { value } = await next;
		expect(value).toEqual({ url: nav.url, stack: "/home", ordinal: 1, direction: "forward", redirects: 0 });
	});
});
