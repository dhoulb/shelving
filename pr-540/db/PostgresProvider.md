# PostgresProvider

- Kind: class
- Import: `import { PostgresProvider } from "shelving/db";`
- Extends: `SQLProvider<I, T>`

Abstract PostgreSQL provider with JSONB function support for nested keys, array containment, and array mutations.

- Vectors use the pgvector `vector` type. A write binds a `VectorArray` as pgvector text (`[1,2,3]`), and a read turns a `VectorSchema` prop back into a `VectorArray`.
- A nearest sort (`key~`) sorts by pgvector's inner product (`<#>`), so the highest dot product comes first, the same as `sortNearestItems()`.

The abstract SQL provider for PostgreSQL. `PostgresProvider` extends `SQLProvider` with PostgreSQL-specific behaviour: `jsonb` operators for nested keys, array filters and array updates. Use `PostgresMigrator` to make the tables.

It is abstract — a concrete subclass implements `exec()` against a specific PostgreSQL driver.

Nested keys such as `sub.num` work in filters, orders and updates. The path binds as a `text[]` value and the compared or written value binds as `jsonb`, so nested numbers compare and sort as numbers.

## Joins

`getJoinQuery()` and `getJoinItem()` run as one statement, so they are one round trip however many joins they have. The matching items are a `WITH` query, and each join is a `jsonb` list of the items that they link to.

A filter through a join is an `IN (SELECT ...)`, or `?|` for an array of string ids, which can use the array's GIN index.

## Vectors

Vectors use the [pgvector](https://github.com/pgvector/pgvector) `vector` type. `PostgresMigrator` makes a `vector(size)` column for each `VectorSchema` prop.

- A write binds a `VectorArray` as pgvector text, e.g. `'[1,2,3]'::vector`.
- A read turns each `VectorSchema` prop back into a `VectorArray`.
- A nearest query (`key~`) sorts with `ORDER BY "key" <#> $1::vector`: the highest dot product comes first, the same as `MemoryDBProvider`. Rows with no vector are left out. Give the query a `$limit`.
- Declare an index on the vector prop, so `PostgresMigrator` makes an HNSW index and a nearest query does not read every row.

```ts
const DOCS = COLLECTION("docs", STRING, { title: STRING, embedding: VECTOR(768) }, { indexes: [["embedding"]] });
await new PostgresMigrator(provider).migrate(DOCS);
const nearest = await provider.getQuery(DOCS, { "embedding~": embedding, $limit: 10 });
```

## Usage

```ts
import { PostgresProvider } from "shelving/db";

class BunPostgresProvider extends PostgresProvider {
	constructor(private sql: Bun.SQL) {
		super();
	}
	async exec(strings, ...values) {
		return this.sql(strings, ...values);
	}
}
```

Pair it with `PostgresMigrator` to create and alter tables to match your collection schemas. A ready-made provider is available in the `shelving/bun` module.


## Signatures

```ts
new PostgresProvider<I, T>()
```

## Returns

| Type | Description |
| --- | --- |
| `PostgresProvider<I, T>` |  |
