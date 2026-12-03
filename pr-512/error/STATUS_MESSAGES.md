# STATUS_MESSAGES

- Kind: constant
- Import: `import { STATUS_MESSAGES } from "shelving/error";`

Standard messages for HTTP status codes, short enough to show to people as they are.
- Error classes use them as their default message: `new NotFoundError()` says "Not found".
- Look one up with `getStatusMessage()`, which falls back to "Unknown server error".

## Signatures

```ts
STATUS_MESSAGES: { readonly [code: number]: string }
```
