# IdentifierSchemaOptions

- Kind: interface
- Import: `import { IdentifierSchemaOptions } from "shelving/db";`
- Extends: `ThroughSchemaOptions<I>`

Allowed options for `IdentifierSchema`.

## Signatures

```ts
{
	readonly collection: Collection<string, I, Data>;
	readonly foreign?: IdentifierForeign | undefined;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `collection` | `Collection<string, I, Data>` | The collection that the identifiers belong to. Read only. |
| `foreign` | `IdentifierForeign \| undefined` | Make the identifier a foreign key (see `IdentifierForeign`). Read only. Defaults to `undefined`. |
