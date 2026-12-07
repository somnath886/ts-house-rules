# rule-context.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. How a rule turns its ESLint
context into settings and a root-relative path. Settings come from
`settings.house.layers` (the presets), `settings.house.config` (the house
config) and the rule's first option, in that order.

## `HouseRuleContext`

The one place a rule reads its settings and file path from, so every rule
resolves them the same way.

```ts
class HouseRuleContext {
  static OPTIONS_SCHEMA: object[]
  static settings(context: object): object
  static root(context: object, settings?: object): string
  static file(context: object): {
    settings: object
    root: string
    filename: string
    rel: string
    inTree: boolean
  }
}
```

- `OPTIONS_SCHEMA`: one object option with exactly the `HouseSettings.KEYS`
  (`root` must be a string); shared by every rule.
- `settings(context)`: `HouseSettings.resolve` of the context's layers,
  config and options.
  - `context`: the ESLint rule context.
- `root(context, settings)`: the `root` setting, else the ESLint `cwd`.
  - `context`: the ESLint rule context.
  - `settings`: resolved settings; default `settings(context)`.
- `file(context)`: the settings, root, physical file name, its root-relative
  path and whether it is `HouseScope.inTree`.
  - `context`: the ESLint rule context.

None of the methods throws.

## Tests

`rule-context.test.mjs`: the schema, the three settings sources, the root
fallback and the file description inside and outside the root.
