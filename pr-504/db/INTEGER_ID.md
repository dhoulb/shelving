# INTEGER_ID

- Kind: constant
- Import: `import { INTEGER_ID } from "shelving/db";`

Schema for an integer id: a whole number from 1 to 2,147,483,647.

- The maximum is the maximum of a PostgreSQL `integer`, so the id fits the identity column that `PostgresMigrator` makes.
- `addItem()` gets the id from the database, or makes a random one in memory.

## Examples

```ts
const ORDERS = COLLECTION("orders", INTEGER_ID, { total: NUMBER });
```
