# DBLintRule

- Kind: interface
- Import: `import { DBLintRule } from "shelving/db";`

Lint rule in the shape that `bun lint` and ESLint plugins use.

## Signatures

```ts
{
	readonly meta: { readonly type: "problem"; readonly docs: { readonly description: string } };
	create(context: _Context): { readonly [type: string]: (node: _Node) => void };
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `meta` | `{ readonly type: "problem"; readonly docs: { readonly description: string } }` | Read only. |

## Methods

- [DBLintRule.create()](DBLintRule/create.md)
