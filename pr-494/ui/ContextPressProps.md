# ContextPressProps

- Kind: interface
- Import: `import { ContextPressProps } from "shelving/ui";`

Props that `useContextPress()` returns, to spread on an element.

## Signatures

```ts
{
	readonly onPointerDown?: ((event: PointerEvent) => void) | undefined;
	readonly onPointerMove?: ((event: PointerEvent) => void) | undefined;
	readonly onPointerUp?: (() => void) | undefined;
	readonly onPointerCancel?: (() => void) | undefined;
	readonly onPointerLeave?: (() => void) | undefined;
	readonly onContextMenu?: ((event: MouseEvent) => void) | undefined;
	readonly onClickCapture?: ((event: MouseEvent) => void) | undefined;
	readonly style?: CSSProperties | undefined;
}
```

## Properties

| Property | Type | Description |
| --- | --- | --- |
| `onPointerDown` | `((event: PointerEvent) => void) \| undefined` | Read only. Optional. |
| `onPointerMove` | `((event: PointerEvent) => void) \| undefined` | Read only. Optional. |
| `onPointerUp` | `(() => void) \| undefined` | Read only. Optional. |
| `onPointerCancel` | `(() => void) \| undefined` | Read only. Optional. |
| `onPointerLeave` | `(() => void) \| undefined` | Read only. Optional. |
| `onContextMenu` | `((event: MouseEvent) => void) \| undefined` | Read only. Optional. |
| `onClickCapture` | `((event: MouseEvent) => void) \| undefined` | Read only. Optional. |
| `style` | `CSSProperties \| undefined` | Read only. Optional. |
