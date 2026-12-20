# SelfIdentifier

- Kind: type
- Import: `import { SelfIdentifier } from "shelving/db";`

Placeholder type for the id of a `SELF` identifier. `COLLECTION()` replaces it with the collection's own id type (see `ResolveSelf`).

## Signatures

```ts
string & { readonly [_SELF_IDENTIFIER]: true }
```
