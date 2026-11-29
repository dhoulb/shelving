import type { ReactElement } from "react";
import { Clickable, type ClickableProps } from "../button/Clickable.js";
import { getStatusClass, type StatusVariants } from "../style/Status.js";
import { getTypographyClass, type TypographyVariants } from "../style/Typography.js";
import { getClass, getModuleClass } from "../util/css.js";
import type { ClassProps } from "../util/props.js";
import TAG_CSS from "./Tag.module.css";

const TAG_CLASS = getModuleClass(TAG_CSS, "tag");
const TAG_LIGHT_CLASS = getModuleClass(TAG_CSS, "light");

/**
 * Styling variants accepted by `<Tag>` — status, colour, and typography options.
 *
 * @see https://shelving.cc/ui/TagVariants
 */
export interface TagVariants extends StatusVariants, TypographyVariants {
	/** Light styling: a pale fill with dark text, like the default `<Button>`. Use it for a quiet tag, such as a count with an icon. */
	light?: boolean | undefined;
}

/**
 * Build the combined `className` string for a `<Tag>` from its styling variants.
 *
 * - Put this class on your own element to style it as a tag without `<Tag>` (for example an animated element).
 *
 * @param variants The status, colour, typography, and `light` variants to apply.
 * @returns The merged tag `className` string.
 * @example getTagClass({ success: true }) // "tag … status-success"
 * @see https://shelving.cc/ui/getTagClass
 */
export function getTagClass(variants: TagVariants) {
	return getClass(
		TAG_CLASS, //
		variants.light && TAG_LIGHT_CLASS,
		getStatusClass(variants),
		getTypographyClass(variants),
	);
}

/**
 * Props for `<Tag>` — `TagVariants` styling options plus `<Clickable>` props (`href`, `onClick`, `children`, etc.).
 *
 * @see https://shelving.cc/ui/TagProps
 */
export interface TagProps extends TagVariants, ClickableProps, ClassProps {}

/**
 * Small inline label used to annotate other content.
 * - Delegates to `<Clickable>` — renders as `<a>` when `href` is set, `<button>` when `onClick` or `disabled` is set, otherwise `<span>`.
 * - Accepts a status variant (`success`, `info`, `error`, etc.) _or_ a raw colour (`color="red"`, `color="purple"`, etc.).
 *
 * @kind component
 * @see https://shelving.cc/ui/Tag
 */
export function Tag({ className, ...props }: TagProps): ReactElement {
	return <Clickable {...props} className={getClass(getTagClass(props), className)} />;
}
