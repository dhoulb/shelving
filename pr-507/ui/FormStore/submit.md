# FormStore.submit()

- Kind: method
- Member of: `FormStore`

Validate the current form value and run an optional submit callback with it.
- On a validation failure, or if the callback throws, the error is stored as the `reason` and `false` is returned.
- A callback that returns (or resolves to) `false` refuses the submit. Any `reason` it set is kept.

## Signatures

```ts
submit(callback?: ((value: T, ...args: A) => unknown) | undefined, ...args: A): boolean | Promise<boolean>
```
