# settings.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. The one settings model
shared by the rules, the presets, the repo check and `house.config.mjs`.
Settings come in layers: the core defaults, then each preset layer in a
fixed order, then the house config, then a rule's own options.

## Constants

- `defineHouseConfig`: `HouseSettings.define`, exported under the name a
  `house.config.mjs` imports.

```ts
const defineHouseConfig: (config: HouseConfig) => HouseConfig
```

## `HouseSettings`

Merges and validates settings. Lists from presets are concatenated, so
presets compose. The house config and rule options add to every list too,
except `roots`, `testedRoots`, `testExtensions` and `privateFolders`, which
they replace. Plain objects (`naming`, `aliases`, `libLayout`) merge key by
key; `libLayout: false` switches the layout off.

```ts
class HouseSettings {
  static KEYS: string[]
  static PASSTHROUGH_KEYS: string[]
  static NAMING_KEYS: string[]
  static CORE: object
  static DEFAULT_ROOTS: string[]
  static DEFAULT_TEST_EXTENSIONS: string[]
  static LAYER_ORDER: string[]
  static REPLACED_BY_CONFIG: Set<string>
  static cache: Map<string, object>
  static isPlain(value: unknown): boolean
  static unique(values: unknown[]): unknown[]
  static merge(base: object, layer: object, replace?: Set<string>): object
  static rank(name: string): number
  static define(config: HouseConfig): HouseConfig
  static own(config: HouseConfig): object
  static layered(layers?: Record<string, object>): object
  static resolve({
    layers,
    config,
    options,
  }?: {
    layers?: object
    config?: object
    options?: object
  }): object
  static normalize(merged: object): object
}
```

Static data:

- `KEYS`: the settings keys: `root`, `presets`, `baseline`, `roots`,
  `testedRoots`, `privateDirs`, `skipDirs`, `testExtensions`, `aliases`,
  `naming`, `privateFolders`, `libLayout`, `suppressionPrefix`. Rule options
  accept exactly these.
- `PASSTHROUGH_KEYS`: `docs` (read by the docs-check package) and
  `commitHygiene` (read by the Claude plugin's commit hook). A house config
  may hold them; their contents are not validated and never reach the rules
  or the repo check.
- `NAMING_KEYS`: `componentCase`, `qualifiers`, `reserved`, `dirPatterns`,
  `generated`.
- `CORE`: the defaults every resolution starts from (skip `node_modules`,
  `dist`, `build`, `coverage`, `__snapshots__`; PascalCase components;
  qualifiers `.test` and `.d`; `index` reserved; `__name__` directories
  allowed; suppression prefix `house/`).
- `DEFAULT_ROOTS`: `src`, used for `roots` and `testedRoots` when no layer
  sets them.
- `DEFAULT_TEST_EXTENSIONS`: `.test.ts`, `.test.tsx`, `.test.mts`,
  `.test.js`, `.test.jsx`, `.test.mjs`.
- `LAYER_ORDER`: `base`, `library`, `next`, `vite`, `shadcn`; unknown layer
  names come after, alphabetically.
- `REPLACED_BY_CONFIG`: the lists the config and options replace.
- `cache`: resolved settings by input, so each rule resolves once per
  config.

Methods:

- `isPlain(value)`: a non-null, non-array object.
  - `value`: anything.
- `unique(values)`: `values` without repeats, compared as JSON.
  - `values`: any list.
- `merge(base, layer, replace)`: a new object with `layer` merged into
  `base`: arrays concatenated (or replaced for keys in `replace`), plain
  objects merged recursively, other defined values replaced.
  - `base`: the object so far; not changed.
  - `layer`: the object to merge in; `undefined` values are skipped.
  - `replace`: top-level keys whose arrays replace; default empty.
- `rank(name)`: the position of a layer name in `LAYER_ORDER`.
  - `name`: a preset name.
- `define(config)`: checks a house config and returns it unchanged.
  - `config`: the house config.
  - Throws `TypeError` "house config: expected an object", "house config:
    unknown key "<key>"", "house config: "naming" must be an object" or
    "house config: unknown key "naming.<key>"".
- `own(config)`: `config` without the `PASSTHROUGH_KEYS`.
  - `config`: the house config.
- `layered(layers)`: `CORE` with every layer merged in order, then the
  default roots and test extensions where still empty.
  - `layers`: preset layers by name; default `{}`.
- `resolve({ layers, config, options })`: the resolved settings for one
  combination of layers, config and rule options; cached. The argument is
  one object, default `{}`.
  - `layers`: preset layers by name (`HousePresets.layersFor`); default `{}`.
  - `config`: the house config; default `{}`.
  - `options`: a rule's first option object; default `{}`.
  - Returns the settings with `naming.dirRegexes`, compiled
    `privateFolders[].regex`, and `libLayout` either `null` or
    `{ dir, layers, allow }`. Throws only on an invalid regex source.
- `normalize(merged)`: the compile step of `resolve`.
  - `merged`: merged settings.

## Tests

`settings.test.mjs`: defaults, layer order, replace and add semantics, rule
options, `libLayout` enabling, private folder regexes, caching, the
passthrough keys, and every `define` error.
