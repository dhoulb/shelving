import type { MouseEvent, ReactElement } from "react";
import { getClass, getModuleClass } from "../util/css.js";
import type { ClassProps } from "../util/props.js";
import { requestDialogClose } from "./Dialog.js";
import styles from "./Handle.module.css";

/**
 * Props for `<Handle>` — the bar direction, the button's label, an optional `onClick`, and an optional `className`.
 *
 * @see https://shelving.cc/ui/HandleProps
 */
export interface HandleProps extends ClassProps {
	/** Draw the bar up and down, for a panel on the left or right edge. */
	vertical?: boolean | undefined;
	/**
	 * Name of the button for screen readers.
	 *
	 * @default "Close"
	 */
	label?: string | undefined;
	/** Called on a tap or a key press. Leave it out to close the `<dialog>` around the handle, the same way as the Escape key. */
	onClick?: ((e: MouseEvent<HTMLButtonElement>) => void) | undefined;
}

/**
 * Grab handle: a short rounded bar that is also a button.
 *
 * - It shows that a panel can be swiped away, and gives a tap, the keyboard, or a screen reader the same action.
 * - By default a tap closes the `<dialog>` around it, through `requestDialogClose()`.
 * - It is 24px across, so it is easy to tap. The bar is centred in it.
 * - When the keyboard focuses it, the bar turns the focus colour.
 * - Put it last in its panel, so a dialog gives first focus to the content.
 * - A swipeable pinned `<Modal>` adds one for you.
 *
 * @kind component
 * @see https://shelving.cc/ui/Handle
 */
export function Handle({ vertical, label = "Close", onClick = _close, className }: HandleProps): ReactElement {
	return (
		<button
			type="button"
			aria-label={label}
			className={getClass(
				getModuleClass(styles, "handle"), //
				vertical && getModuleClass(styles, "vertical"),
				className,
			)}
			onClick={onClick}
		/>
	);
}

/** Close the `<dialog>` around the handle, the same way as the Escape key. */
function _close({ currentTarget }: MouseEvent<HTMLButtonElement>): void {
	const dialog = currentTarget.closest("dialog");
	if (dialog) requestDialogClose(dialog);
}
