# CountPercentProps

- Kind: interface
- Import: `import { CountPercentProps } from "shelving/ui";`
- Extends: `PercentFormatOptions`

Props for `<CountPercent>`: the `value`, the `total` it is a part of, and `formatPercent()` options straight on the props.

## Signatures

```ts
{
	value: number;
	total?: number | undefined;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `value` | `number` | The amount of progress, e.g. `50`. |
| `total` | `number \| undefined` | The whole amount. Defaults to `100`. |
