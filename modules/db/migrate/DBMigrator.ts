import type { ImmutableArray } from "../../util/array.js";
import type { DBDeclaration } from "../collection/Collection.js";
import type { DBProvider } from "../provider/DBProvider.js";

/**
 * Base class for database schema migrators that bring a provider's storage into line with a set of collection schemas.
 *
 * - Subclasses implement `migrate()` for a specific backend (e.g. SQL via `SQLMigrator`).
 *
 * @see https://shelving.cc/db/DBMigrator
 */
export abstract class DBMigrator<T extends DBProvider = DBProvider> {
	/**
	 * The database provider whose storage this migrator updates.
	 * @see https://shelving.cc/db/DBMigrator/provider
	 */
	readonly provider: T;

	constructor(provider: T) {
		this.provider = provider;
	}

	/**
	 * Bring the provider's storage into line with the given collection schemas and indexes.
	 *
	 * - Give the indexes declared outside a collection (see `INDEX()`) in the same list. The collection for each one must be in the list too.
	 *
	 * @param declarations The collections whose schemas and indexes (see `Collection.indexes`) the storage should match, and indexes from `INDEX()`.
	 * @throws `RequiredError` if an index from `INDEX()` is on a table that no collection in the list has.
	 * @throws `UnsupportedError` if a schema feature can't be represented by the backend.
	 * @example await migrator.migrate(USERS, POSTS, INDEX("posts", ["owner", "!when"]))
	 * @see https://shelving.cc/db/DBMigrator/migrate
	 */
	abstract migrate(...declarations: ImmutableArray<DBDeclaration>): Promise<void>;
}
