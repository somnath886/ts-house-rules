# plugin.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. The ESLint plugin object
(namespace `house`) with its rules and preset configs, and the entry point
that turns a house config into flat configs.

## Constants

- `housePlugin`: the plugin: `meta` (`name`, `version`, `namespace:
"house"`), the six rules (`file-naming`, `index-reexports-only`,
  `lib-layout`, `no-comments`, `no-raw-html`, `private-imports`, `sibling-test`) and
  `configs` (`base`, `recommended`, `library`, `next`, `vite`, `shadcn`, each
  an array to spread).

```ts
const housePlugin: import("eslint").ESLint.Plugin
```

## `HousePlugin`

The one entry point from a house config to ESLint flat configs.

```ts
class HousePlugin {
  static configure(config: HouseConfig): import("eslint").Linter.Config[]
}
```

- `configure(config)`: validates a house config (`HouseSettings.define`) and
  returns `HousePresets.fromConfig` for it: the base preset, the presets the
  config names, and the config itself as shared settings. Use it to share one
  `house.config.mjs` between ESLint and `house-repo-check`.
  - `config`: the house config.
  - Throws `TypeError` for an unknown key or preset.

## Tests

`plugin.test.mjs`: the plugin shape, an end-to-end `Linter` run with rule
options, and `configure` with and without the docs and commit hook keys.
