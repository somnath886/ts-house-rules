# no-raw-html.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. The `house/no-raw-html`
rule (security rule 6, "render data as text"): no `dangerouslySetInnerHTML`,
no `innerHTML`/`outerHTML` assignment, no `insertAdjacentHTML`, and no
`document.write`/`writeln`. It is in every preset. The shadcn preset turns
it off under `**/components/ui/**`, whose generated primitives (the chart's
`<style>`) inject static CSS built from config, never data. Any other use
is static and data-free, and takes an
`eslint-disable-next-line house/no-raw-html` directive listed with its
reason under `## Suppressions` in the sibling `.md`. `house/no-comments`
honours that entry because the rule is in the `suppressible` setting by
default. A project that sets `suppressible: []` locks it again; the
messages then point at a per-file override in the ESLint config instead, so
the two rules never contradict each other.

## Constants

- `noRawHtml`: the ESLint rule; messages `attribute`, `assignment` and
  `call`, each ending with the exception sentence `HouseRawHtml.exception`
  picks.

```ts
const noRawHtml: import("eslint").Rule.RuleModule
```

## `HouseRawHtml`

Recognises the raw HTML sinks the rule reports.

```ts
class HouseRawHtml {
  static PROPERTIES: Set<string>
  static ATTRIBUTE: string
  static EXCEPTIONS: { listed: string; config: string }
  static name(member: object | null | undefined): string | null
  static isAttribute(node: object): boolean
  static isAssignment(node: object): boolean
  static isCall(node: object): boolean
  static exception(rule: string, settings: object): string
}
```

- `PROPERTIES`: `innerHTML` and `outerHTML`.
- `ATTRIBUTE`: `dangerouslySetInnerHTML`.
- `EXCEPTIONS`: the two exception sentences, with a `{{rule}}` placeholder:
  `listed` (add the directive and list it under `## Suppressions`) and
  `config` (add a per-file override in the ESLint config).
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
- `exception(rule, settings)`: the sentence that tells the author how a
  static, data-free use is exempted: `listed` when `settings.suppressible`
  holds `rule`, else `config`.
  - `rule`: the rule's full name as registered (`house/no-raw-html`).
  - `settings`: resolved settings; `suppressible` is read.

None of the methods throws.

## Tests

`no-raw-html.test.mjs`: the rule's valid and invalid cases (text rendering,
`textContent`, look-alike names; each sink with its message), `name` on
static, literal-computed and dynamic members, both exception sentences, and
the rule run together with `house/no-comments` through `Linter`: the
suppression its message asks for is accepted when listed, refused when
unlisted, and refused with the config sentence when the rule is locked.
