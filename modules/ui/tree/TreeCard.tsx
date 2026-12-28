import type { ReactNode } from "react";
import type { TreeElementProps } from "../../util/tree.js";
import { Card } from "../block/Card.js";
import { Paragraph } from "../block/Paragraph.js";
import { Subheading } from "../block/Subheading.js";

/**
 * Card renderer for a generic `tree-element` (a directory or file) — a summary card showing the heading and description.
 *
 * @kind component
 * @example <TreeCard {...element.props} />
 * @see https://shelving.cc/ui/TreeCard
 */
export function TreeCard({ path, name, title, description }: TreeElementProps): ReactNode {
	// `path` is the element's own canonical URL, stamped by `flattenTree()` — link straight to it.
	return (
		<Card href={path} title={title ?? name}>
			<Subheading>{title ?? name}</Subheading>
			{description && <Paragraph>{description}</Paragraph>}
		</Card>
	);
}
