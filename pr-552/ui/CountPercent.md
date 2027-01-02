# CountPercent

- Kind: component
- Import: `import { CountPercent } from "shelving/ui";`

A percentage that pops each time its value changes, formatted with `formatPercent()`.

## Signatures

```ts
CountPercent({ value, total, className, ...options }: CountPercentProps): ReactElement
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `options` | `CountPercentProps` |  |
| `.value` | `number` | The amount of progress, e.g. `50`. |
| `.total` | `number \| undefined` | The whole amount. Defaults to `100`. |

## Returns

| Type | Description |
| --- | --- |
| `ReactElement` |  |

## Examples

```ts
<CountPercent value={3} total={4} />
```
