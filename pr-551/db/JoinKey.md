# JoinKey

- Kind: type
- Import: `import { JoinKey } from "shelving/db";`

Path of a forward join: an identifier prop of a collection, or a dotted path that follows identifiers through more collections, up to 3 steps.

## Signatures

```ts
D["length"] extends 3
	? never
	: { [K in JoinProp<C>]: K | `${K}.${JoinKey<_PropTarget<C, K>, [...D, unknown]>}` }[JoinProp<C>]
```

## Types

- [JoinProp](JoinProp.md): Props of a collection that hold an identifier (ID() or FOREIGN()), or an array of identifiers, so a join can follow them.
- `K`
- [JoinKey](JoinKey.md): Path of a forward join: an identifier prop of a collection, or a dotted path that follows identifiers through more collections, up to 3 steps.
- `_PropTarget`

## Examples

```ts
"user"
```
```ts
"challenge.badge"
```
