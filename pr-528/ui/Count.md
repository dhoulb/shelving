# Count

- Kind: component
- Import: `import { Count } from "shelving/ui";`

A number that pops each time its value changes, formatted with `formatNumber()`.

A number that pops each time its value changes. Use it for a score, a total or a counter that people watch go up.

There is one component for each number formatter, and they all pop the same way:

- `<Count>` uses `formatNumber()`.
- `<CountUnit>` uses `Unit.format()` for a `Unit`, or `formatUnit()` for a unit reference like `"kilometer"`.
- `<CountPercent>` uses `formatPercent()`.
- `<CountCurrency>` uses `formatCurrency()`.

**Things to know:**

- Format options go straight on the props: `notation="compact"` shows `1.3K` and `1.2M`.
- Plays one short pop on each new value. It does not pop on the first render.
- It has no clock of its own. To count up in steps (for example in time with sounds), set each step's value in turn from your own timeline.
- Renders a `<data>` element that carries the exact value, so a compact number stays readable to machines.
- With `prefers-reduced-motion`, the number changes with no pop.
- Put it inside a `<Tag>` to show a count in a tag.

## Usage

```tsx live
import { Count, CountCurrency, CountPercent, CountUnit, Tag } from "shelving/ui";

<Count value={1250} />
<Count value={1250000} notation="compact" />
<CountUnit value={12.5} unit="kilometer" />
<CountPercent value={3} total={4} />
<CountCurrency value={3.99} currency="GBP" />
<Tag color="yellow" light><Count value={45} /></Tag>
```

## Styling

Override these hooks at `:root`.

| Variable           | Styles                                 | Default                          |
| ------------------ | -------------------------------------- | -------------------------------- |
| `--count-duration` | Length of the pop on each change       | `var(--duration-normal)` (300ms) |
| `--count-scale`    | How big the number starts when it pops | `1.25`                           |

**Global tokens it reads** — `--duration-normal`.


## Signatures

```ts
Count({ value, className, ...options }: CountProps): ReactElement
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `options` | `CountProps` |  |
| `.value` | `number` | The number to show. |

## Returns

| Type | Description |
| --- | --- |
| `ReactElement` |  |

## Examples

```ts
<Count value={1250} notation="compact" />
```
