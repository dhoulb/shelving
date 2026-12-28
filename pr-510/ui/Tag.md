# Tag

- Kind: component
- Import: `import { Tag } from "shelving/ui";`

Small inline label used to annotate other content.
- Delegates to `<Clickable>` — renders as `<a>` when `href` is set, `<button>` when `onClick` or `disabled` is set, otherwise `<span>`.
- Accepts a status variant (`success`, `info`, `error`, etc.) _or_ a raw colour (`color="red"`, `color="purple"`, etc.).

A small inline label used to annotate other content. Accepts a status variant or a raw colour, and can be static or interactive depending on whether `href` / `onClick` is set.

**Things to know:**

- Delegates to `<Clickable>` — renders as `<a>` when `href` is set, otherwise `<button>`.
- Accepts a status variant (`success`, `info`, `error`, etc.) _or_ a raw colour (`color="red"`, `color="purple"`, etc.). Use `status` for semantic meaning and `color` for purely decorative differentiation.
- Composes status, colour, and typography styling variants.
- `light` gives a pale fill with dark text, for a quiet tag such as a count with an icon.
- An icon (an `<svg>` child) is centred on the height of the capital letters. Give it `1em` width and height so it matches the text.
- `getTagClass()` gives the same classes for your own element, for example one you animate.

## Usage

```tsx live
import { Tag } from "shelving/ui";

<Tag success>Active</Tag>
<Tag warning href="/billing">Overdue</Tag>
<Tag color="purple" size="small">Beta</Tag>
<Tag color="orange" light>12 days</Tag>
```

## Styling

`Tag` paints from the [tint ladder](/ui/TINT_CLASS); override these hooks at `:root` (or any ancestor scope) to retheme. Apply `color=` / `status=` (on the tag or an ancestor scope) to recolour the whole tag at once.

Override these hooks at `:root`. The tint hooks (`--tag-background`, `--tag-color`, `--tag-hover-background`, and the three `--tag-light-*` hooks) are declared again in every tint scope, so override them at `:root, .tint`.

| Variable                       | Styles                                                         | Default                      |
| ------------------------------ | -------------------------------------------------------------- | ---------------------------- |
| `--tag-background`             | Surface fill                                                   | `var(--tint-50)`             |
| `--tag-hover-background`       | Surface fill when an interactive tag is hovered                | `var(--tint-55)`             |
| `--tag-color`                  | Text colour: black or white, whichever contrasts with the fill | `var(--tint-contrast)`       |
| `--tag-light-background`       | Surface fill of a `light` tag                                  | `var(--tint-90)`             |
| `--tag-light-hover-background` | Surface fill when an interactive `light` tag is hovered        | `var(--tint-85)`             |
| `--tag-light-color`            | Text colour of a `light` tag                                   | `var(--tint-00)`             |
| `--tag-padding`                | Inner top and bottom padding (one length)                      | `0`                          |
| `--tag-indent`                 | Inner left and right padding (one length)                      | `var(--space-xxsmall)` (4px) |
| `--tag-border`                 | Border colour (width is `--tag-stroke`)                        | `transparent`                |
| `--tag-stroke`                 | Border width                                                   | `0px`                        |
| `--tag-radius`                 | Corner radius                                                  | `var(--radius-xxsmall)`      |
| `--tag-font`                   | Font family                                                    | `var(--font-body)`           |
| `--tag-size`                   | Font size                                                      | `var(--size-small)`          |
| `--tag-weight`                 | Font weight                                                    | `var(--weight-strong)`       |
| `--tag-leading`                | Line height                                                    | `var(--leading-auto)`        |
| `--tag-case`                   | Text transform                                                 | `var(--case-label)`          |
| `--tag-focus-border`           | Focus outline colour (width is `--stroke-focus`)               | `var(--color-focus)`         |

**Global tokens it reads** — the tint ladder `--tint-00` / `--tint-50` / `--tint-55` / `--tint-85` / `--tint-90` and `--tint-contrast`, plus `--space-xxsmall`, `--radius-xxsmall`, `--font-body`, `--size-small`, `--weight-strong`, `--leading-auto`, `--case-label`, `--stroke-normal`, `--stroke-focus`, and `--color-focus`.


## Signatures

```ts
Tag({ className, ...props }: TagProps): ReactElement
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `props` | `TagProps` |  |

## Returns

| Type | Description |
| --- | --- |
| `ReactElement` |  |
