# DBLintOptions

- Kind: interface
- Import: `import { DBLintOptions } from "shelving/db";`

Options for `getDBLintPlugin()`.

## Signatures

```ts
{
	readonly joinFilters?: boolean | undefined;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `joinFilters` | `boolean \| undefined` | Can the database filter through joins (e.g. `"user.status"` in `getJoinedQuery()`)? Set it to `false` for a database that can not, e.g. Firestore, so the rule reports each filter through a join. Read only. Defaults to `true`. |
