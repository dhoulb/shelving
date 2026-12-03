/**
 * Standard messages for HTTP status codes, short enough to show to people as they are.
 * - Error classes use them as their default message: `new NotFoundError()` says "Not found".
 * - Look one up with `getStatusMessage()`. It says "Unknown server error" for every server error (5xx) and for any
 *   code not listed here.
 *
 * @see https://shelving.cc/error/STATUS_MESSAGES
 */
export const STATUS_MESSAGES: { readonly [code: number]: string } = {
	400: "Invalid request",
	401: "Not signed in",
	403: "Not allowed",
	404: "Not found",
	405: "Method not allowed",
	409: "Already exists",
	413: "Too big",
	422: "Invalid data",
	429: "Too many requests",
};

/**
 * Get the standard message for an HTTP status code from `STATUS_MESSAGES`.
 * - Every server error (5xx), and any code with no message of its own, says "Unknown server error".
 *
 * @param code The HTTP status code.
 * @returns The message for the code.
 * @example getStatusMessage(404) // "Not found"
 * @see https://shelving.cc/error/getStatusMessage
 */
export function getStatusMessage(code: number): string {
	return (code < 500 && STATUS_MESSAGES[code]) || "Unknown server error";
}
