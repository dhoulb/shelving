# Migrations

Schema migration for SQL-backed database providers. `DBMigrator` and its subclasses compare a provider's live table schema against your `Collection` definitions and emit the SQL statements needed to bring them in sync — creating missing tables, adding, dropping or changing columns, and making or dropping indexes.

## Concepts

### DBMigrator

`DBMigrator` is the abstract base class. It holds a reference to the provider and declares one method: `DBMigrator.migrate()`. Concrete subclasses implement `migrate` to inspect the live schema and run the required SQL. `migrate()` takes the collections, and the indexes that `INDEX()` declares outside a collection, in one list. It reads the other indexes from `Collection.indexes`.

### SQLMigrator

`SQLMigrator` extends `DBMigrator` with the shared SQL diffing logic. It:

- Calls `getTables()` to list existing tables.
- For each collection, calls `getTable(name)` to read the current column definitions.
- Compares the live columns against the desired columns derived from the collection schema.
- Runs `CREATE TABLE` for new tables, `ALTER TABLE … ADD COLUMN` for new columns, and `ALTER TABLE … DROP COLUMN` for removed columns.
- Makes the missing indexes, and drops the indexes that it made before but that no collection or `INDEX()` in the list declares.
- Checks that an index starts with each foreign key prop, then makes the foreign keys (see below).

`SQLMigrator` only supports integer (`number` with `step: 1`) and string identifiers. A table has an `id` column, then one column for each top-level prop: the same layout that `SQLProvider` reads and writes. Prop columns allow `NULL`, so a new column needs no default.

### Indexes

A collection declares its indexes in `CollectionOptions.indexes`. Write the keys in the same syntax as `$order` in a query: a `!` prefix makes a key descending. `INDEX()` and `UNIQUE()` declare an index outside a collection: give it to `migrate()` with the collections.

- An index from `INDEX()` must be on the table of a collection in the same list. Else `migrate()` throws a `RequiredError`, because the migrator needs the collection's schema to make the index.
- An index has the same name when you declare it on a collection or with `INDEX()`. The migrator does not drop an index that either one declares.
- A `[]` suffix (e.g. `"tags[]"`) indexes each item of an array. `PostgresMigrator` makes a GIN index for it, also with other keys. Any array key in SQLite throws `UnsupportedError`.

- The migrator names each index from the table, the keys, the directions and `unique`, e.g. `shelving_posts_owner_when_desc`. A name longer than 63 bytes is cut and gets a hash, so it stays unique.
- The `shelving_` prefix marks the indexes that the migrator owns. It never drops a primary key, a constraint, or an index that you made with another name.
- The migrator only checks the indexes on the tables of the collections that you give it. An index on another table stays.
- A changed index has a new name, so the migrator makes the new index and drops the old one.

### Foreign keys

A `FOREIGN()` prop is a foreign key (see `IdentifierSchema`).

- Each foreign key prop needs a declared index that starts with the prop, e.g. `["owner"]` or `["owner", "!when"]`. A delete of the target uses it to find the rows that point at the target. Else `migrate()` throws a `RequiredError` that names the index.
- `PostgresMigrator` makes the tables first, then the indexes, then the foreign keys. It adds each one with `NOT VALID`, then runs `VALIDATE CONSTRAINT`, so writes to the table do not stop while PostgreSQL checks the rows. `FOREIGN(x)` is `ON DELETE NO ACTION`, and `FOREIGN(x, true)` is `ON DELETE CASCADE`.
- A foreign key is named `shelving_<table>_<prop>_fkey`. The migrator drops an owned foreign key that is no longer declared (held back without `drop`). A foreign key that changed, e.g. from `FOREIGN(x)` to `FOREIGN(x, true)`, is replaced at once.
- An id in an array or in nested data is a link only, with no foreign key.
- `SQLiteMigrator` does not make foreign keys. SQLite can only add one when it makes the table again, and it only checks them with `PRAGMA foreign_keys = ON` on each connection. Use `ConstraintsDBProvider` in tests to check them.

```ts
const USERS = COLLECTION("users", STRING_ID, { name: STRING });
const POSTS = COLLECTION("posts", STRING_ID, { owner: FOREIGN(USERS), title: STRING }, { indexes: [["owner"]] });
await new PostgresMigrator(provider).migrate(USERS, POSTS);
// ALTER TABLE "posts" ADD CONSTRAINT "shelving_posts_owner_fkey" FOREIGN KEY ("owner") REFERENCES "users" ("id") ON DELETE NO ACTION NOT VALID;
// ALTER TABLE "posts" VALIDATE CONSTRAINT "shelving_posts_owner_fkey";
```

### Safe drops

`SQLMigratorOptions.drop` is `false` by default. Then `migrate()` holds back every statement that drops data:

- `DROP COLUMN` for a prop that you removed.
- `DROP INDEX` for an index that is no longer declared.
- `DROP CONSTRAINT` for a foreign key that is no longer declared.
- A column that changes to a type the database can not convert. The migrator must drop the column and add it again, so it holds back both statements. The column keeps its old type and its data.

`SQLMigrator.getMigrations()` still lists these statements, with `held: true`. Read them, then run the migrator again with `drop: true` when you are sure.

```ts
const migrator = new PostgresMigrator(provider, { drop: true });
```

### One-off SQL steps

`SQLMigrator.migrateSQL()` runs a named SQL step one time, for a change that `migrate()` can not make, e.g. to copy data into a new column. It records the name in a `migration` table. A step with a name that is in the table does not run again. The step does not run in a transaction, so write each statement so that it is safe to run again.

### SQLiteMigrator

Targets SQLite and Cloudflare D1. Tables are created with `STRICT` mode. Numbers are `INTEGER` or `REAL`, booleans are `INTEGER`, and JSON props are `TEXT` with a `json_valid()` check. Reads the live schema from `sqlite_master`. A changed column is dropped and added again, so its data is lost (only with `drop: true`). Indexes use `CREATE INDEX IF NOT EXISTS`. Vector and array (`key[]`) indexes are not supported.

### PostgresMigrator

Targets PostgreSQL. Types match what Bun's client reads back: `text`, `integer`, `double precision`, `boolean`, and `jsonb` for JSON props. Dates are `text`. Integer ids are identity columns. String ids are `text` with no default: `DBProvider.addItem()` makes them with `getRandomKey(20)`. The migrator drops the random UUID default that older versions gave string ids. An `IdentifierSchema` prop has the same type as the id column it points at. Reads the live schema from `pg_catalog`. Supports in-place `ALTER COLUMN TYPE` for compatible numeric and string type changes rather than drop-and-add.

- **Indexes** use `CREATE INDEX CONCURRENTLY`, so writes do not stop while an index builds. This can not run in a transaction, so the migrator runs each statement on its own. If a build fails, PostgreSQL keeps an invalid index. The next run drops it and builds it again.
- **Vectors.** A `VectorSchema` prop is a pgvector `vector(size)` column. The migrator runs `CREATE EXTENSION IF NOT EXISTS vector` first, so the database user needs permission to make the extension (or install it yourself). An index with a vector key is an HNSW index on that key with `vector_ip_ops`. It matches the nearest sort (`key~`) of `PostgresProvider`, which sorts by the highest dot product first. pgvector can not put other keys in an HNSW index, so the migrator leaves them out, and PostgreSQL checks them on the rows it finds.
- **Arrays.** An index with an array key (e.g. `["tags[]"]`) is a GIN index, which `key[]` filters use. With more keys (e.g. `["tags[]", "owner", "!when"]`), the migrator runs `CREATE EXTENSION IF NOT EXISTS btree_gin` first, so the GIN index has every key. A GIN index can not sort, so PostgreSQL sorts the rows it finds, and the direction of a key is left out.
- **One runner at a time.** `migrate()` and `migrateSQL()` hold a PostgreSQL advisory lock on one reserved connection (see `SQLProvider.reserve()`). When many servers start at the same time, they take turns, and each one sees the changes of the one before it. A migrator that waits tries the lock again every 200ms.

## Usage

### Run migrations on startup

```ts
import { SQLiteMigrator } from "shelving/db";
// myProvider is a concrete SQLiteProvider subclass (e.g. from shelving/cloudflare or shelving/bun).
import { myProvider } from "./db";
import { POSTS, COMMENTS } from "./collections";

const migrator = new SQLiteMigrator(myProvider);
await migrator.migrate(POSTS, COMMENTS);
// Creates or alters the "posts" and "comments" tables to match the current schemas.
```

### Add indexes

```ts
import { COLLECTION, FOREIGN, INDEX, PostgresMigrator, STRING_ID } from "shelving/db";
import { NUMBER, STRING, VECTOR } from "shelving/schema";

const USERS = COLLECTION("users", STRING_ID, { name: STRING });
const POSTS = COLLECTION(
	"posts",
	STRING_ID,
	{ owner: FOREIGN(USERS), when: NUMBER, slug: STRING, embedding: VECTOR(768) },
	{
		indexes: [
			["owner", "!when"],
			{ keys: ["slug"], unique: true },
			["embedding"], // `embedding` is a `VECTOR(768)` prop, so this is an HNSW index.
		],
	},
);

// An index outside the collection, e.g. one that only PostgreSQL needs.
const INDEXES = [INDEX("posts", ["!when"], "The newest posts.")];

await new PostgresMigrator(provider).migrate(USERS, POSTS, ...INDEXES);
```

### Inspect migrations without running them

`SQLMigrator.getMigrations()` returns the statements without executing them. Each one is a `SQLMigration` with its `sql` and a `held` flag. Useful for previewing or logging:

```ts
for (const { sql, held } of await migrator.getMigrations(POSTS, COMMENTS)) console.debug(held ? `Held back: ${sql}` : sql);
```

### Run a one-off step

```ts
await migrator.migrate(POSTS); // Adds the new "title" column.
await migrator.migrateSQL("2026-12-copy-titles", `UPDATE "posts" SET "title" = "name" WHERE "title" IS NULL`);
```

### Schema-to-column mapping

Each top-level prop in the collection data schema becomes one column. Arrays, dictionaries and nested `DataSchema` props are JSON columns, and `SQLProvider` reads and writes nested keys (for example `address.city`) inside them.

```ts
import { COLLECTION } from "shelving/db";
import { STRING, NUMBER, BOOLEAN, ARRAY } from "shelving/schema";

const PRODUCTS = COLLECTION("products", STRING, {
	name: STRING,
	price: NUMBER,
	active: BOOLEAN,
	tags: ARRAY(STRING),
});
// SQLite columns: id TEXT PRIMARY KEY, name TEXT, price REAL, active INTEGER, tags TEXT CHECK (json_valid(tags)).
```

### Testing

`testSQLMigrator()` from `shelving/test` checks a migrator against its real database: tables, columns, indexes, held-back drops, and `SQLMigrator.migrateSQL()`. `bun run cloudflare` runs it for `SQLiteMigrator` on D1, and `bun run postgres` runs it for `PostgresMigrator`. The PostgreSQL suite also tests vectors and the lock, so the server needs the pgvector extension (on Debian or Ubuntu, `apt-get install postgresql-16-pgvector`).
