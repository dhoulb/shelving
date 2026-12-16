import type { ReactElement } from "react";
import { getClass, getModuleClass } from "../util/css.js";
import type { ClassProps } from "../util/props.js";
import LOADING_CSS from "./Loading.module.css";

const LOADING_TRACK_CLASS = getModuleClass(LOADING_CSS, "track");
const LOADING_INDICATOR_CLASS = getModuleClass(LOADING_CSS, "indicator");
const LOADING_SPINNER_CLASS = getModuleClass(LOADING_CSS, "spinner");

/**
 * Animated loading spinner shaped like a Heroicon — a faint track plus a rotating indicator arc.
 *
 * - Self-contained inline SVG; a CSS animation turns the indicator, and turns it slower under `prefers-reduced-motion`.
 * - The track and indicator paint from scaled steps of the current tint ladder (`--tint-70` / `--tint-80`), so their colour follows whatever tint `<Icon>` (or an ancestor) sets.
 * - Takes only `className` like the Heroicons, so it slots straight into `<Icon icon={Loading} />` to pick up icon sizing, colour, and centring.
 *
 * @kind component
 * @see https://shelving.cc/ui/Loading
 */
export function Loading({ className }: ClassProps): ReactElement {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 24 24"
			xmlns="http://www.w3.org/2000/svg"
			className={getClass(className) || undefined}
			data-slot="icon"
		>
			<title>Loading...</title>
			<circle className={LOADING_TRACK_CLASS} cx="12" cy="12" r="9" pathLength="100" />
			<g className={LOADING_SPINNER_CLASS}>
				<circle className={LOADING_INDICATOR_CLASS} cx="12" cy="12" r="9" pathLength="100" />
			</g>
		</svg>
	);
}
