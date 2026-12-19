# CountCurrency

- Kind: component
- Import: `import { CountCurrency } from "shelving/ui";`

An amount of money that pops each time its value changes, formatted with `formatCurrency()`.

## Signatures

```ts
CountCurrency({ value, currency, className, ...options }: CountCurrencyProps): ReactElement
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `options` | `CountCurrencyProps` |  |
| `.value` | `number` | The amount of money. |
| `.currency` | `string` | ISO 4217 currency code, e.g. `"GBP"`. |

## Returns

| Type | Description |
| --- | --- |
| `ReactElement` |  |

## Throws

| Type | Description |
| --- | --- |
| `RequiredError` | If `currency` is not a valid currency code. |

## Examples

```ts
<CountCurrency value={3.99} currency="GBP" />
```
