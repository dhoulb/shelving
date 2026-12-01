# Handle

A grab handle: a short rounded bar that is also a button. It shows that a panel can be swiped away, and a tap on it does the same thing.

**Things to know:**

- A swipeable pinned `<Modal>` adds a `Handle` for you. Use `Handle` yourself only for a panel of your own.
- By default a tap closes the `<dialog>` around it, through `requestDialogClose()`, the same way as the Escape key. Pass `onClick` to do something else.
- It is a real `<button>` with the label "Close", so the keyboard and screen readers can use it. Pass `label` to change the name.
- The tap area is 24px across. The bar is centred in it.
- It shows a focus ring round the tap area, only when the keyboard focuses it.
- Put it last in its panel. A dialog gives first focus to the first input or button inside it, so the handle then does not take focus from your content.
- Set `vertical` for a panel on the left or right edge, so the bar goes up and down.

## Usage

```tsx live
import { Handle, Row } from "shelving/ui";

<Row gap="large">
	<Handle onClick={() => {}} />
	<Handle vertical onClick={() => {}} />
</Row>;
```

## Styling

Override these hooks at `:root`. The tint hook (`--handle-color`) is declared again in every tint scope, so override it at `:root, .tint`.

| Variable                | Styles                                               | Default              |
| ----------------------- | ---------------------------------------------------- | -------------------- |
| `--handle-length`       | Length of the bar and the tap area (one length)      | `108px`              |
| `--handle-thickness`    | Thickness of the bar (one length)                    | `5px`                |
| `--handle-size`         | Width of the tap area across the bar (one length)    | `24px`               |
| `--handle-color`        | Colour of the bar                                    | `var(--tint-80)`     |
| `--handle-focus-border` | Colour of the focus ring (width is `--stroke-focus`) | `var(--color-focus)` |

**Global tokens it reads** — move these to retheme broadly: the tint ladder `--tint-80`, plus `--stroke-focus` and `--color-focus`.
