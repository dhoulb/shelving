# Joins

A join reads some items and the items that they link to, in one call. A query can also filter through a join: "the attempts whose user is active", or "the attempts whose user is a member of squad x".

This guide shows how to declare links between collections, how to write a joined query, what it returns, and how each database runs it.

## Why joins

Without joins, a screen that shows a list of attempts must read the attempts, then read each user, each challenge and each badge. That is many round trips. Each component that reads a user sends its own request.

With joins, the server reads everything in one call and sends it back in one response. The client saves each list in its own store, so each component finds its data at once.

Filters through joins remove another workaround. A database that can not join (for example Firestore) needs copies of data: an attempt keeps a `squads` array so that a query can find "the attempts in squad x". Each copy needs code to keep it up to date. A database that can join (for example PostgreSQL) needs no copy: the query asks for "the attempts whose user is a member of squad x".

## Link collections with `ID()`

A join follows identifier props. Make each prop that holds the id of another item with `ID()` or `FOREIGN()`, and give it the collection it points at:

```ts
import { COLLECTION, FOREIGN, ID, SELF, STRING_ID } from "shelving/db";
import { ARRAY, NULLABLE, STRING } from "shelving/schema";

export const USERS = COLLECTION("users", STRING_ID, { name: STRING, status: STRING, inviter: NULLABLE(ID(SELF)) });
export const SQUADS = COLLECTION("squads", STRING_ID, { name: STRING });
export const MEMBERS = COLLECTION("members", STRING_ID, { squad: ID(SQUADS), user: ID(USERS), role: STRING }, { indexes: [["user", "squad"]] });
export const BADGES = COLLECTION("badges", STRING_ID, { image: STRING });
export const CHALLENGES = COLLECTION("challenges", STRING_ID, { title: STRING, badge: NULLABLE(ID(BADGES)) });
export const ATTEMPTS = COLLECTION(
	"attempts",
	STRING_ID,
	{ user: FOREIGN(USERS), challenge: ID(CHALLENGES), mentions: ARRAY(ID(USERS)) },
	{ indexes: [["user"]] },
);
```

- `ID(USERS)` is an id that points at an item of `USERS`. `FOREIGN(USERS)` is the same, and also makes a real foreign key in SQL. `FOREIGN(USERS, true)` also deletes the item when its target is deleted.
- `SELF` points at the collection that the prop is in, for example a user's `inviter`.
- An id prop can be `NULLABLE()`, `OPTIONAL()`, or an `ARRAY()` of ids.
- `COLLECTION()` keeps the props schemas in its type, so TypeScript can follow each id to its target collection.

A collection that points at another must be declared after it. If two collections point at each other, put them in the same file, or point one of them at the other with a plain `STRING` id.

## Write a joined query

Give the joins in `$join`, by alias. The alias names the join in filters and in the result.

```ts
const { items, user, badge } = await db.getJoinQuery(ATTEMPTS, {
	$join: {
		user: "user",
		badge: "challenge.badge",
	},
	$order: "!id",
	$limit: 20,
});
```

There are two kinds of join.

### Forward joins

A forward join is a path of id props from the base collection, written as a string.

- `"user"` follows `attempt.user` to `USERS`.
- `"challenge.badge"` follows `attempt.challenge` to `CHALLENGES`, then `challenge.badge` to `BADGES`. A path can have up to 3 steps.
- `"mentions"` follows each id in the `attempt.mentions` array.

A forward join reads its items by id, so it needs no index.

### Reverse joins

A reverse join finds the items of another collection that point at the base items. A collection does not know which other collections point at it, so the join names that collection and its id prop:

```ts
// The members whose `user` is the id of each base user.
await db.getJoinQuery(USERS, { $join: { member: [MEMBERS, "user"] } });

// The members whose `user` is the `user` of each base attempt.
await db.getJoinQuery(ATTEMPTS, { $join: { member: [MEMBERS, "user", "user"] } });
```

- `[collection, prop]` matches `prop` against the id of each base item.
- `[collection, prop, path]` matches `prop` against the id that `path` leads to. The path is a forward join path, for example `"user"` or `"challenge.badge"`.
- The prop can be an `ARRAY()` of ids. Then an item matches when its array holds the id.

A reverse join reads its items by the prop, so it needs an index that starts with the prop (see [Indexes](#indexes)).

### Aliases

- An alias can be any name, except `items` and `item`, which the result uses.
- An alias can not have a dot, or start with `!` or `$`.
- An alias can not be a prop of the base collection, unless the join follows that prop. So `user: "user"` is correct, but `user: "editor"` is an error.

## Filter through a join

A filter key that starts with an alias and a dot filters through that join. It uses the same operators as every query key:

```ts
const { items } = await db.getJoinQuery(ATTEMPTS, {
	$join: {
		user: "user",
		member: [MEMBERS, "user", "user"],
	},
	"user.status": "active", // The user's status is "active".
	"member.squad": "s1", // The user is a member of squad s1...
	"!member.role": "guest", // ...and is not a guest in it.
	$order: "!id",
	$limit: 20,
});
```

The rules:

- An item matches when **at least one** item of the join matches **every** filter on that alias. So `"member.squad": "s1"` and `"!member.role": "guest"` both test the same member item: "a membership of s1 that is not a guest".
- With filters on two aliases, an item must match through both.
- An item whose join has no items does not match a filter on that join. For example, an attempt with no user does not match `"user.status": "active"`.
- The base filters, `$order` and `$limit` work as usual. `$order` sorts by props of the base collection only.

## The result

`getJoinQuery()` returns an object. `items` holds the matching items. Each alias holds the items of its join:

```ts
const { items, user, badge, member } = await db.getJoinQuery(ATTEMPTS, {
	$join: { user: "user", badge: "challenge.badge", member: [MEMBERS, "user", "user"] },
	"member.squad": "s1",
});
// items: CollectionItems<typeof ATTEMPTS>
// user: CollectionItems<typeof USERS>
// badge: CollectionItems<typeof BADGES>
// member: CollectionItems<typeof MEMBERS>
```

- Each list has no repeats, so it can go straight into a cache.
- Each join's list holds the items that the matching items link to. A filtered join's list holds only the items that matched its filters. Above, `member` holds only memberships of squad s1.
- A target that does not exist is left out of its list. It is not an error: the item that points at it is still in `items`.

`getJoinItem()` does the same for one item, by its id. It takes the joins as its third argument, and has no filters:

```ts
const { item, user, member } = await db.getJoinItem(ATTEMPTS, "a1", {
	user: "user",
	member: [MEMBERS, "user", "user"],
});
// item: the attempt, or undefined if it does not exist.
```

## Types

The types follow the joins:

- Each alias in the result has the items type of its target collection.
- A path must follow id props. A typo, or a prop that is not an id, is a type error.
- A filter key must name a prop of the join's target, with a value of the same type. `"user.staus"` and `"user.status": 1` are type errors.
- The prop of a reverse join must be an id prop of its collection.

`JoinKey`, `Join`, `Joins`, `JoinQuery`, `JoinItems` and `JoinItem` name these types for your own functions.

## Use joins in an endpoint

An endpoint returns the lists as a named object. Name each list after its alias, and give each one the schema of its collection:

```ts
// shared/endpoint/squad.ts
export const SQUAD_FEED = GET(
	"/squad/{id}/feed",
	DATA({ id: ID(SQUADS) }),
	DATA({ items: ATTEMPTS.items, user: USERS.items, badge: BADGES.items }),
);

// api/handler/squad.ts
async function getSquadFeed({ id }: { id: string }, { db }: DatabaseContext) {
	const { items, user, badge } = await db.getJoinQuery(ATTEMPTS, {
		$join: { user: "user", badge: "challenge.badge", member: [MEMBERS, "user", "user"] },
		"member.squad": id,
		$order: "!id",
		$limit: 50,
	});
	return { items, user, badge }; // `member` only filters, so the endpoint does not send it.
}
```

The client knows nothing about joins. `HydratingAPIProvider` saves each list of the response in the store of its collection. So a component that reads a user with `useItem(USERS, attempt.user)` finds it at once, with no request of its own.

## Indexes

A joined query reads in steps, and each step uses an index:

| Step                           | Index it needs                                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------------- |
| The base filters and `$order`  | The same index as the query without `$join`.                                                |
| A forward join                 | None: it reads by id.                                                                       |
| A reverse join                 | An index on the join's prop and the keys of its filters, e.g. `["user", "squad"]` above.    |

`ConstraintsDBProvider` checks each step as it runs, and `getDBLintPlugin()` checks each step in the code before it runs. Both name the `INDEX()` that a step needs.

## How each database runs a joined query

`DBProvider.getJoinQuery()` has a base version that works on every provider:

1. It reads the items that match the base filters.
2. It reads the items of each join: by id for a forward join, and by the prop for a reverse join, 30 values at a time.
3. With filters through joins, it reads every item that matches the base filters, keeps the items that match through each join, then applies `$limit`.

So the base version is correct everywhere, and fast when the sets are small. `MemoryDBProvider` uses it, so tests and previews give the same results as production.

SQL providers have a faster way:

- `PostgresProvider` runs the whole query as one statement: the matching items, and the items of each join. So a joined query is one round trip to the database, however many joins it has.
- `SQLProvider` (and so `SQLiteProvider`) finds the matching items in one statement, with an `IN (SELECT ...)` for each filtered join. Then it reads the items of each join, the same as the base version.

`ValidationDBProvider` passes the whole join to its source and validates every list that comes back, so it keeps the one statement. Every other wrapper, such as `ConstraintsDBProvider`, uses the base version, so that it checks each step.

### Databases that can not join

Firestore has no joins. The base version still works on it, but a filter through a join reads every item that matches the base filters, which can be slow and costly. Joins with no filters are fine: they read by id or by the prop, which Firestore does well.

To stop a filter through a join from reaching production, give `joinFilters: false` to `getDBLintPlugin()`. Then the lint rule reports each one:

```js
// eslint.config.js
export default [
	{
		plugins: { shelving: getDBLintPlugin(COLLECTIONS, { joinFilters: false }) },
		rules: { "shelving/query-index": "error" },
	},
];
```

When you move to a database that can join, remove the option, then replace each copied field with a filter through a join, one at a time.

## See also

- `DBProvider.getJoinQuery()` and `DBProvider.getJoinItem()`
- `getDBJoins()`, which splits a query into its base query and its joins
- `ID()`, `FOREIGN()` and `SELF`
- `getDBLintPlugin()` and `ConstraintsDBProvider`
- `HydratingAPIProvider`

