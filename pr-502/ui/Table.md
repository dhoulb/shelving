# Table

- Kind: component
- Import: `import { Table } from "shelving/ui";`

Table block — rendered as `<table>`.
- Wrap in a `<Scroll horizontal>` if the table may exceed the container width on small screens.
- `<th>` / `<td>` cells draw the borders (the `<table>` element itself has none); override their weight via the `--table-border` / `--table-stroke` hooks.
- `padding` sets the top and bottom padding of every cell, and `indent` the left and right. A `<Cell>` with its own `padding` or `indent` overrides them.

A data table — renders a `<table>`. Compose the usual `<thead>` / `<tbody>` / `<tfoot>`, `<tr>`, `<th>`, and `<td>` markup inside it; the component supplies the spacing, borders, and label typography.

**Things to know:**

- The `<table>` element itself draws no borders — the `<th>` / `<td>` cells do. Header (`<thead>`) and footer (`<tfoot>`) cells render in the smaller, uppercase label style.
- First and last cells in a row drop their outer inline padding so the table aligns flush with the surrounding text column.
- Wrap a wide table in a horizontally scrollable container if it may exceed the content width on small screens.
- Like the other block components it collapses its outer block margin when it is the first or last child.
- Spans the full width of its container by default; set the `width` variant (`narrow` / `normal` / `wide` / `full` / `fit`) to constrain it.
- Size columns with `<Cell>` and the `width` variant — `width="fit"` hugs the content, and `width="12x" grow` gives a column a hard minimum it can grow past (cells honour `min-width`, so the table scrolls rather than collapsing the column on a narrow screen). A column's width is the widest of its cells.
- Set cell padding for the whole table with the `padding` (top and bottom) and `indent` (left and right) variants — `<Table padding="small" indent="normal">`. These pad every cell, not the `<table>` itself.
- A `<Cell>` takes the same `padding` and `indent` variants, which override the table's values for that cell — for example `<Cell width="fit" padding="none">` around a button that already has its own padding.
- Inside `<Prose>` a raw `<table>` picks up the same styling, so Markdown-rendered tables match component ones.
- Inside `<Prose>`, a `<div>` with no class that holds only a raw `<table>` with no class scrolls sideways when the table is too wide, and takes the table's outer margin. `TABLE_RULE` wraps every Markdown table in this `<div>`. A `<Table>` does not scroll by itself: wrap it in `<Scroll horizontal>`.

## Usage

### Basic table

```tsx live
import { Table } from "shelving/ui";

<Table>
	<thead>
		<tr>
			<th>Name</th>
			<th>Plan</th>
		</tr>
	</thead>
	<tbody>
		<tr>
			<td>Alice</td>
			<td>Pro</td>
		</tr>
		<tr>
			<td>Bob</td>
			<td>Free</td>
		</tr>
	</tbody>
</Table>;
```

### Cell padding

```tsx live
import { Button, Cell, Table } from "shelving/ui";

<Table padding="small">
	<tbody>
		<tr>
			<Cell width="full">Alice</Cell>
			<Cell width="fit" padding="none">
				<Button small>Remove</Button>
			</Cell>
		</tr>
	</tbody>
</Table>;
```

## Styling

`Table` exposes hooks for its rhythm, cell padding, and border; it paints no surface of its own, so it inherits the surrounding tint.

`--table-padding` sets the top and bottom padding of each cell, and `--table-indent` the left and right. Each takes one length. The table's `padding` and `indent` variants set these hooks. The outermost columns still drop their outer inline padding, and `<thead>` / `<tfoot>` their outer block padding, so the table stays flush with its container.

Override these hooks at `:root`. The tint hooks (`--table-border`, `--table-label-color`) are declared again in every tint scope, so override them at `:root, .tint`.

| Variable                | Styles                                                 | Default                         |
| ----------------------- | ------------------------------------------------------ | ------------------------------- |
| `--table-space`         | Outer block margin (top + bottom)                      | `var(--space-paragraph)` (16px) |
| `--table-padding`       | Cell top and bottom padding (one length)               | `var(--space-xsmall)` (8px)     |
| `--table-indent`        | Cell left and right padding (one length)               | `var(--space-xsmall)` (8px)     |
| `--table-border`        | Cell border colour (width is `--table-stroke`)         | `var(--tint-90)`                |
| `--table-stroke`        | Cell border width                                      | `var(--stroke-normal)` (1px)    |
| `--table-header-weight` | Weight of `<thead>` / `<tfoot>` / `<tbody> <th>` cells | `var(--weight-strong)`          |
| `--table-label-font`    | Label font for `<thead>` / `<tfoot>` `<th>`            | `var(--font-label)`             |
| `--table-label-weight`  | Label weight                                           | `var(--weight-label)`           |
| `--table-label-size`    | Label size                                             | `var(--size-label)`             |
| `--table-label-case`    | Label letter case                                      | `var(--case-label)`             |
| `--table-label-color`   | Label colour                                           | `var(--tint-70)`                |

**Global tokens it reads:** `--space-paragraph`, `--space-xsmall`, `--stroke-normal`, `--stroke-focus` (focus ring offset in the Markdown table wrapper in `<Prose>`), the tint-ladder steps `--tint-70` / `--tint-90`, and the label tokens `--font-label` / `--weight-label` / `--size-label` / `--case-label` / `--weight-strong`.

## Table contents

Defining contents for the `<Table>` is done with standard `<tr>`, `<th>`, `<td>`, `<thead>`, `<tbody>`, `<tfoot>` elements.

The `<Cell>` element can be used to define a `<td>` or `<th>`, and supports `PaddingVariants`, `IndentVariants`, `WidthVariants` and `TypographyVariants` for styling.

## Column widths

Column widths in table layout are notoriously tricky, as browsers interpret widths as _suggestions_ not hard rules (in order to prevent the table from overflowing its desired total width unless absolutely necessary). The algorithm _tries_ to honor fixed widths first e.g. `120px`, while percentage widths e.g. `100%` get reduced by the algorithm and effectively mean "I'll take whatever width is left after resolving fixed widths".

A useful tool for table layouts is `white-space: nowrap`, which forces a table cell to never wrap its contents. When combined with the `nowrap` variant on cells (or other components that use `TypographyVariants`) this can force cells to respect the width of their content.

The following table will be defined with two fixed width cells and a longer cell that takes the remaining space:

```TableWidths.tsx
<Table>
  <tr>
    <Cell nowrap>{name}</Cell>
    <Cell nowrap>{location}</Cell>
    <Cell full>{description}</Cell>
  </tr>
</Table>
```

The following table does the same but with a minimum width on the description column:

```TableWidths.tsx
<Table>
  <tr>
    <Cell nowrap>{name}</Cell>
    <Cell nowrap>{location}</Cell>
    <Cell width="24x" grow>{description}</Cell>
  </tr>
</Table>
```


## Signatures

```ts
Table({ padding, indent, children, className, ...props }: TableProps): ReactElement
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `props` | `TableProps` |  |

## Returns

| Type | Description |
| --- | --- |
| `ReactElement` |  |
