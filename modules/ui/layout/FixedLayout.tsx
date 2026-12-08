import type { ReactElement } from "react";
import { getModuleClass } from "../util/css.js";
import type { OptionalChildProps } from "../util/props.js";
import LAYOUT_CSS from "./FixedLayout.module.css";

const LAYOUT_CLASS = getModuleClass(LAYOUT_CSS, "layout");

/**
 * Props for `<FixedLayout>`: the content slot `children`.
 *
 * @see https://shelving.cc/ui/FixedLayoutProps
 */
export interface FixedLayoutProps extends OptionalChildProps {}

/**
 * Layout with no chrome: the whole screen is one content slot.
 * - It gives a slot at least the height of the screen, inside the safe areas, and the document scrolls. It does not centre.
 * - With a `<Scroll vertical cover main>` in the slot, it is a fixed frame, and only that box scrolls. Used for e.g. log-in and error screens, and full-screen pages.
 *
 * @kind component
 * @see https://shelving.cc/ui/FixedLayout
 */
export function FixedLayout({ children }: FixedLayoutProps): ReactElement {
	return <main className={LAYOUT_CLASS}>{children}</main>;
}
