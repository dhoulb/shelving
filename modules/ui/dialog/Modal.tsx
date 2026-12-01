import { type MouseEvent, type ReactElement, use, useRef } from "react";
import { getIndentClass, type IndentVariants } from "../style/Indent.js";
import { getPaddingClass, type PaddingVariants } from "../style/Padding.js";
import { getRadiusClass, type RadiusVariants } from "../style/Radius.js";
import { getShadowClass, type ShadowVariants } from "../style/Shadow.js";
import { getTrimClass } from "../style/Trim.js";
import { type SwipeDirection, useSwipe } from "../transition/useSwipe.js";
import { getClass, getModuleClass } from "../util/css.js";
import type { ClassProps, OptionalChildProps } from "../util/props.js";
import { requestDialogClose } from "./Dialog.js";
import { DialogControlContext } from "./DialogControl.js";
import styles from "./Modal.module.css";

/**
 * Variant props for `<Modal>` — pin the panel to one edge of the screen.
 *
 * - Set one of `top`, `right`, `bottom`, or `left`. Without one, the panel is centred.
 * - If more than one is set, the first in the order `top`, `right`, `bottom`, `left` wins.
 *
 * @see https://shelving.cc/ui/ModalVariants
 */
export interface ModalVariants {
	/** Pin the panel to the top edge, full width, and slide it in from the top. */
	top?: boolean | undefined;
	/** Pin the panel to the right edge, full height, and slide it in from the right. */
	right?: boolean | undefined;
	/** Pin the panel to the bottom edge, full width, and slide it in from the bottom. */
	bottom?: boolean | undefined;
	/** Pin the panel to the left edge, full height, and slide it in from the left. */
	left?: boolean | undefined;
}

/**
 * Props for `<Modal>` — edge, padding, indent, radius, and shadow variants, optional `children` content, and an optional `className`.
 *
 * @see https://shelving.cc/ui/ModalProps
 */
export interface ModalProps
	extends ModalVariants,
		PaddingVariants,
		IndentVariants,
		RadiusVariants,
		ShadowVariants,
		OptionalChildProps,
		ClassProps {}

/**
 * Styled `<section>` panel for content inside a `<Dialog>`, with dark text on a light surface.
 *
 * - Centred by default. It fades in and out with its `<Dialog>`.
 * - Has a `--shadow-large` drop shadow by default. Set `shadow="none"`, `shadow="small"` or `shadow="normal"` to change it.
 * - `top`, `right`, `bottom`, or `left` pins it to that edge. It then takes its own layer in the `<Dialog>` view transition, and slides in from that edge and out to it.
 * - A pinned panel in a `<Dialog>` with `onClose` can be swiped toward its edge to close the dialog. The swipe scrubs the same slide. A swipe that goes back closes nothing, and the dialog keeps its state.
 * - A swipeable panel shows a grab handle on the inner side. The handle is a "Close" button, so a tap, the keyboard, or a screen reader can also close the dialog.
 *
 * @kind component
 * @see https://shelving.cc/ui/Modal
 */
export function Modal({ children, className, ...props }: ModalProps): ReactElement {
	const side = _getSide(props);
	const ref = useRef<HTMLElement>(null);
	const control = use(DialogControlContext);
	const swipe = !!(side && control);
	useSwipe(ref, {
		direction: side ? _DIRECTIONS[side] : "down",
		disabled: !swipe,
		start: () => control?.hide(),
		cancel: () => control?.show(),
		commit: () => control?.close(),
	});
	return (
		<section
			ref={ref}
			className={getClass(
				getModuleClass(styles, "modal"), //
				side && getModuleClass(styles, side),
				swipe && getModuleClass(styles, "swipe"),
				getPaddingClass(props),
				getIndentClass(props),
				getRadiusClass(props),
				getShadowClass(props),
				getTrimClass({ trim: true }),
				className,
			)}
		>
			{children}
			{/* Last in the DOM, so the dialog still gives first focus to the content. */}
			{swipe && <button type="button" aria-label="Close" className={getModuleClass(styles, "handle")} onClick={_close} />}
		</section>
	);
}

/** Close the `<dialog>` around the handle, the same way as the Escape key. */
function _close({ currentTarget }: MouseEvent<HTMLButtonElement>): void {
	const dialog = currentTarget.closest("dialog");
	if (dialog) requestDialogClose(dialog);
}

/** Which way the finger moves to swipe a pinned panel away. */
const _DIRECTIONS: { readonly [K in keyof ModalVariants]-?: SwipeDirection } = { top: "up", right: "right", bottom: "down", left: "left" };

/** Get the edge a modal is pinned to, if any. */
function _getSide({ top, right, bottom, left }: ModalVariants): keyof ModalVariants | undefined {
	if (top) return "top";
	if (right) return "right";
	if (bottom) return "bottom";
	if (left) return "left";
}
