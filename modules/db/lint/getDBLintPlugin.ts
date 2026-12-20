import { RequiredError } from "../../error/RequiredError.js";
import { ValueError } from "../../error/ValueError.js";
import type { ImmutableArray } from "../../util/array.js";
import type { Data } from "../../util/data.js";
import type { ImmutableDictionary } from "../../util/dictionary.js";
import type { Identifier } from "../../util/item.js";
import type { Query } from "../../util/query.js";
import { Collection, type DBDeclaration, type DBTable, getDBTables } from "../collection/Collection.js";
import { formatDBIndexKeys, getDBQueryIndex, isDBIndex, isDBQueryIndexed } from "../collection/DBIndex.js";
import { getDBJoins } from "../collection/join.js";

// Constants.
const _RULE = "query-index";
const _METHODS: ReadonlySet<string> = new Set(["getQuery", "getQuerySequence", "countQuery", "setQuery", "updateQuery", "deleteQuery"]);
const _FUNCTIONS: ReadonlySet<string> = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"]);
const _VECTOR = new Float32Array([1]);

/** A node of the ESTree syntax tree that `bun lint` and ESLint give a rule, with the few props this rule reads. */
interface _Node {
	readonly type: string;
	readonly parent?: _Node | undefined;
	readonly [key: string]: unknown;
}

/** The context that `bun lint` and ESLint give a rule. */
interface _Context {
	report(report: { node: _Node; message: string }): void;
	readonly sourceCode: { getScope(node: _Node): _Scope };
}

/** A scope, with the variables it can see. */
interface _Scope {
	readonly set: ReadonlyMap<string, { readonly defs: ImmutableArray<{ readonly type: string; readonly node: _Node }> }>;
	readonly upper: _Scope | null;
}

/**
 * Lint rule in the shape that `bun lint` and ESLint plugins use.
 *
 * @see https://shelving.cc/db/DBLintRule
 */
export interface DBLintRule {
	readonly meta: { readonly type: "problem"; readonly docs: { readonly description: string } };
	create(context: _Context): { readonly [type: string]: (node: _Node) => void };
}

/**
 * Lint plugin in the shape that `bun lint` and ESLint read from the `plugins` of `eslint.config.js`.
 *
 * @see https://shelving.cc/db/DBLintPlugin
 */
export interface DBLintPlugin {
	readonly meta: { readonly name: string };
	readonly rules: { readonly [_RULE]: DBLintRule };
}

/**
 * Options for `getDBLintPlugin()`.
 *
 * @see https://shelving.cc/db/DBLintOptions
 */
export interface DBLintOptions {
	/**
	 * Can the database filter through joins (e.g. `"user.status"` in `getJoinedQuery()`)? Set it to `false` for a database that can not, e.g. Firestore, so the rule reports each filter through a join.
	 * @default true
	 */
	readonly joinFilters?: boolean | undefined;
}

/**
 * Get a lint plugin whose `query-index` rule checks each query in the code against the declared indexes, before the code runs.
 *
 * - Give it the exports of the module that declares your collections, e.g. `import * as COLLECTIONS from "./collections.ts"`. It finds each `Collection` by its export name, and each index from `INDEX()`.
 * - It checks the query given to any method or function whose name ends in `Query` (e.g. `getQuery()`, `countQuery()`, `deleteQuery()`, or your own `getPagedQuery()`): the argument after the first collection constant. It also checks the object that a function with a `CollectionQuery<typeof X>` return type returns, and the object given to a variable with that type.
 * - It uses the same rules as `ConstraintsDBProvider` (see `getDBQueryIndex()` and `isDBQueryIndexed()`), and reports the `INDEX()` that a query needs.
 * - It reads the keys and `$order` of a query, never its values. So it reports a query that it can not read: a spread, a computed key, an `$order` that is not a string, or a query from a parameter.
 * - It reports a function with a `Query<T>` return type that names no collection. `Query<CollectionItem<typeof X>>` names `X`.
 * - It reads the `$join` of a `getJoinedQuery()` query (see `getDBJoins()`). It checks the filters on the base collection as one query, and the filters through each reverse join as a query on that join's collection, with the join's prop. A forward join reads its items by id, so it needs no index. With `joinFilters: false` it reports each filter through a join.
 *
 * @param exports The exports of the module that declares the collections, and any indexes from `INDEX()`.
 * @returns The plugin, with one rule, `query-index`.
 * @throws `RequiredError` if an index from `INDEX()` is on a table that no collection in the exports has.
 * @see https://shelving.cc/db/getDBLintPlugin
 */
export function getDBLintPlugin(exports: ImmutableDictionary<unknown>, { joinFilters = true }: DBLintOptions = {}): DBLintPlugin {
	const names = new Map<string, Collection<string, Identifier, Data>>();
	const declarations: DBDeclaration[] = [];
	for (const [name, value] of Object.entries(exports)) {
		if (value instanceof Collection) {
			names.set(name, value);
			declarations.push(value);
		} else if (isDBIndex(value)) declarations.push(value);
	}
	const tables = new Map(getDBTables(declarations, getDBLintPlugin).map(table => [table.collection.name, table]));
	const rule: DBLintRule = {
		meta: { type: "problem", docs: { description: "Check each query against the declared indexes." } },
		create(context) {
			const checker = new _Checker(context, names, tables, joinFilters);
			return {
				CallExpression: node => checker.checkCall(node),
				ReturnStatement: node => checker.checkReturn(node),
				ArrowFunctionExpression: node => checker.checkArrow(node),
				VariableDeclarator: node => checker.checkVariable(node),
			};
		},
	};
	return { meta: { name: "shelving" }, rules: { [_RULE]: rule } };
}

/** Checks the queries in one file. */
class _Checker {
	private readonly _context: _Context;
	private readonly _names: ReadonlyMap<string, Collection<string, Identifier, Data>>;
	private readonly _tables: ReadonlyMap<string, DBTable>;
	private readonly _joinFilters: boolean;

	constructor(
		context: _Context,
		names: ReadonlyMap<string, Collection<string, Identifier, Data>>,
		tables: ReadonlyMap<string, DBTable>,
		joinFilters: boolean,
	) {
		this._context = context;
		this._names = names;
		this._tables = tables;
		this._joinFilters = joinFilters;
	}

	/** Check a call to a query method or function, e.g. `db.getQuery(POSTS, { owner })` or `getPagedQuery(db, POSTS, { owner })`. */
	checkCall(node: _Node): void {
		const callee = node.callee as _Node;
		const name = _getName(callee.type === "MemberExpression" ? (callee.property as _Node) : callee) ?? "";
		if (!name.endsWith("Query")) return;
		const args = node.arguments as ImmutableArray<_Node>;
		// The query is the argument after the first collection constant.
		const i = args.findIndex(arg => arg.type === "Identifier" && this._names.has(arg.name as string));
		if (i >= 0) {
			const query = args[i + 1];
			const collection = this._names.get(args[i]?.name as string);
			if (query && collection) this._checkQueryArgument(collection, query);
			return;
		}
		// A query method with a collection from a variable: only a query that needs no index can be checked.
		const [first, arg] = args;
		const query = arg && _unwrap(arg);
		if (!_METHODS.has(name) || callee.type !== "MemberExpression" || !first || first.type === "ObjectExpression" || !query) return;
		if (query.type !== "ObjectExpression") this._report(query, "Query needs a collection constant, so its index can be checked");
		else if (this._getQuery(query)) this._report(query, "Query needs a collection constant, so its index can be checked");
	}

	/** Check the object that a function with a `CollectionQuery<typeof X>` return type returns. */
	checkReturn(node: _Node): void {
		const argument = node.argument as _Node | null;
		if (!argument) return;
		const fn = _getFunction(node);
		const collection = fn && this._getReturnCollection(fn);
		if (collection) this._checkQueryValue(collection, argument);
	}

	/** Check the body of an arrow function with an expression body, e.g. `(): CollectionQuery<typeof POSTS> => ({ owner })`. */
	checkArrow(node: _Node): void {
		const body = node.body as _Node;
		if (body.type === "BlockStatement") return;
		const collection = this._getReturnCollection(node);
		if (collection) this._checkQueryValue(collection, body);
	}

	/** Check the value of a variable with a `CollectionQuery<typeof X>` type. */
	checkVariable(node: _Node): void {
		const id = node.id as _Node;
		const init = node.init as _Node | null;
		const collection = this._getTypeCollection(id, id.typeAnnotation as _Node | undefined);
		if (collection && init) this._checkQueryValue(collection, init);
	}

	/** Get the collection that a function's `CollectionQuery<typeof X>` return type names, and report a plain `Query<T>` return type. */
	private _getReturnCollection(fn: _Node): Collection<string, Identifier, Data> | undefined {
		return this._getTypeCollection(fn, fn.returnType as _Node | undefined);
	}

	/** Get the collection that a `CollectionQuery<typeof X>` or `Query<CollectionItem<typeof X>>` type annotation names, and report a `Query<T>` type that names none. */
	private _getTypeCollection(node: _Node, annotation: _Node | undefined): Collection<string, Identifier, Data> | undefined {
		const type = annotation?.typeAnnotation as _Node | undefined;
		if (type?.type !== "TSTypeReference") return;
		const name = _getName(type.typeName as _Node);
		if (name !== "Query" && name !== "CollectionQuery") return;
		const query = name === "Query" ? _getTypeArgument(_getTypeArgument(type), "CollectionItem") : _getTypeArgument(type);
		const exprName = query?.type === "TSTypeQuery" ? (query.exprName as _Node) : undefined;
		const collection = exprName?.type === "Identifier" ? this._names.get(exprName.name as string) : undefined;
		if (!collection) this._report(node, "Query type needs to name a declared collection: use CollectionQuery<typeof COLLECTION>");
		return collection;
	}

	/** Check a query given to a query method: an object, a call to a query function, or a variable that holds one. */
	private _checkQueryArgument(collection: Collection<string, Identifier, Data>, node: _Node): undefined {
		if (node.type === "CallExpression") return; // A query function is checked where it returns its query.
		if (node.type === "Identifier") {
			const def = _getDefinition(this._context.sourceCode.getScope(node), node.name as string);
			if (def?.type === "Variable") {
				const declarator = def.node;
				const id = declarator.id as _Node;
				if ((id.typeAnnotation as _Node | undefined)?.typeAnnotation) return; // A typed variable is checked where it is set.
				const init = declarator.init as _Node | null;
				if (init) return this._checkQueryArgument(collection, init);
			}
			return this._report(
				node,
				"Query from a parameter or import can not be checked: write it out here, or get it from a CollectionQuery function",
			);
		}
		this._checkQueryValue(collection, node);
	}

	/** Check a query object, or each branch of `a ? b : c`. */
	private _checkQueryValue(collection: Collection<string, Identifier, Data>, raw: _Node): undefined {
		const node = _unwrap(raw);
		if (node.type === "ConditionalExpression") {
			this._checkQueryValue(collection, node.consequent as _Node);
			this._checkQueryValue(collection, node.alternate as _Node);
			return;
		}
		if (node.type === "CallExpression") return; // Another query function is checked where it returns its query.
		if (node.type !== "ObjectExpression")
			return this._report(node, "Query needs to be an object written out here, so its index can be checked");
		const query = this._readQuery(node);
		if (!query) return;
		const join = (node.properties as ImmutableArray<_Node>).find(
			prop => prop.type === "Property" && _getName(prop.key as _Node) === "$join",
		);
		if (!join) return this._checkIndex(node, collection, query);
		const joins = this._getJoins(join.value as _Node);
		if (!joins) return;
		try {
			const split = getDBJoins(collection, joins, query);
			this._checkIndex(node, collection, split.query);
			for (const { alias, collection: target, reverse, query: filters } of split.joins) {
				if (!Object.keys(filters).length) continue;
				if (!this._joinFilters)
					this._report(node, `Query on "${collection.name}" filters through join "${alias}", which this database can not do`);
				else if (reverse)
					this._checkIndex(node, target, { ...filters, [reverse.array ? `${reverse.prop}[]` : reverse.prop]: "x" } as Query);
			}
		} catch (thrown) {
			if (thrown instanceof RequiredError || thrown instanceof ValueError) return this._report(node, thrown.message);
			throw thrown;
		}
	}

	/** Check that a declared index serves a query on a collection, or report the index it needs. */
	private _checkIndex(node: _Node, collection: Collection<string, Identifier, Data>, query: Query): undefined {
		let need: ReturnType<typeof getDBQueryIndex>;
		try {
			need = getDBQueryIndex(query);
		} catch (thrown) {
			if (thrown instanceof RequiredError) return this._report(node, thrown.message);
			throw thrown;
		}
		if (!need) return;
		const table = this._tables.get(collection.name);
		const unindexed = collection.unindexed;
		const exact = [...need.equal, ...need.sequence].some(({ key }) => key.join(".") in unindexed);
		if (table && isDBQueryIndexed(table.indexes, need, exact)) return;
		const keys = formatDBIndexKeys([...need.equal, ...need.sequence]);
		this._report(
			node,
			`Query on "${collection.name}" needs an index: INDEX("${collection.name}", [${keys.map(k => JSON.stringify(k)).join(", ")}])`,
		);
	}

	/** Read the `$join` of a query, written out as an object of path strings and `[COLLECTION, "prop", "path"?]` arrays, or report why it can not. */
	private _getJoins(node: _Node): ImmutableDictionary<string | ImmutableArray<unknown>> | undefined {
		const message = 'Query $join needs each join written out here: a path string, or [COLLECTION, "prop", "path"?]';
		const value = _unwrap(node);
		if (value.type !== "ObjectExpression") return this._report(value, message);
		const joins: { [alias: string]: string | ImmutableArray<unknown> } = {};
		for (const prop of value.properties as ImmutableArray<_Node>) {
			const name = prop.type === "Property" && !prop.computed ? _getName(prop.key as _Node) : undefined;
			const join = name === undefined ? undefined : _unwrap(prop.value as _Node);
			if (name === undefined || !join) return this._report(prop, message);
			if (join.type === "Literal" && typeof join.value === "string") joins[name] = join.value;
			else if (join.type === "ArrayExpression") {
				const [first, ...rest] = join.elements as ImmutableArray<_Node | null>;
				const target = first?.type === "Identifier" ? this._names.get(first.name as string) : undefined;
				const strings = rest.map(e => (e?.type === "Literal" && typeof e.value === "string" ? e.value : undefined));
				if (!target || !strings.length || strings.length > 2 || strings.includes(undefined)) return this._report(prop, message);
				joins[name] = [target, ...strings];
			} else return this._report(prop, message);
		}
		return joins;
	}

	/** Read the keys and `$order` of a query object, or report why it can not, and return `null` for a query that needs no index. */
	private _getQuery(node: _Node): Query | undefined | null {
		const query = this._readQuery(node);
		if (!query) return query;
		try {
			return getDBQueryIndex(query) ? query : null;
		} catch (thrown) {
			if (thrown instanceof RequiredError) return this._report(node, thrown.message);
			throw thrown;
		}
	}

	/** Read the keys and `$order` of a query object into a query with placeholder values, or report why it can not, and return `undefined`. */
	private _readQuery(node: _Node): Query | undefined {
		const query: { [key: string]: unknown } = {};
		for (const prop of node.properties as ImmutableArray<_Node>) {
			if (prop.type !== "Property")
				return this._report(prop, "Query can not use a spread: write each key out, so its index can be checked");
			const key = prop.key as _Node;
			const name = prop.computed ? (key.type === "Literal" && typeof key.value === "string" ? key.value : undefined) : _getName(key);
			if (name === undefined) return this._report(prop, "Query key needs to be written out, so its index can be checked");
			if (name === "$limit" || name === "$join") continue;
			if (name === "$order") {
				const order = _getOrder(prop.value as _Node);
				if (!order) return this._report(prop, "Query $order needs to be a string, or an array of strings, written out here");
				query.$order = order;
			} else query[name] = name.endsWith("~") ? _VECTOR : "x";
		}
		return query as Query;
	}

	private _report(node: _Node, message: string): undefined {
		this._context.report({ node, message });
		return undefined;
	}
}

/** Get the expression inside `x as T` or `x satisfies T`. */
function _unwrap(node: _Node): _Node {
	return node.type === "TSAsExpression" || node.type === "TSSatisfiesExpression" ? _unwrap(node.expression as _Node) : node;
}

/** Get the name of an identifier, or the value of a string literal key. */
function _getName(node: _Node): string | undefined {
	if (node.type === "Identifier") return node.name as string;
	if (node.type === "Literal" && typeof node.value === "string") return node.value;
	return undefined;
}

/** Get the value of an `$order` written out as a string or an array of strings. */
function _getOrder(node: _Node): string | ImmutableArray<string> | undefined {
	if (node.type === "Literal" && typeof node.value === "string") return node.value;
	if (node.type !== "ArrayExpression") return undefined;
	const order: string[] = [];
	for (const element of node.elements as ImmutableArray<_Node | null>) {
		if (element?.type !== "Literal" || typeof element.value !== "string") return undefined;
		order.push(element.value);
	}
	return order;
}

/** Get the first type argument of a type reference, e.g. `X` in `Query<X>`, if the reference has the given name. */
function _getTypeArgument(type: _Node | undefined, name?: string): _Node | undefined {
	if (type?.type !== "TSTypeReference" || (name !== undefined && _getName(type.typeName as _Node) !== name)) return undefined;
	const args = (type.typeArguments ?? type.typeParameters) as _Node | undefined;
	return ((args?.params ?? []) as ImmutableArray<_Node>)[0];
}

/** Get the function that a node is in, or `undefined` if it is in none. */
function _getFunction(node: _Node): _Node | undefined {
	for (let parent = node.parent; parent; parent = parent.parent) if (_FUNCTIONS.has(parent.type)) return parent;
	return undefined;
}

/** Find where a name is defined, from a scope up. */
function _getDefinition(scope: _Scope | null, name: string): { readonly type: string; readonly node: _Node } | undefined {
	for (let s = scope; s; s = s.upper) {
		const variable = s.set.get(name);
		if (variable) return variable.defs[0];
	}
	return undefined;
}
