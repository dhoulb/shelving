import type { ImmutableArray } from "../../util/array.js";
import type { Data } from "../../util/data.js";
import type { Identifier } from "../../util/item.js";
import type { Collection } from "../collection/Collection.js";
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
	 * Bring the provider's storage into line with the given collection schemas and their indexes.
	 *
	 * @param collections The collections whose schemas and indexes (see `Collection.indexes`) the storage should match.
	 * @throws `UnsupportedError` if a schema feature can't be represented by the backend.
	 * @example await migrator.migrate(USERS, POSTS)
	 * @see https://shelving.cc/db/DBMigrator/migrate
	 */
	abstract migrate(...collections: ImmutableArray<Collection<string, Identifier, Data>>): Promise<void>;
}
