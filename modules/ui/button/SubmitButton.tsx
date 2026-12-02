import type { ReactElement } from "react";
import { useStore } from "../../react/useStore.js";
import { requireForm } from "../form/FormContext.js";
import { LOADING } from "../misc/Icon.js";
import { getClass, getModuleClass } from "../util/css.js";
import type { ClassProps, OptionalChildProps } from "../util/props.js";
import { type ButtonVariants, getButtonClass } from "./Button.js";
import CLICKABLE_CSS from "./Clickable.module.css";

const CLICKABLE_BUSY_CLASS = getModuleClass(CLICKABLE_CSS, "busy");

/**
 * Component props for `<SubmitButton>`, a form submit button.
 *
 * @property children - The content of the button. Defaults to `"Save"`.
 * @property color - The color variant of the button. Defaults to `"primary"`
 * @property solid - Solid styling. Defaults to `true`
 *
 * @see https://shelving.cc/ui/SubmitButtonProps
 */
export interface SubmitButtonProps extends ButtonVariants, OptionalChildProps, ClassProps {}

/**
 * Submit button for a form that disables itself and shows a spinner while the form is busy.
 * - Defaults to full-width, solid primary styling and a "Save" label.
 * - While busy, the label stays in the accessibility tree but is not seen, so the button keeps its name.
 *
 * @returns A `<button type="submit">` element bound to the current form.
 * @example <SubmitButton>Save changes</SubmitButton>
 * @see https://shelving.cc/ui/SubmitButton
 */
export function SubmitButton({
	children = "Save",
	color = "primary",
	solid = true,
	full = true,
	className,
	...props
}: SubmitButtonProps): ReactElement {
	const form = requireForm();
	const busy = useStore(form.busy).value;
	return (
		<button type="submit" disabled={busy} className={getClass(getButtonClass({ color, solid, full, ...props }), className)}>
			{busy ? (
				<>
					{LOADING}
					<span className={CLICKABLE_BUSY_CLASS}>{children}</span>
				</>
			) : (
				children
			)}
		</button>
	);
}
