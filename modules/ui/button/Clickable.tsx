import type { MouseEvent, ReactElement, ReactNode } from "react";
import { useInstance } from "../../react/useInstance.js";
import { useStore } from "../../react/useStore.js";
import { BusyStore } from "../../store/BusyStore.js";
import { isURL, isURLActive } from "../../util/index.js";
import { getLink } from "../../util/link.js";
import type { Path } from "../../util/path.js";
import type { ImmutableURI, URIString } from "../../util/uri.js";
import { LOADING } from "../misc/Icon.js";
import { requireMeta } from "../misc/MetaContext.js";
import { getClass, getModuleClass } from "../util/css.js";
import { callNotifiedElement } from "../util/notice.js";
import type { ClassProps, OptionalChildProps } from "../util/props.js";
import { type SecondaryCallback, useSecondary } from "../util/secondary.js";
import CLICKABLE_CSS from "./Clickable.module.css";

const CLICKABLE_BUSY_CLASS = getModuleClass(CLICKABLE_CSS, "busy");

/**
 * Handler for a clickable `onClick` event.
 * - Returned value (if defined) is notified to the user using `notifySuccess()`
 * - Thrown value is notified to the user using `notifyError()`
 *
 * @param event The `MouseEvent` from the underlying `<button>`.
 * @returns A `ReactNode` (shown as a success notice), nothing, or a promise of either.
 * @see https://shelving.cc/ui/ClickableCallback
 */
export type ClickableCallback = (event: MouseEvent<HTMLButtonElement>) => ReactNode | void | PromiseLike<ReactNode | void>;

/**
 * Props for a thing that can be clicked — either has a string `href` link or an `onClick` callback handler.
 *
 * @see https://shelving.cc/ui/ClickableProps
 */
export interface ClickableProps extends OptionalChildProps {
	/** Whether the clickable is currently disabled. */
	disabled?: boolean | undefined;
	/** If present then render this element as an `<a>` link (takes precidence over `onClick`). */
	href?: ImmutableURI | Path | URIString | undefined;
	/** If present then render this element as a `<button>` */
	onClick?: ClickableCallback | undefined;
	/** If present then call this on a right click or a long press, for example to open a menu (see `useSecondary()`). A short tap or click still runs `onClick` or follows `href`. */
	onSecondary?: SecondaryCallback | undefined;
	/** Target, e.g. `_blank` */
	target?: string | undefined;
	/** If `href` is present then this is the suggested filename for downloading. */
	download?: string | undefined;
	/** Title shown on hover. */
	title?: string | undefined;
	/** Whether this is the selected item in a group. Sets `aria-pressed` on a `<button>`, or `aria-current` on an `<a>`. */
	selected?: boolean | undefined;
	/** Whether the content this `<button>` controls (for example a popover) is open. Sets `aria-expanded` on a `<button>`. */
	expanded?: boolean | undefined;
}

/**
 * Props for a clickable that also accepts a `className` for styling.
 *
 * @see https://shelving.cc/ui/StylableClickableProps
 */
export interface StylableClickableProps extends ClickableProps, ClassProps {}

/**
 * Render an `<a href="">`, a `<button>`, or a plain `<span>`, from the `href`, `onClick` and `disabled` props.
 * - `href` renders a `LinkClickable`; `onClick` or `disabled` renders a `ButtonClickable`; neither renders a `SpanClickable`.
 * - `disabled` with no `onClick` is a disabled `<button>`, e.g. a "Locked" button that can never be pressed.
 * - Dispatches on defined values (not key presence) so wrappers can always spread `href={href}` through, even when it's `undefined`.
 * - `onSecondary` runs on a right click or a long press (see `useSecondary()`), on any of the three elements.
 *
 * @kind component
 * @example <Clickable href="/about">About</Clickable>
 * @example <Clickable onClick={save}>Save</Clickable>
 * @see https://shelving.cc/ui/Clickable
 */
export function Clickable(props: StylableClickableProps): ReactElement {
	return props.href !== undefined ? (
		<LinkClickable {...props} />
	) : props.onClick !== undefined || props.disabled ? (
		<ButtonClickable {...props} />
	) : (
		<SpanClickable {...props} />
	);
}

/**
 * Render an `<a href="">` element, resolving its `href` against the current page URL and marking it active when it matches.
 * - The `href` is resolved against the current page URL and site root so site-absolute paths (`/foo`) honour the base subfolder.
 * - Sets `aria-current="page"` when the link points at the current URL.
 *
 * @example <LinkClickable href="/about" className="link">About</LinkClickable>
 * @see https://shelving.cc/ui/LinkClickable
 */
export function LinkClickable({
	href,
	disabled = !href,
	target,
	download,
	title,
	selected,
	children = "Go",
	className,
	onSecondary,
}: StylableClickableProps): ReactElement {
	const ref = useSecondary(disabled ? undefined : onSecondary);
	// Resolve `href` against the current page URL and site root so site-absolute paths (`/foo`) honour the base subfolder.
	const { url, root } = requireMeta();
	const link = disabled ? undefined : getLink(href, url, root);

	// Is this link "active" compared to the current URL? Only a true `scheme://host` URL can be (not `mailto:` or `tel:`).
	const active = isURL(link) && isURLActive(link, url);

	return (
		<a //
			ref={ref}
			href={link?.href}
			title={title}
			download={download}
			target={target}
			className={getClass(className) || undefined}
			aria-current={active ? "page" : selected ? "true" : undefined}
		>
			{children}
		</a>
	);
}

/**
 * Render a `<button>` element that runs its `onClick` handler through a `BusyStore` and shows a loading spinner while busy.
 * - Notifies the user of the handler's returned value (success) or thrown value (error).
 * - Disabled and ignores clicks while a previous click is still pending.
 * - While busy, the label stays in the accessibility tree but is not seen, so the button keeps its name.
 *
 * @example <ButtonClickable onClick={save} className="btn">Save</ButtonClickable>
 * @see https://shelving.cc/ui/ButtonClickable
 */
export function ButtonClickable({
	onClick,
	disabled = !onClick,
	title,
	selected,
	expanded,
	children = "Click",
	className,
	onSecondary,
}: StylableClickableProps): ReactElement {
	const ref = useSecondary(disabled ? undefined : onSecondary);

	// Create a `BusyStore<undefined>` to keep track of the `onClick` call and any thrown errors.
	const store = useInstance(BusyStore, undefined);

	// Track the `busy/unbusy` state of the button to show a loading spinner appropriately.
	const busy = useStore(store.busy).value;

	return (
		<button //
			ref={ref}
			type="button"
			title={title}
			aria-pressed={selected}
			aria-expanded={expanded}
			disabled={busy || disabled}
			className={getClass(className) || undefined}
			onClick={
				disabled
					? undefined
					: e => {
							if (!store.busy.value && onClick) {
								const el = e.currentTarget;
								void store.run(callNotifiedElement, el, onClick, e);
							}
						}
			}
		>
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

/**
 * Render a non-interactive `<span>` element, used as the fallback when none of `href`, `onClick` or `disabled` is provided, e.g. a plain tag.
 *
 * @example <SpanClickable className="label">Static</SpanClickable>
 * @see https://shelving.cc/ui/SpanClickable
 */
export function SpanClickable({
	title,
	children = "Click", //
	className,
	onSecondary,
}: StylableClickableProps): ReactElement {
	const ref = useSecondary(onSecondary);
	return (
		<span //
			ref={ref}
			title={title}
			className={getClass(className) || undefined}
		>
			{children}
		</span>
	);
}
