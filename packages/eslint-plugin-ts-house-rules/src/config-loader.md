# config-loader.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. Finds the house config for
the repo check: `house.config.mjs`, then `house.config.js`, then the
`house` key of `package.json`. The same file can feed ESLint through
`HousePlugin.configure` and the `@ts-house-rules/docs` package.

## `HouseConfigLoader`

Locates and imports the house config for one repository root, validating
it through `HouseSettings.define`.

```ts
class HouseConfigLoader {
  static FILES: string[]
  static importFile(file: string): Promise<HouseConfig>
  static load(
    root: string,
    explicit?: string | null,
  ): Promise<{ config: HouseConfig; source: string | null }>
}
```

- `FILES`: `house.config.mjs`, `house.config.js`.
- `importFile(file)`: imports the module and validates its default export,
  or its named exports when it has no default (`module.default ?? module`).
  - `file`: absolute path.
  - Throws what `HouseSettings.define` throws, or the import error.
- `load(root, explicit)`: the config and where it came from (`null` source
  and `{}` when there is none).
  - `root`: the repository root.
  - `explicit`: a path relative to `root` from `--config`; default `null`.
  - Throws `Error` "house config not found: <file>" for a missing explicit
    file, `SyntaxError` for an unreadable `package.json`, and validation
    errors.

## Tests

`config-loader.test.mjs`: the lookup order, `package.json#house`, no
config, an explicit file, named exports, the `docs` and `commitHygiene`
keys passing through, an unknown key and a missing file.
