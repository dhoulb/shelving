# IdentifierSchemaOptions

- Kind: interface
- Import: `import { IdentifierSchemaOptions } from "shelving/db";`
- Extends: `Omit<ThroughSchemaOptions<I>, "source">`

Allowed options for `IdentifierSchema`.

## Signatures

```ts
{
	readonly source?: Schema<I> | undefined;
	readonly collection: Collection<string, I, Data> | Self;
	readonly foreign?: IdentifierForeign | undefined;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `source` | `Schema<I> \| undefined` | The value schema of the collection's ids. Leave it out for `STRING_SELF` and `INTEGER_SELF`: the collection gives it when it binds the identifier. Read only. Optional. |
| `collection` | `Collection<string, I, Data> \| Self` | The collection that the identifiers belong to, or `STRING_SELF` / `INTEGER_SELF` for the collection that the prop is in. Read only. |
| `foreign` | `IdentifierForeign \| undefined` | Make the identifier a foreign key (see `IdentifierForeign`). Read only. Defaults to `undefined`. |
