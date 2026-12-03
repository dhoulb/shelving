# DocumentationFrame

- Kind: component
- Import: `import { DocumentationFrame } from "shelving/ui";`

Show a live preview of playground code in an `<iframe>` of the playground frame page.
- The frame page loads only the shelving styles, so the preview looks the same as in a real app, and the docs site styles do not leak in.
- The code and CSS go in the frame URL hash, so a change runs again without a reload.
- The frame grows to fit its content: the frame page posts its height to this component.
- The frame loads lazily, when it scrolls near the screen.
- The frame is sandboxed with `allow-scripts` and `allow-forms` only, so it has an opaque origin. Code in the hash cannot read or change the docs site, its storage, or its cookies.

Show a live preview of TSX and CSS in an `<iframe>` of the playground frame page. `<DocumentationLive>` and `<DocumentationPlaygroundPage>` use it.

**Things to know:**

- The docs build writes the frame page to `frame.html` (`PLAYGROUND_FRAME_PATH`) at the site root. It loads the shelving styles only, so the preview looks as it does in a real app.
- The code and CSS go in the frame URL hash (see `formatPlaygroundHash()`). A new hash runs the code again without a reload.
- The frame page loads the TypeScript compiler from esm.sh to transpile the code, and imports it as a module. Its import map resolves `shelving/*` to the shelving build of the same docs site, and `react` and `react-dom` to esm.sh. Any other import fails.
- The frame grows to fit its content. The frame page posts its height as a `PLAYGROUND_HEIGHT_MESSAGE` message.
- The frame loads lazily, when it scrolls near the screen.
- The frame has `sandbox="allow-scripts allow-forms"`, so it runs with an opaque origin. The code cannot read or change the docs site, its storage, or its cookies. Forms work, but links that open a new tab and pop-ups do not.
- The frame page runs code only when its origin is opaque. If you open `frame.html#code=…` directly, it runs nothing.
- The frame page and its modules must be served with `Access-Control-Allow-Origin: *`, because requests from an opaque origin are cross-origin. GitHub Pages and `bun run docs:start` both do this.

## Usage

```tsx
import { DocumentationFrame } from "shelving/ui";

<DocumentationFrame code={`import { Button } from "shelving/ui";\n<Button>Hi</Button>`} css=":root { --radius-normal: 4px; }" />;
```

## Styling

The frame has no border, radius, or margin. It fills the width of its parent, so the parent sets the look around it (see `<DocumentationLive>`). The space around the preview comes from padding inside the frame page.

Override these hooks at `:root`.

| Variable                           | Styles                                | Default |
| ---------------------------------- | ------------------------------------- | ------- |
| `--documentation-frame-background` | Fill behind the frame before it loads | `white` |
| `--documentation-frame-height`     | Minimum height (one length)           | `4rem`  |


## Signatures

```ts
DocumentationFrame({ code, css, title = "Preview", className }: DocumentationFrameProps): ReactElement
```

## Parameters

| Param | Type | Description |
| --- | --- | --- |
| `props` | `DocumentationFrameProps` |  |
| `.title` | `string \| undefined` | Accessible title of the frame. Defaults to `"Preview"`. |

## Returns

| Type | Description |
| --- | --- |
| `ReactElement` |  |
