import { type ReactElement, type ReactNode, useState } from "react";
import {
	type CurrencyFormatOptions,
	formatCurrency,
	formatNumber,
	formatPercent,
	formatUnit,
	type NumberFormatOptions,
	type PercentFormatOptions,
	type UnitFormatOptions,
} from "../../util/format.js";
import type { Unit } from "../../util/units.js";
import { getClass, getModuleClass } from "../util/css.js";
import type { ClassProps } from "../util/props.js";
import COUNT_CSS from "./Count.module.css";

const COUNT_CLASS = getModuleClass(COUNT_CSS, "count");
const COUNT_CHANGE_CLASS = getModuleClass(COUNT_CSS, "change");

/** Render the formatted text in a `<data>` element, and pop it each time `value` changes (not on the first render). */
function CountData({ value, className, children }: { value: number; children: ReactNode } & ClassProps): ReactElement {
	// Count each change of value, so the inner element gets a new key and its animation plays again.
	const [last, setLast] = useState(value);
	const [changes, setChanges] = useState(0);
	if (value !== last) {
		setLast(value);
		setChanges(changes + 1);
	}
	return (
		<data value={value} className={getClass(COUNT_CLASS, className)}>
			<span key={changes} className={changes ? COUNT_CHANGE_CLASS : undefined}>
				{children}
			</span>
		</data>
	);
}

/**
 * Props for `<Count>`: the `value`, and `formatNumber()` options straight on the props.
 *
 * @see https://shelving.cc/ui/CountProps
 */
export interface CountProps extends NumberFormatOptions, ClassProps {
	/** The number to show. */
	value: number;
}

/**
 * A number that pops each time its value changes, formatted with `formatNumber()`.
 *
 * @kind component
 * @example <Count value={1250} notation="compact" />
 * @see https://shelving.cc/ui/Count
 */
export function Count({ value, className, ...options }: CountProps): ReactElement {
	return (
		<CountData value={value} className={className}>
			{formatNumber(value, options)}
		</CountData>
	);
}

/**
 * Props for `<CountUnit>`: the `value`, the `unit`, and `formatUnit()` options straight on the props.
 *
 * @see https://shelving.cc/ui/CountUnitProps
 */
export interface CountUnitProps extends UnitFormatOptions, ClassProps {
	/** The amount to show. */
	value: number;
	/** The unit, as a `Unit` (its own options apply, as `Unit.format()` does) or a unit reference like `"kilometer"` (as `formatUnit()` takes it). */
	unit: Unit<string> | string;
}

/**
 * An amount of a unit, e.g. `12 km`, that pops each time its value changes, formatted with `Unit.format()` or `formatUnit()`.
 *
 * @kind component
 * @example <CountUnit value={12} unit="kilometer" />
 * @see https://shelving.cc/ui/CountUnit
 */
export function CountUnit({ value, unit, className, ...options }: CountUnitProps): ReactElement {
	return (
		<CountData value={value} className={className}>
			{typeof unit === "string" ? formatUnit(value, unit, options) : unit.format(value, options)}
		</CountData>
	);
}

/**
 * Props for `<CountPercent>`: the `value`, the `total` it is a part of, and `formatPercent()` options straight on the props.
 *
 * @see https://shelving.cc/ui/CountPercentProps
 */
export interface CountPercentProps extends PercentFormatOptions, ClassProps {
	/** The amount of progress, e.g. `50`. */
	value: number;
	/** The whole amount. @default 100 */
	total?: number | undefined;
}

/**
 * A percentage that pops each time its value changes, formatted with `formatPercent()`.
 *
 * @kind component
 * @example <CountPercent value={3} total={4} />
 * @see https://shelving.cc/ui/CountPercent
 */
export function CountPercent({ value, total, className, ...options }: CountPercentProps): ReactElement {
	return (
		<CountData value={value} className={className}>
			{formatPercent(value, total, options)}
		</CountData>
	);
}

/**
 * Props for `<CountCurrency>`: the `value`, the `currency` code, and `formatCurrency()` options straight on the props.
 *
 * @see https://shelving.cc/ui/CountCurrencyProps
 */
export interface CountCurrencyProps extends CurrencyFormatOptions, ClassProps {
	/** The amount of money. */
	value: number;
	/** ISO 4217 currency code, e.g. `"GBP"`. */
	currency: string;
}

/**
 * An amount of money that pops each time its value changes, formatted with `formatCurrency()`.
 *
 * @throws {RequiredError} If `currency` is not a valid currency code.
 * @kind component
 * @example <CountCurrency value={3.99} currency="GBP" />
 * @see https://shelving.cc/ui/CountCurrency
 */
export function CountCurrency({ value, currency, className, ...options }: CountCurrencyProps): ReactElement {
	return (
		<CountData value={value} className={className}>
			{formatCurrency(value, currency, options, CountCurrency)}
		</CountData>
	);
}
