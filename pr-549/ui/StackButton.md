# StackButton

- Kind: component
- Import: `import { StackButton } from "shelving/ui";`

Button for one stack in a tab bar.
- Tap another stack's button: go to the page you left in that stack. The page slides left or right by tab order.
- Tap the current stack's button: go back to its root path.
- Tap it again on the root path: scroll the page to the top (`scrollToTop()`).
- It is selected while its stack is the current stack.
- Without the browser Navigation API (and in a server render, and while it hydrates) it is a plain link to the stack's root.

A button for one stack in a tab bar. It acts like a tab button in a phone app.

**Things to know:**

- Tap another stack's button: go to the page you left in that stack. The page slides left or right, by tab order.
- Tap the current stack's button: go back to the root path of the stack. The page slides back. If the root is not in the history (for example after a deep link), it opens the root.
- Tap it again on the root path: scroll the page to the top with `scrollToTop()`. It scrolls the window, and the visible `<Scroll main>` box.
- It is selected (`aria-current`) while its stack is the current stack. On a floating page (for example a deep link or a login page), no stack button is selected.
- `stack` must be one of the `stacks` on `<Navigation>`.
- It takes the usual `<Button>` props, except `href`, `onClick` and `selected`.
- Without the browser Navigation API, and in a server render, it is a plain link to the stack's root. It is selected while its stack is the starting stack.
- In a server-rendered app, the render that hydrates is also a link, so it matches the server HTML. Then it renders again as a button.

## Usage

```tsx
import { Navigation, StackButton } from "shelving/ui";
import { HomeIcon, SearchIcon, UserIcon } from "./icons.js";

<Navigation stacks={["/home", "/discover", "/profile"]} scope={undefined}>
	{/* … */}
	<nav className="tab-bar">
		<StackButton stack="/home" title="Home">
			<HomeIcon />
		</StackButton>
		<StackButton stack="/discover" title="Discover">
			<SearchIcon />
		</StackButton>
		<StackButton stack="/profile" title="Profile">
			<UserIcon />
		</StackButton>
	</nav>
</Navigation>;
```

## Styling

`<StackButton>` renders a `<Button>`, so it has the same styling hooks. See `<Button>`.


## Signatures

```ts
StackButton({ stack, ...props }: StackButtonProps): ReactElement
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `props` | `StackButtonProps` |  |
| `.stack` | `AbsolutePath` | Root path of the stack this button opens. It must be one of the `stacks` on `<Navigation>`. Read only. |

## Returns

| Type | Description |
| --- | --- |
| `ReactElement` |  |
