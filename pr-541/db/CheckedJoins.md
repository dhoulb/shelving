# CheckedJoins

- Kind: type
- Import: `import { CheckedJoins } from "shelving/db";`

Check the joins of a query: the prop of a reverse join must be an identifier prop of its collection.

## Signatures

```ts
{
	readonly [A in keyof J]: J[A] extends readonly [infer X, infer K, ...infer R]
		? K extends JoinProp<X>
			? J[A]
			: readonly [X, JoinProp<X>, ...R]
		: J[A];
}
```

## Types

- `A`
- `K`
- [JoinProp](JoinProp.md): Props of a collection that hold an identifier (ID() or FOREIGN()), or an array of identifiers, so a join can follow them.
- `X`
- `R`
