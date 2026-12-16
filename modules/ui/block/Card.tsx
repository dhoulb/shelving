import type { ReactElement } from "react";
import { Clickable, type ClickableProps } from "../button/Clickable.js";
import { type BlockVariants, getBlockClass } from "../style/Block.js";
import { getShadowClass, type ShadowVariants } from "../style/Shadow.js";
import { getStatusClass, type StatusVariants } from "../style/Status.js";
import { getTrimClass } from "../style/Trim.js";
import { getClass, getModuleClass } from "../util/css.js";
import type { ClassProps } from "../util/props.js";
import { useSecondary } from "../util/secondary.js";
import type { BlockElement } from "./Block.js";
import CARD_CSS from "./Card.module.css";

/**
 * Props for `Card` — combines `ClickableProps` (for navigable cards) with colour, status, padding, space, typography, width, and shadow variants.
 *
 * @see https://shelving.cc/ui/CardProps
 */
export interface CardProps extends ClickableProps, StatusVariants, BlockVariants, ShadowVariants, ClassProps {
	/**
	 * Element this `<Card>` renders as, e.g. "header" to output a "<header>"
	 * @default "article"
	 */
	as?: BlockElement | undefined;
	/**
	 * Name of the card's link when `href` or `onClick` is set. The overlay holds it as hidden text, so screen readers read it, and it shows on hover. Use the card's own heading text.
	 * @default "Open"
	 */
	title?: string | undefined;
}

/**
 * Cards are boxed areas for content to sit within.
 * - Rendered as `<article>`  since each card represents a self-contained piece of content (override with `props.as`).
 * - When `href` or `onClick` is set the card becomes navigable: a stretched overlay `<a>` / `<button>` covers the entire card while the children render normally inside.
 * - The overlay holds `title` as visually hidden text, so `title` is the link's accessible name. Set it to the card's heading text.
 * - Real interactive elements inside the card (e.g. inline `<a>` links) stay clickable thanks to `position: relative; z-index: 2` rules in the stylesheet.
 * - When `onSecondary` is set, a right click or a long press anywhere on the card calls it (for example to open the card's menu), and a short tap still opens the card. An element inside with its own `onSecondary` runs in place of the card's.
 * - Accepts a `status` colour and raw `ColorProps` — the card styles the box; lay out its contents however the use case needs.
 * - Trims the outer margins of its first and last children, so its padding is not doubled. Set `trim={false}` to keep them.
 * - Has no drop shadow by default — set `shadow="small"`, `shadow="normal"` or `shadow="large"` to raise a card.
 *
 * @kind component
 * @see https://shelving.cc/ui/Card
 */
export function Card({
	as: Element = "article",
	children,
	href,
	onClick,
	onSecondary,
	title = "Open",
	className,
	...props
}: CardProps): ReactElement {
	// `onSecondary` goes on the whole card, not the overlay, so a long press on the card's content counts too.
	const ref = useSecondary(props.disabled ? undefined : onSecondary);
	const overlay = (href || onClick) && (
		<Clickable title={title} href={href} onClick={onClick} {...props} className={getModuleClass(CARD_CSS, "overlay")}>
			{title}
		</Clickable>
	);
	return (
		<Element
			ref={ref}
			className={getClass(
				getModuleClass(CARD_CSS, "card"), //
				getStatusClass(props),
				getBlockClass({ ...props, trim: props.trim ?? true }),
				getShadowClass(props),
				className,
			)}
		>
			{overlay}
			{overlay ? (
				<div className={getClass(getModuleClass(CARD_CSS, "content"), getTrimClass({ trim: props.trim ?? true }))}>{children}</div>
			) : (
				children
			)}
		</Element>
	);
}
