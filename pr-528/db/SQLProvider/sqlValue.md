# SQLProvider.sqlValue()

- Kind: method
- Member of: `SQLProvider`

Define an SQL fragment for a value that a write stores in a column, e.g. `$1`.
- The base implementation binds the value as it is. Subclasses override it to bind a value in a special format, e.g. a vector.

## Signatures

```ts
sqlValue(value: unknown): SQLFragment
```
