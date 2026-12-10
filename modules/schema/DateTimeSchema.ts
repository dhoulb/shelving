import { getDate } from "../util/date.js";
import { formatDateTime } from "../util/format.js";
import { roundStep } from "../util/number.js";
import { DateSchema, type DateSchemaOptions } from "./DateSchema.js";
import { NULLABLE } from "./NullableSchema.js";

// Match a date-only string like `2003`, `2003-09`, or `2003-09-12`. `getDate()` checks the parts and reads it as local midnight.
const _DATE_ONLY = /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/;

/**
 * Schema that defines a valid UTC datetime in ISO 8601 format, e.g. `2005-09-12T18:15:00.000Z`.
 *
 * - The date includes the `Z` suffix to indicate UTC time, this ensures consistent transfer of the date between client and server.
 * - A date-only string (e.g. `"2005-09-12"`) is read as UTC midnight, so it gives the same instant on a client and a server in any time zone. A datetime string without a zone (e.g. `"2005-09-12T18:15"`, the value of `<input type="datetime-local">`) is read in the local time zone.
 * - If you wish to define an _abstract_ date without a timezone, e.g. a birthday or anniversary, use `DateSchema` instead.
 * - If you wish to define an _abstract_ time without a timezone, e.g. a daily alarm, use `TimeSchema` instead.
 *
 * @example
 *  const schema = new DateTimeSchema({});
 *  schema.validate("2005-09-12T18:15:00Z"); // "2005-09-12T18:15:00.000Z"
 * @see https://shelving.cc/schema/DateTimeSchema
 */
export class DateTimeSchema extends DateSchema {
	constructor({ one = "time", title = "Time", input = "datetime-local", ...options }: DateSchemaOptions) {
		super({ one, title, input, ...options });
	}
	/** Reads a date-only string as UTC midnight (the same instant in every time zone), and anything else with `getDate()`. */
	protected override _getDate(value: unknown): Date | undefined {
		const date = getDate(value);
		if (date && typeof value === "string" && _DATE_ONLY.test(value.trim())) {
			// Move local midnight to UTC midnight on the same date.
			const utc = new Date(0);
			utc.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate()); // `setUTCFullYear()` keeps years 0–99.
			return utc;
		}
		return date;
	}
	/** Rounds to `step` milliseconds in UTC. */
	protected override _roundStep(date: Date, step: number): Date {
		return new Date(roundStep(date.getTime(), step));
	}
	/** Stringifies as an ISO 8601 UTC string with `Z` suffix. */
	override stringify(value: Date): string {
		return value.toISOString();
	}
	/** Formats the datetime string for display via `formatDateTime()`. */
	override format(value: string): string {
		return formatDateTime(value, undefined, this.format);
	}
}

/**
 * Sugar instance of `DateTimeSchema` for a required UTC datetime. Equivalent to `new DateTimeSchema({})`.
 *
 * @example DATETIME.validate("2005-09-12T08:00:00Z") // "2005-09-12T08:00:00.000Z"
 * @see https://shelving.cc/schema/DATETIME
 */
export const DATETIME = new DateTimeSchema({});

/**
 * Sugar instance allowing a `DATETIME` or `null`. Equivalent to `NULLABLE(DATETIME)`.
 *
 * @example NULLABLE_DATETIME.validate(null) // null
 * @see https://shelving.cc/schema/NULLABLE_DATETIME
 */
export const NULLABLE_DATETIME = NULLABLE(DATETIME);
