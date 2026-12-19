import { createContext, type ReactElement, type ReactNode, use } from "react";
import { useInstance } from "../../react/useInstance.js";
import { useSequenceTransition } from "../../react/useSequenceTransition.js";
import { ArrayStore } from "../../store/ArrayStore.js";
import { getRandomKey } from "../../util/random.js";
import type { ChildProps } from "../util/props.js";
import { Dialog } from "./Dialog.js";

/**
 * Store holding the live list of open `<Dialog>` elements.
 *
 * - `show()` opens a new dialog. A dialog is removed from the list as soon as it closes.
 * - `<Dialogs>` renders the list inside a transition, so dialogs animate in and out with view transitions.
 * - A dialog closed by a link tap goes at once, with no transition (`getTransition()`), so the page change gets the view transition.
 *
 * @see https://shelving.cc/ui/DialogsStore
 */
export class DialogsStore extends ArrayStore<ReactElement> {
	/** The list after a dialog closed at once (`instant`), so it renders with no transition. */
	private _instant: readonly ReactElement[] | undefined = undefined;

	/**
	 * Open a new dialog wrapping the given content.
	 *
	 * @param children The content to show inside the dialog.
	 * @see https://shelving.cc/ui/DialogsStore/show
	 */
	show(children: ReactNode) {
		const dialog = (
			<Dialog
				// Add a `key=""` so dialogs can be rendered directly and added/removed in any order.
				key={getRandomKey()}
				// When the `<dialog>` closes, remove it from the list. The view transition animates it out, unless it closes at once.
				onClose={instant => {
					this.delete(dialog);
					if (instant) this._instant = this.value;
				}}
			>
				{children}
			</Dialog>
		);
		this.add(dialog);
	}

	/**
	 * Get the transition type to render a list of dialogs with: `"dialog"`, or none for the list after a dialog closed at once.
	 *
	 * @param dialogs The list to render.
	 * @see https://shelving.cc/ui/DialogsStore/getTransition
	 */
	getTransition(dialogs: readonly ReactElement[]): string | undefined {
		return dialogs === this._instant ? undefined : "dialog";
	}

	/**
	 * Hide all currently visible dialogs.
	 *
	 * @see https://shelving.cc/ui/DialogsStore/hideAll
	 */
	hideAll() {
		this.delete(...this.value);
	}
}

/** Context to get the current `DialogsStore` created by a `<DialogsWrapper>`. */
const _DialogsContext = createContext<DialogsStore>(new DialogsStore());
_DialogsContext.displayName = "DialogsContext";

/**
 * Read the current `DialogsStore` from the nearest `<DialogsContext>`.
 *
 * @returns The current `DialogsStore`.
 * @see https://shelving.cc/ui/requireDialogs
 */
export function requireDialogs(): DialogsStore {
	// eslint-disable-next-line react-hooks/rules-of-hooks -- `require*()` functions are hooks too, by naming convention.
	return use(_DialogsContext);
}

declare const _componentProps: unique symbol;

/**
 * Props for `<DialogsContext>` — the `children` subtree the dialogs store is provided to.
 *
 * @see https://shelving.cc/ui/DialogsContextProps
 */
export interface DialogsContextProps extends ChildProps {}

/**
 * Props for `<Dialogs>` — takes no props (branded empty interface).
 *
 * @see https://shelving.cc/ui/DialogsProps
 */
export interface DialogsProps {
	readonly [_componentProps]?: never;
}

/**
 * Provider that creates a fresh `DialogsStore` and shares it with its subtree.
 *
 * @kind component
 * @see https://shelving.cc/ui/DialogsContext
 */
export function DialogsContext({ children }: DialogsContextProps): ReactElement {
	return <_DialogsContext value={useInstance(DialogsStore)}>{children}</_DialogsContext>;
}

/**
 * Render the open dialogs from the current `DialogsContext`.
 *
 * - It renders the list inside a transition, so each dialog animates in and out.
 * - To open a dialog, use `requireDialogs()` and `DialogsStore.show()`. Pass the `DialogsStore` into any function that opens one.
 * - A `<Dialog>` you render from `useStore()` never animates, even if you write the store inside `startTransition()`.
 *
 * @kind component
 * @see https://shelving.cc/ui/Dialogs
 */
export function Dialogs(): ReactNode {
	const dialogs = requireDialogs();
	return useSequenceTransition(dialogs, { current: () => dialogs.value, transition: value => dialogs.getTransition(value) });
}
