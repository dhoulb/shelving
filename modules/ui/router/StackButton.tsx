import type { ReactElement } from "react";
import type { AbsolutePath } from "../../util/path.js";
import { Button, type ButtonProps } from "../button/Button.js";
import { requireMetaURL } from "../misc/MetaContext.js";
import { useHydrated } from "../util/hydrated.js";
import { scrollToTop } from "../util/scroll.js";
import { requireNavigation } from "./NavigationContext.js";

/**
 * Props for `<StackButton>`: the `stack` it opens, plus the usual `Button` props except `href` and `onClick`.
 *
 * @see https://shelving.cc/ui/StackButtonProps
 */
export interface StackButtonProps extends Omit<ButtonProps, "href" | "onClick" | "selected"> {
	/** Root path of the stack this button opens. It must be one of the `stacks` on `<Navigation>`. */
	readonly stack: AbsolutePath;
}

/**
 * Button for one stack in a tab bar.
 * - Tap another stack's button: go to the page you left in that stack. The page slides left or right by tab order.
 * - Tap the current stack's button: go back to its root path.
 * - Tap it again on the root path: scroll the page to the top (`scrollToTop()`).
 * - It is selected while its stack is the current stack.
 * - Without the browser Navigation API (and in a server render, and while it hydrates) it is a plain link to the stack's root.
 *
 * @kind component
 * @see https://shelving.cc/ui/StackButton
 */
export function StackButton({ stack, ...props }: StackButtonProps): ReactElement {
	const nav = requireNavigation();
	const { stack: current, ordinal, path } = requireMetaURL();
	const hydrated = useHydrated();

	// No Navigation API, a server render, or the hydrating render: a plain link to the root, selected while its stack is the current stack.
	if (!hydrated || ordinal === undefined) return <Button {...props} href={stack} selected={current === stack} />;

	const onClick = () => {
		if (current !== stack) return nav.forward(nav.history(stack).at(-1) ?? stack, stack);
		if (path !== stack) return nav.back(stack, stack);
		scrollToTop();
	};
	return <Button {...props} selected={current === stack} onClick={onClick} />;
}
