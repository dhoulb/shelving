import { getModuleClass } from "../util/css.js";
import RADIUS_CSS from "./Radius.module.css";

/**
 * Allowed values for border radius for components that support `RadiusVariants`
 * - `none` is square corners. `round` is fully round corners: a pill, or a circle when the element is as wide as it is tall.
 *
 * @see https://shelving.cc/ui/RadiusVariant
 */
export type RadiusVariant = "none" | "xxsmall" | "xsmall" | "small" | "normal" | "large" | "xlarge" | "xxlarge" | "round";

/**
 * Variant props for the corner radius of an element, e.g. `radius="large"`.
 *
 * @see https://shelving.cc/ui/RadiusVariants
 */
export interface RadiusVariants {
	/** Corner radius of the element. */
	radius?: RadiusVariant | undefined;
}

/**
 * Get the corner-radius class for a component from its `radius` variant prop.
 *
 * @returns The radius class string, or `undefined` when no `radius` is set.
 * @example getRadiusClass({ radius: "large" }) // "radius-large"
 * @see https://shelving.cc/ui/getRadiusClass
 */
export function getRadiusClass({ radius }: RadiusVariants): string | undefined {
	return radius && getModuleClass(RADIUS_CSS, `radius-${radius}`);
}
