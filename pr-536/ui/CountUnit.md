# CountUnit

- Kind: component
- Import: `import { CountUnit } from "shelving/ui";`

An amount of a unit, e.g. `12 km`, that pops each time its value changes, formatted with `Unit.format()` or `formatUnit()`.

## Signatures

```ts
CountUnit({ value, unit, className, ...options }: CountUnitProps): ReactElement
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `options` | `CountUnitProps` |  |
| `.value` | `number` | The amount to show. |
| `.unit` | `Unit<string> \| string` | The unit, as a `Unit` (its own options apply, as `Unit.format()` does) or a unit reference like `"kilometer"` (as `formatUnit()` takes it). |

## Returns

| Type | Description |
| --- | --- |
| `ReactElement` |  |

## Examples

```ts
<CountUnit value={12} unit="kilometer" />
```
