# no-raw-html.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. The `house/no-raw-html`
rule (security rule 6, "render data as text"): no `dangerouslySetInnerHTML`,
no `innerHTML`/`outerHTML` assignment, no `insertAdjacentHTML`, and no
`document.write`/`writeln`. It is in every preset. The shadcn preset turns
it off under `**/components/ui/**`, whose generated primitives (the chart's
`<style>`) inject static CSS built from config, never data. Any other use
needs a `## Suppressions` entry with its reason.

## Constants

- `noRawHtml`: the ESLint rule; messages `attribute`, `assignment` and
  `call`.

```ts
const noRawHtml: import("eslint").Rule.RuleModule
```

## `HouseRawHtml`

Recognises the raw HTML sinks the rule reports.

```ts
class HouseRawHtml {
  static PROPERTIES: Set<string>
  static ATTRIBUTE: string
  static name(member: object | null | undefined): string | null
  static isAttribute(node: object): boolean
  static isAssignment(node: object): boolean
  static isCall(node: object): boolean
}
```

- `PROPERTIES`: `innerHTML` and `outerHTML`.
- `ATTRIBUTE`: `dangerouslySetInnerHTML`.
- `name(member)`: the property name of a member expression.
  - `member`: an ESTree node, or nothing.
  - Returns the name of `a.b` or `a["b"]`; `null` for a computed key that is
    not a literal or for anything that is not a member expression.
- `isAttribute(node)`: whether a JSX attribute is `dangerouslySetInnerHTML`.
  - `node`: a `JSXAttribute` node.
- `isAssignment(node)`: whether an assignment writes `innerHTML` or
  `outerHTML` (`el.dataset.innerHTML` is not a sink and passes).
  - `node`: an `AssignmentExpression` node.
- `isCall(node)`: whether a call is `insertAdjacentHTML` on anything, or
  `write`/`writeln` on `document` (another object's `write` passes).
  - `node`: a `CallExpression` node.

None of the methods throws.

## Tests

`no-raw-html.test.mjs`: the rule's valid and invalid cases (text rendering,
`textContent`, look-alike names; each sink with its message) and `name` on
static, literal-computed and dynamic members.
