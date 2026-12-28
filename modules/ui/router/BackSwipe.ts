import { useNavigationSwipe } from "./useNavigationSwipe.js";

/**
 * Swipe from the left edge of the screen to go back one page in the current stack, by scrubbing the normal back slide.
 *
 * - It renders nothing. Put it inside `<Navigation>`, next to the pages.
 * - It shows the page behind with `NavigationSequence.preview()`, and `useSwipe()` scrubs the slide. The URL changes only when the swipe completes.
 * - On the bottom page of a stack, or on a floating page, it does nothing, so it never goes back into another tab.
 * - It ignores touches in a `<nav>` and in dialogs.
 *
 * @kind component
 * @see https://shelving.cc/ui/BackSwipe
 */
export function BackSwipe(): null {
	useNavigationSwipe("back");
	return null;
}
