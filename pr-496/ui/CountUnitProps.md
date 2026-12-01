# CountUnitProps

- Kind: interface
- Import: `import { CountUnitProps } from "shelving/ui";`
- Extends: `UnitFormatOptions`

Props for `<CountUnit>`: the `value`, the `unit`, and `formatUnit()` options straight on the props.

## Signatures

```ts
{
	value: number;
	unit: Unit<string> | string;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `value` | `number` | The amount to show. |
| `unit` | `Unit<string> \| string` | The unit, as a `Unit` (its own options apply, as `Unit.format()` does) or a unit reference like `"kilometer"` (as `formatUnit()` takes it). |
