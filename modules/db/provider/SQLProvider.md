# SQLProvider

The abstract SQL base provider. `SQLProvider` implements the `DBProvider` surface in terms of SQL, leaving one method for concrete subclasses to provide: `exec<X>(strings, ...values)`, which runs a parameterised query and returns rows as plain objects.

A table has an `id` column, then one column for each top-level prop. Arrays, dictionaries and nested data are JSON columns. `SQLiteMigrator` and `PostgresMigrator` make tables in this layout. `SQLProvider` supports integer (`number` with `step: 1`) and string identifiers. Realtime sequences are not supported — `getItemSequence` / `getQuerySequence` throw `UnsupportedError`.

Missing props and `NULL`:

- Each column of a row is there, so a prop that a write leaves out is `NULL`. `setItem()` and `setQuery()` replace the whole row, so no old value stays.
- A read leaves out a `NULL` column when its prop is optional and not nullable (e.g. `OPTIONAL(STRING)`), so the item validates the same as from other providers.
- A `sum` update on a `NULL` column starts from `0`.

Query writes (`setQuery()`, `updateQuery()`, `deleteQuery()`) ignore `$order` when the query has no `$limit`. With a `$limit`, they select the ids of the rows in a subquery (see `SQLProvider.sqlWriteClauses()`), because most databases do not accept `ORDER BY` or `LIMIT` in `UPDATE` and `DELETE`.

## Usage

`SQLProvider` is abstract — bind it to a driver by implementing `exec()`. The built-in `SQLiteProvider` and `PostgresProvider` extend it with dialect-specific JSON path syntax; concrete drivers live in the `shelving/cloudflare` and `shelving/bun` modules.

```ts
import { SQLiteProvider } from "shelving/db";

// A concrete subclass implements exec() against a specific driver.
class D1Provider extends SQLiteProvider {
	async exec(strings, ...values) {
		return this.db
			.prepare(strings.join("?"))
			.bind(...values)
			.all();
	}
}
```
