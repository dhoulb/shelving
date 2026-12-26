import { useNavigationSwipe } from "./useNavigationSwipe.js";

/**
 * Swipe from the right edge of the screen to return to the page you just left by going back, by scrubbing the normal forward slide.
 *
 * - It renders nothing. Put it inside `<Navigation>`, next to `<BackSwipe>`.
 * - `<RouteCache>` keeps that page, so it shows as you left it, with anything you typed.
 * - It works only while the page is in memory. After a reload, or after a move to another page, it does nothing.
 * - It ignores touches in a `<nav>` and in dialogs.
 *
 * @kind component
 * @see https://shelving.cc/ui/ForwardSwipe
 */
export function ForwardSwipe(): null {
	useNavigationSwipe("forward");
	return null;
}
