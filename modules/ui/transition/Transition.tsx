/// <reference types="react/canary" />
import { type ReactElement, ViewTransition } from "react";
import { getClass, getModuleClass } from "../util/css.js";
import type { ChildProps } from "../util/props.js";
import TRANSITION_CSS from "./Transition.module.css";

const TRANSITION_OVERLAY_CLASS = getModuleClass(TRANSITION_CSS, "overlay");
const TRANSITION_SHARED_CLASS = getModuleClass(TRANSITION_CSS, "shared");

/**
 * Variant props shared by every transition component.
 *
 * @see https://shelving.cc/ui/TransitionVariants
 */
export interface TransitionVariants {
	/** Render this transition above other transitions (z-index: 100 on the group). */
	overlay?: boolean | undefined;
}

/**
 * React props for `<Transition>` component.
 *
 * @see https://shelving.cc/ui/TransitionProps
 */
export interface TransitionProps extends ChildProps, TransitionVariants {
	/**
	 * Name of a part that two pages share, so it stays still while the pages slide (for example `"app-layout-nav"` for the tab bar).
	 * - Both pages have a part with this name: the old part turns into the new one in place, above the sliding pages.
	 * - Only one page has it: it is part of its page, and slides with it.
	 * - With a name and no classes, it animates nothing of its own.
	 * - Each name must be unique on one page.
	 */
	name?: string | undefined;
	/** The default CSS class. */
	default?: string | undefined;
	/** The CSS class to apply when the transition is moving forward. */
	forward?: string | undefined;
	/** The CSS class to apply when the transition is moving backward. */
	back?: string | undefined;
}

/**
 * Wrap children in a React View Transition, applying the configured transition classes.
 *
 * - Allows known view transition types in `TransitionClasses` (`default`/`forward`/`back`) to be overridden.
 *   - These must correspond to a `::view-transition(.className)` that is set in CSS.
 * - Supports variant classes, e.g. `<Transition overlay>` applies `::view-transition-group(.overlay)` from `Transition.module.css`.
 * - With a `name`, it marks a part that stays still while the pages around it slide (see `TransitionProps.name`).
 *
 * @kind component
 * @returns A `<ViewTransition>` element wrapping the children.
 * @see https://shelving.cc/ui/Transition
 */
export function Transition({ children, name, default: d, forward = d, back = d, overlay = false }: TransitionProps): ReactElement {
	const overlayClass = overlay && TRANSITION_OVERLAY_CLASS;
	// A named part with no classes of its own does nothing on its own: it only pairs with the same name on the other page.
	const classes =
		name && d === undefined && forward === undefined && back === undefined
			? "none"
			: { default: getClass(d, overlayClass), forward: getClass(forward, overlayClass), back: getClass(back, overlayClass) };
	if (!name) return <ViewTransition default={classes}>{children}</ViewTransition>;
	return (
		<ViewTransition name={name} default={classes} share={getClass(TRANSITION_SHARED_CLASS, overlayClass)}>
			{children}
		</ViewTransition>
	);
}
