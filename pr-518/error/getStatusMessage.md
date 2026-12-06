# getStatusMessage()

- Kind: function
- Import: `import { getStatusMessage } from "shelving/error";`

Get the standard message for an HTTP status code from `STATUS_MESSAGES`.
- Every server error (5xx), and any code with no message of its own, says "Unknown server error".

## Signatures

```ts
getStatusMessage(code: number): string
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `code` | `number` | The HTTP status code. |

## Returns

| Type | Description |
| --- | --- |
| `string` | The message for the code. |

## Examples

```ts
getStatusMessage(404) // "Not found"
```
