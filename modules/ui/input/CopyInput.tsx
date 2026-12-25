import type { ReactElement } from "react";
import { CopyIcon } from "shelving/icon/CopyIcon";
import { Row } from "../block/Row.js";
import { Button } from "../button/Button.js";
import type { ClassProps } from "../util/props.js";
import { getInputClass, type InputVariants } from "./Input.js";

/**
 * Props for `CopyInput`, a read-only text input with a copy button.
 *
 * @see https://shelving.cc/ui/CopyInputProps
 */
export interface CopyInputProps extends InputVariants, ClassProps {
	/** The `name=""` prop of the input. */
	name: string;
	/** What the value is, in lower case, for example "invite link". Names the input and the button ("Copy invite link") for screen readers, and starts the notice ("Invite link copied"). */
	title?: string | undefined;
	/** The text to show and copy. */
	value: string;
}

/**
 * Read-only text input with a button that copies its value to the clipboard.
 * - Focus selects the whole value, so a person can also copy it by hand.
 *
 * @returns A `<Row>` with a read-only `<input>` and a copy `<Button>`.
 * @kind component
 * @see https://shelving.cc/ui/CopyInput
 */
export function CopyInput({ name, title, value, ...props }: CopyInputProps): ReactElement {
	return (
		<Row gap="small" middle {...props}>
			<input
				name={name}
				type="text"
				readOnly
				value={value}
				aria-label={title}
				className={getInputClass({})}
				onFocus={({ currentTarget }) => currentTarget.select()}
			/>
			<Button
				square
				title={title ? `Copy ${title}` : "Copy"}
				onClick={async () => {
					await navigator.clipboard.writeText(value);
					return title ? `${title.charAt(0).toUpperCase()}${title.slice(1)} copied` : "Copied";
				}}
			>
				<CopyIcon />
			</Button>
		</Row>
	);
}
