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
  static KEY_SCHEMAS: Record<string, object>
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

- `KEY_SCHEMAS`: the JSON schema of the keys ESLint checks by value:
  `root` is a string, `orphanTests` is one of `HouseSettings.ORPHAN_TESTS`,
  `suppressionPrefix` is a string or a list of strings, and `naming` holds
  only `HouseSettings.NAMING_KEYS`, with `replace` a list of
  `HouseSettings.NAMING_LISTS` names.
- `OPTIONS_SCHEMA`: one object option with exactly the `HouseSettings.KEYS`,
  each with its `KEY_SCHEMAS` entry or any value; shared by every rule. A
  rule configured with an unknown mode or list name is an ESLint
  configuration error, as it is a `defineHouseConfig` error in the house
  config.
- `settings(context)`: `HouseSettings.resolve` of the context's layers,
  config and options.
  - `context`: the ESLint rule context.
  - Throws the `HouseSettings.options` errors when a caller that bypasses
    the schema passes options the schema would refuse.
- `root(context, settings)`: the `root` setting, else the ESLint `cwd`.
  - `context`: the ESLint rule context.
  - `settings`: resolved settings; default `settings(context)`.
- `file(context)`: the settings, root, physical file name, its root-relative
  path and whether it is `HouseScope.inTree`.
  - `context`: the ESLint rule context.

`root` and `file` throw only what `settings` throws.

## Tests

`rule-context.test.mjs`: the schema, the values it limits, ESLint refusing
a rule configured with an unknown mode or list name or a suppression
prefix that is not a string or a list of strings, the three settings
sources (a prefix list from the options replacing the config's), the root fallback and the file description inside and outside the
root.
