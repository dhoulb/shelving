# RequestOptions

- Kind: type
- Import: `import { RequestOptions } from "shelving/util/http";`

Configurable options for endpoint requests.
- Set `priority: "low"` for background requests (analytics, prefetch) so they do not slow down requests the user waits for. Browsers without fetch priority ignore it.

## Signatures

```ts
Pick<
	RequestInit,
	| "cache"
	| "credentials"
	| "headers"
	| "integrity"
	| "keepalive"
	| "mode"
	| "priority"
	| "redirect"
	| "referrer"
	| "referrerPolicy"
	| "signal"
>
```

## Types

- `Pick`
- `RequestInit`
