# Inserted

- Kind: component
- Import: `import { Inserted } from "shelving/ui";`

Inserted text — renders an `<ins>` element to mark content added to a document.

Inserted text — renders an `<ins>` element to mark content that has been added to a document, shown on a pale green background by default. Prefer it over a raw `<ins>` inside React components so the semantics and class names stay consistent.

**Things to know:**

- Use `Inserted` for content genuinely added to a document (edits, diffs, new prices), and `<Deleted>` for content removed — they pair up.
- It mixes its background directly from `--color-green` rather than the tint ladder, so an insertion stays a consistent green even inside a tinted region; change it with `--inserted-background`.
- Inside `<Prose>` a raw `<ins>` picks up the same styling, so Markdown-rendered insertions match component ones.

## Usage

### Marking an added value

```tsx live
import { Paragraph, Deleted, Inserted } from "shelving/ui";

<Paragraph>
	Was <Deleted>$50</Deleted> <Inserted>$35</Inserted>.
</Paragraph>;
```

## Styling

`Inserted` paints a pale `--color-green` behind black text, so insertions stay a consistent green regardless of the surrounding tint. The text keeps the weight of the words around it. Text that wraps keeps its indent and corners on each line.

Override these hooks at `:root`. The tint hooks (`--inserted-color`) are declared again in every tint scope, so override them at `:root, .tint`.

| Variable | Styles | Default |
| --- | --- | --- |
| `--inserted-indent` | Left and right padding (one length) | `var(--space-xxsmall)` |
| `--inserted-radius` | Corner radius | `var(--radius-xxsmall)` |
| `--inserted-background` | Background fill | `color-mix(in oklch, var(--color-green), white 60%)` |
| `--inserted-color` | Text colour | `var(--tint-00)` |
| `--inserted-decoration` | Text decoration | `none` |
| `--inserted-weight` | Font weight | `inherit` |

**Global tokens it reads:** `--color-green`, `--space-xxsmall`, `--radius-xxsmall`, and the tint-ladder step `--tint-00`.


## Signatures

```ts
Inserted({ children, className, ...props }: InsertedProps): ReactElement
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `props` | `InsertedProps` |  |

## Returns

| Type | Description |
| --- | --- |
| `ReactElement` |  |

## Examples

```ts
<Inserted>new price</Inserted>
```
