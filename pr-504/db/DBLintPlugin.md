# DBLintPlugin

- Kind: interface
- Import: `import { DBLintPlugin } from "shelving/db";`

Lint plugin in the shape that `bun lint` and ESLint read from the `plugins` of `eslint.config.js`.

## Signatures

```ts
{
	readonly meta: { readonly name: string };
	readonly rules: { readonly [_RULE]: DBLintRule };
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `meta` | `{ readonly name: string }` | Read only. |
| `rules` | `{ readonly [_RULE]: DBLintRule }` | Read only. |
