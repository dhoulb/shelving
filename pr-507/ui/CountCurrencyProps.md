# CountCurrencyProps

- Kind: interface
- Import: `import { CountCurrencyProps } from "shelving/ui";`
- Extends: `CurrencyFormatOptions`

Props for `<CountCurrency>`: the `value`, the `currency` code, and `formatCurrency()` options straight on the props.

## Signatures

```ts
{
	value: number;
	currency: string;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `value` | `number` | The amount of money. |
| `currency` | `string` | ISO 4217 currency code, e.g. `"GBP"`. |
