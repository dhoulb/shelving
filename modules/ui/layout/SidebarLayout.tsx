import { type ReactElement, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { CloseIcon } from "shelving/icon/CloseIcon";
import { MenuIcon } from "shelving/icon/MenuIcon";
import { getFirstFocusable } from "../../util/focus.js";
import { getButtonClass } from "../button/Button.js";
import { requireMetaURL } from "../misc/MetaContext.js";
import { getClass, getModuleClass } from "../util/css.js";
import type { OptionalChildProps } from "../util/props.js";
import LAYOUT_CSS from "./SidebarLayout.module.css";

const LAYOUT_SIDEBAR_CLASS = getModuleClass(LAYOUT_CSS, "sidebar");
const LAYOUT_CONTENT_CLASS = getModuleClass(LAYOUT_CSS, "content");
const LAYOUT_TOGGLE_CLASS = getModuleClass(LAYOUT_CSS, "toggle");
const LAYOUT_OVERLAY_CLASS = getModuleClass(LAYOUT_CSS, "overlay");
const LAYOUT_MAIN_CLASS = getModuleClass(LAYOUT_CSS, "main");
const LAYOUT_OPEN_CLASS = getModuleClass(LAYOUT_CSS, "open");
const LAYOUT_RIGHT_CLASS = getModuleClass(LAYOUT_CSS, "right");

/** Media query for a narrow screen, where the sidebar is a drawer. Matches the `@media` rule in `SidebarLayout.module.css`. */
const LAYOUT_NARROW_QUERY = "(max-width: 48rem)";

/**
 * Props for `<SidebarLayout>` — the `sidebar` column content, main `children`, and a `right` placement flag.
 *
 * @see https://shelving.cc/ui/SidebarLayoutProps
 */
export interface SidebarLayoutProps extends OptionalChildProps {
	/** Content rendered in the fixed-width side column. */
	sidebar: ReactNode;
	/** Render the sidebar on the right rather than the left. */
	right?: boolean | undefined;
}

/**
 * Layout with a fixed-width side column (typically navigation) next to a content slot.
 * - The sidebar is rendered as `<nav>` — it almost always contains the page's primary navigation.
 * - On narrow viewports the sidebar becomes an off-canvas drawer toggled by a single menu button that switches between a burger and a close icon.
 * - While the drawer is open an overlay dims the rest of the page; clicking the overlay closes the drawer.
 * - The closed drawer is hidden, so keyboard and screen reader users cannot reach its links.
 * - Opening the drawer moves focus into it. `Escape` or the overlay closes it and moves focus back to the menu button.
 * - Inside a `<Navigation>` the drawer closes itself whenever the route changes (e.g. tapping a sidebar link).
 * - The document scrolls, and the sidebar sticks to the screen. With a `<Scroll vertical cover main>` in the slot (inside `<RouteCache>`), it is a fixed frame, and each page scrolls in its own box. The sidebar stays outside the cache, so it keeps its own state and scroll.
 *
 * @kind component
 * @see https://shelving.cc/ui/SidebarLayout
 */
export function SidebarLayout({ sidebar, children, right = false }: SidebarLayoutProps): ReactElement {
	const { path } = requireMetaURL();
	const [open, setOpen] = useState(false);
	const [narrow, setNarrow] = useState(false);
	const id = useId();
	const navRef = useRef<HTMLElement>(null);
	const toggleRef = useRef<HTMLButtonElement>(null);

	// Close the drawer whenever navigation changes the URL — covers tapping a link inside the sidebar.
	useEffect(() => {
		if (path) setOpen(false);
	}, [path]);

	// Follow the narrow-screen media query, so the closed drawer is `inert` only while the sidebar is a drawer.
	useEffect(() => {
		const query = window.matchMedia(LAYOUT_NARROW_QUERY);
		const onChange = () => setNarrow(query.matches);
		onChange();
		query.addEventListener("change", onChange);
		return () => query.removeEventListener("change", onChange);
	}, []);

	// Close the drawer and move focus back to the menu button, so focus does not stay on a hidden element.
	const close = () => {
		setOpen(false);
		toggleRef.current?.focus({ preventScroll: true });
	};

	// Close the open drawer on `Escape`, and move focus back to the menu button.
	// Ignore `Escape` in a `<dialog>` opened from the drawer (it closes only the dialog), and an event something else already handled.
	useEffect(() => {
		if (!open) return;
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape" && !e.defaultPrevented && !(e.target instanceof Element && e.target.closest("dialog"))) {
				setOpen(false);
				toggleRef.current?.focus({ preventScroll: true });
			}
		};
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	}, [open]);

	// When the drawer opens, move focus into it.
	// Only the menu button opens the drawer, so this runs only after a press of that button.
	// Wait two frames before focus: an element with `transition: all` (such as a menu link) stays hidden for the first frame of its `visibility` transition, and a hidden element cannot take focus.
	// `preventScroll` stops the browser scrolling to the focused element while the drawer slides in.
	useEffect(() => {
		if (!open) return;
		let frame = requestAnimationFrame(() => {
			frame = requestAnimationFrame(() => {
				const nav = navRef.current;
				if (nav) (getFirstFocusable(nav) ?? nav).focus({ preventScroll: true });
			});
		});
		return () => cancelAnimationFrame(frame);
	}, [open]);

	// DOM order is always sidebar → content → overlay; the `right` variant flips the visual column order in CSS, so the markup never reshuffles.
	return (
		<main className={getClass(LAYOUT_MAIN_CLASS, right && LAYOUT_RIGHT_CLASS)}>
			<nav
				ref={navRef}
				id={id}
				tabIndex={-1} // Lets the drawer itself take focus when it holds nothing focusable. It is not in the tab order.
				inert={narrow && !open} // The closed drawer is hidden too, but a child with its own `visibility` transition (such as a menu link) stays visible for a moment after the drawer hides.
				className={getClass(
					LAYOUT_SIDEBAR_CLASS, //
					open && LAYOUT_OPEN_CLASS,
				)}
			>
				{sidebar}
			</nav>
			{/* The content slot is a positioned box: the app fills it with `<Scroll vertical cover>` inside `<RouteCache>`. The menu toggle floats above it. */}
			<div className={LAYOUT_CONTENT_CLASS}>
				<div className={LAYOUT_TOGGLE_CLASS}>
					{/* A plain `<button>` with the `<Button>` classes, so it can carry `aria-expanded` and `aria-controls`. */}
					<button
						ref={toggleRef}
						type="button"
						className={getButtonClass({})}
						title={open ? "Close menu" : "Show menu"}
						aria-expanded={open}
						aria-controls={id}
						onClick={() => setOpen(o => !o)}
					>
						{open ? <CloseIcon /> : <MenuIcon />}
					</button>
				</div>
				{children}
			</div>
			{/* Overlay is always mounted (on narrow viewports) so it can fade both in and out via the `open` class — a conditionally-mounted element can't animate on the way out. */}
			<button type="button" className={getClass(LAYOUT_OVERLAY_CLASS, open && LAYOUT_OPEN_CLASS)} aria-label="Close menu" onClick={close} />
		</main>
	);
}
