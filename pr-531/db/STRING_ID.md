# STRING_ID

- Kind: constant
- Import: `import { STRING_ID } from "shelving/db";`

Schema for a string id: 1 to 36 characters of a-z, A-Z, 0-9 and `-`.

- It rejects other characters. It does not remove them, because a changed id points at a different row.
- `addItem()` makes string ids with `getRandomKey(20)` on every provider.
- A slug fits, and so does a UUID with its hyphens (36 characters).

## Examples

```ts
const USERS = COLLECTION("users", STRING_ID, { name: STRING });
```
