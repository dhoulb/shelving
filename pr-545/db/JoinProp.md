# JoinProp

- Kind: type
- Import: `import { JoinProp } from "shelving/db";`

Props of a collection that hold an identifier (`ID()` or `FOREIGN()`), or an array of identifiers, so a join can follow them.

## Signatures

```ts
{ [K in keyof _Props<C> & string]: [_PropTarget<C, K>] extends [never] ? never : K }[keyof _Props<C> & string]
```

## Types

- `_Props`
- `_PropTarget`
- `K`
