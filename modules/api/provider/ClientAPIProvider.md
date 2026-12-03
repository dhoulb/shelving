# ClientAPIProvider

The concrete network provider. `ClientAPIProvider` sends requests over the network with the global `fetch()` API and is the innermost provider in almost every chain.

The constructor takes `{ url, options?, timeout? }` — a base URL that endpoint paths are resolved against, optional default `RequestInit` options, and a request timeout in milliseconds (default `20000`).

## Usage

```ts
import { ClientAPIProvider } from "shelving/api";

const provider = new ClientAPIProvider({
	url: "https://api.example.com",
	timeout: 10_000,
});

const user = await provider.call(getUser, { id: "u_123" });
```

In practice you wrap it — e.g. `new ValidationAPIProvider(new ClientAPIProvider({ url }))` — so payloads and results are validated. See `shelving/api` for building a provider chain.

## Errors

The error messages are short enough to show to people as they are:

- When the request cannot reach the server (no connection, or the server is down), it throws `NetworkError` with "No network connection".
- When the response is not OK, it throws `ResponseError`. A server error (5xx) always says "Unknown server error". Any other status uses the message from a JSON body (`{ message }`) or a `text/plain` body, or else the standard message for its status from `STATUS_MESSAGES`, for example "Not found". Any other body, such as a proxy's HTML page, is never shown. The `Response` is the error's `cause`.
