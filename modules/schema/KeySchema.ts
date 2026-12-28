import { StringSchema, type StringSchemaOptions } from "./StringSchema.js";

const R_NOT_CHAR = /[^a-zA-Z0-9]/g;

/**
 * Schema that validates a key string, stripping any non-alphanumeric characters.
 *
 * - Characters that are not a-z, A-Z, 0-9 are removed.
 * - Default minimum key length is 1 character.
 * - Default maximum key length is 32 characters.
 * - 32 characters is enough for UUIDs, as the 4 `-` hyphens are removed.
 * - For the id of a row in a collection, use `STRING_ID`: it rejects other characters instead of removing them.
 *
 * @example
 *  const schema = new KeySchema({});
 *  schema.validate("a1b2-c3d4"); // "a1b2c3d4"
 *
 * @see https://shelving.cc/schema/KeySchema
 */
export class KeySchema extends StringSchema {
	constructor({ one = "key", title = "Key", min = 1, max = 32, ...options }: StringSchemaOptions) {
		super({ one, title, min, max, ...options });
	}

	/** Strips every non-alphanumeric character. */
	override sanitize(str: string): string {
		return str.replace(R_NOT_CHAR, "");
	}
}
