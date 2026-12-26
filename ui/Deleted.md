# Deleted

- Kind: component
- Import: `import { Deleted } from "shelving/ui";`

Deleted text — renders a `<del>` element to mark content removed from a document.

Deleted text — renders a `<del>` element to mark content that has been removed from a document, shown struck through on a pale red background by default. Prefer it over a raw `<del>` inside React components so the semantics and class names stay consistent.

**Things to know:**

- Use `Deleted` for content genuinely removed from a document (edits, diffs, retired prices), and `<Inserted>` for content added — they pair up.
- It mixes its background directly from `--color-red` rather than the tint ladder, so a deletion stays a consistent red even inside a tinted region; change it with `--deleted-background`.
- Inside `<Prose>` a raw `<del>` picks up the same styling, so Markdown-rendered deletions match component ones.

## Usage

### Marking a removed value

```tsx live
import { Paragraph, Deleted, Inserted } from "shelving/ui";

<Paragraph>
	Was <Deleted>$50</Deleted> <Inserted>$35</Inserted>.
</Paragraph>;
```

## Styling

`Deleted` paints a pale `--color-red` behind black text, so deletions stay a consistent red regardless of the surrounding tint. The text keeps the weight of the words around it. Text that wraps keeps its indent and corners on each line.

Override these hooks at `:root`. The tint hooks (`--deleted-color`) are declared again in every tint scope, so override them at `:root, .tint`.

| Variable | Styles | Default |
| --- | --- | --- |
| `--deleted-indent` | Left and right padding (one length) | `var(--space-xxsmall)` |
| `--deleted-radius` | Corner radius | `var(--radius-xxsmall)` |
| `--deleted-background` | Background fill | `color-mix(in oklch, var(--color-red), white 60%)` |
| `--deleted-color` | Text colour | `var(--tint-00)` |
| `--deleted-decoration` | Text decoration | `line-through var(--stroke-normal)` |
| `--deleted-weight` | Font weight | `inherit` |

**Global tokens it reads:** `--color-red`, `--space-xxsmall`, `--radius-xxsmall`, `--stroke-normal`, and the tint-ladder step `--tint-00`.


## Signatures

```ts
Deleted({ children, className, ...props }: DeletedProps): ReactElement
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `props` | `DeletedProps` |  |

## Returns

| Type | Description |
| --- | --- |
| `ReactElement` |  |

## Examples

```ts
<Deleted>old price</Deleted>
```
