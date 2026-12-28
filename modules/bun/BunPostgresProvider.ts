import { SQL } from "bun";
import type { Collection } from "../db/collection/Collection.js";
import { PostgresProvider, SQLFragment } from "../db/index.js";
import type { DBProvider } from "../db/provider/DBProvider.js";
import { UnsupportedError } from "../error/UnsupportedError.js";
import type { ImmutableArray } from "../util/array.js";
import { getDelay } from "../util/async.js";
import type { Data } from "../util/data.js";
import type { Identifier, Item } from "../util/item.js";
import type { Query } from "../util/query.js";
import { getRandom } from "../util/random.js";

// Constants.
const TRANSACTION_ATTEMPTS = 5;
const RETRYABLE_SQLSTATES = ["40001", "40P01"]; // Serialization failure and deadlock.

/**
 * PostgreSQL database provider backed by Bun's built-in `Bun.SQL` driver.
 *
 * Implements the `PostgresProvider` SQL abstraction by executing tagged-template queries against a `Bun.SQL` connection.
 * - Identifiers are escaped through `Bun.SQL`'s own `sql()` helper rather than naive string quoting, which is more secure.
 * - Supports transactions via `transact()` — the callback runs in a `SERIALIZABLE` Postgres transaction, and contention aborts are retried automatically.
 * - `reserve()` reserves one connection from the pool for the callback, e.g. so `PostgresMigrator` can hold a session lock.
 * - Requires the `bun` peer dependency and a running Bun environment.
 *
 * @see https://shelving.cc/bun/BunPostgresProvider
 */
export class BunPostgresProvider<I extends Identifier = Identifier, T extends Data = Data> extends PostgresProvider<I, T> {
	private _sql: SQL;

	constructor(sql: SQL) {
		super();
		this._sql = sql;
	}

	/** Composes via `SQLFragment` (which flattens embedded fragments at construction), since `Bun.SQL` would otherwise bind them as `$n` parameters. */
	override exec<X extends Data>(strings: TemplateStringsArray, ...values: ImmutableArray<unknown>): Promise<ImmutableArray<X>> {
		const flat = new SQLFragment(strings, values);
		return this._sql(_getTemplateStrings(flat.strings), ...flat.values);
	}

	/** Escapes the identifier via `Bun.SQL`'s first-class `sql()` wrapping rather than manual quoting, which is more secure. */
	override sqlIdentifier(name: string): SQLFragment {
		return this.sql`${this._sql(name)}`;
	}

	/** Coerces the count to a number, since `Bun.SQL` returns Postgres's 64-bit `COUNT(*)` as a string. */
	override async countQuery<II extends I, TT extends T>(
		collection: Collection<string, II, TT>,
		query?: Query<Item<II, TT>>,
	): Promise<number> {
		return Number.parseInt((await super.countQuery(collection, query)).toString(), 10);
	}

	/** Reserve one connection from the `Bun.SQL` pool for the callback, and release it when the callback ends. */
	override async reserve<X>(callback: (provider: this) => Promise<X>): Promise<X> {
		const reserved = await this._sql.reserve();
		try {
			// A copy of this provider that inherits everything from it, but sends its queries on the reserved connection.
			const provider: this = Object.create(this, { _sql: { value: reserved } });
			return await callback(provider);
		} finally {
			await reserved.release();
		}
	}

	/**
	 * Runs the callback in a `SERIALIZABLE` Postgres transaction via `Bun.SQL`'s `begin()` — resolving commits, throwing rolls back and rethrows.
	 * - Retries the whole callback (up to 5 attempts, with jittered exponential backoff) when Postgres aborts it for contention (serialization failure or deadlock), so the callback must have no side effects other than through its provider.
	 */
	override async transact<X>(callback: (provider: DBProvider<I, T>) => Promise<X>): Promise<X> {
		let aborted: unknown;
		for (let attempt = 0; attempt < TRANSACTION_ATTEMPTS; attempt++) {
			// Back off with jitter before each retry so contending transactions de-synchronise instead of re-aborting each other in lockstep.
			if (attempt) await getDelay(getRandom(0, 100 * 2 ** attempt));
			try {
				return await this._sql.begin("isolation level serializable", tx => callback(new _BunPostgresTransaction<I, T>(tx)));
			} catch (thrown) {
				if (!_isRetryableError(thrown)) throw thrown;
				aborted = thrown; // Retry the transaction after contention.
			}
		}
		throw aborted;
	}
}

/** Transaction-scoped provider for `BunPostgresProvider.transact()` — every query runs on the transaction's reserved connection. */
class _BunPostgresTransaction<I extends Identifier, T extends Data> extends BunPostgresProvider<I, T> {
	/** Not supported inside a transaction — always throws `UnsupportedError`. */
	override transact<X>(callback: (provider: DBProvider<I, T>) => Promise<X>): Promise<X> {
		throw new UnsupportedError("BunPostgresProvider does not support nested transactions", {
			provider: this,
			received: callback,
			caller: this.transact,
		});
	}
}

/** Is a thrown value a Postgres contention abort that a fresh transaction attempt may resolve? */
function _isRetryableError(thrown: unknown): boolean {
	return thrown instanceof SQL.PostgresError && RETRYABLE_SQLSTATES.includes(thrown.errno ?? thrown.code);
}

/** Convert a strings array into the `TemplateStringsArray` shape `Bun.SQL` expects. */
function _getTemplateStrings(strings: ImmutableArray<string>): TemplateStringsArray {
	const raw = [...strings];
	// `raw` must not be enumerable: newer Bun versions refuse a template object with an enumerable `raw`.
	return Object.defineProperty(raw, "raw", { value: raw }) as unknown as TemplateStringsArray;
}
