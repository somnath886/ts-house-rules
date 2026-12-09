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
except `roots`, `testedRoots`, `commentRoots`, `skipDirs`,
`testExtensions`, `privateFolders`, `suppressionPrefix` (when it is a
list) and `suppressible`, which they replace.
Plain objects (`naming`, `aliases`, `libLayout`) merge key by key;
`libLayout: false` switches the layout off. Inside `naming` the lists are
added to as well, unless the same object names them in `naming.replace`:
then its `reserved`, `dirPatterns`, `qualifiers` or `generated` list stands
alone, which is how a project tightens what a preset allows.

```ts
class HouseSettings {
  static KEYS: string[]
  static PASSTHROUGH_KEYS: string[]
  static NAMING_LISTS: string[]
  static NAMING_KEYS: string[]
  static ORPHAN_TESTS: string[]
  static CONFIG_LABEL: string
  static OPTIONS_LABEL: string
  static CORE: object
  static DEFAULT_ROOTS: string[]
  static DEFAULT_TEST_EXTENSIONS: string[]
  static LAYER_ORDER: string[]
  static REPLACED_BY_CONFIG: Set<string>
  static cache: Map<string, object>
  static isPlain(value: unknown): boolean
  static unique(values: unknown[]): unknown[]
  static isPrefix(value: unknown): boolean
  static merge(base: object, layer: object, replace?: Set<string>): object
  static rank(name: string): number
  static validate<T extends object>(value: T, label: string, keys: string[]): T
  static define(config: HouseConfig): HouseConfig
  static options<T extends object>(options: T): T
  static own(config: HouseConfig): object
  static layered(layers?: Record<string, object>): object
  static apply(base: object, layer: object): object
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
  `testedRoots`, `commentRoots`, `privateDirs`, `skipDirs`,
  `testExtensions`, `orphanTests`, `aliases`, `naming`, `privateFolders`,
  `libLayout`, `suppressionPrefix`, `suppressible`. Rule options accept
  exactly these.
- `PASSTHROUGH_KEYS`: `docs` (read by the `@ts-house-rules/docs` package) and
  `commitHygiene` (read by the commit hook, shelved since 0.6.1). A house config
  may hold them; their contents are not validated and never reach the rules
  or the repo check.
- `NAMING_LISTS`: the lists inside `naming`: `qualifiers`, `reserved`,
  `dirPatterns`, `generated`. The names `naming.replace` may hold.
- `NAMING_KEYS`: `componentCase`, the `NAMING_LISTS` and `replace`.
- `ORPHAN_TESTS`: the `orphanTests` modes: `free` (a test may add one free
  kebab qualifier to its source's name), `listed` (only qualifiers listed in
  `naming.qualifiers`), `exact` (none).
- `CONFIG_LABEL`, `OPTIONS_LABEL`: how an error names what it refused:
  `house config` and `house rule options`.
- `CORE`: the defaults every resolution starts from (skip `node_modules`,
  `dist`, `build`, `coverage`, `__snapshots__`; orphan tests `free`;
  PascalCase components; qualifiers `.test` and `.d`; `index` reserved;
  `__name__` directories allowed, digits and hyphens included; suppression
  prefix `house/`, with `house/no-raw-html` suppressible).
- `DEFAULT_ROOTS`: `src`, used for `roots` and `testedRoots` when no layer
  sets them.
- `DEFAULT_TEST_EXTENSIONS`: `.test.ts`, `.test.tsx`, `.test.mts`,
  `.test.js`, `.test.jsx`, `.test.mjs`.
- `LAYER_ORDER`: `base`, `library`, `next`, `vite`, `shadcn`; unknown layer
  names come after, alphabetically.
- `REPLACED_BY_CONFIG`: the lists the config and options replace: `roots`,
  `testedRoots`, `commentRoots`, `skipDirs`, `testExtensions`,
  `privateFolders`, `suppressionPrefix`, `suppressible`. A
  `suppressionPrefix` string always replaced; a list now does too, so the
  rule options can narrow the config's list or clear it with `[]`. A `skipDirs` list therefore stands
  alone: the built-in names and a preset's additions apply only while the
  config sets none, so tracked sources in a folder named `coverage` or
  `build` can be checked.
- `cache`: resolved settings by input, so each rule resolves once per
  config.

Methods:

- `isPlain(value)`: a non-null, non-array object.
  - `value`: anything.
- `unique(values)`: `values` without repeats, compared as JSON.
  - `values`: any list.
- `isPrefix(value)`: `value` is a string or a list of strings: the shapes
  `suppressionPrefix` accepts. `""` and `[]` pass; an empty string is a
  prefix of every rule name (every rule locked), an empty list locks none.
  - `value`: anything.
- `merge(base, layer, replace)`: a new object with `layer` merged into
  `base`: arrays concatenated (or replaced for keys in `replace`), plain
  objects merged recursively, other defined values replaced.
  - `base`: the object so far; not changed.
  - `layer`: the object to merge in; `undefined` values are skipped.
  - `replace`: top-level keys whose arrays replace; default empty.
- `rank(name)`: the position of a layer name in `LAYER_ORDER`.
  - `name`: a preset name.
- `validate(value, label, keys)`: checks a settings object and returns it
  unchanged. The one check behind `define` and `options`, so a rule's
  options are held to what the house config is held to.
  - `value`: the object to check.
  - `label`: the start of every error message.
  - `keys`: the top-level keys allowed.
  - Throws `TypeError` "<label>: expected an object", "<label>: unknown
    key "<key>"", "<label>: "naming" must be an object", "<label>: unknown
    key "naming.<key>"", "<label>: "naming.replace" lists any of …" (not a
    list, or a name outside `NAMING_LISTS`), "<label>: "orphanTests" is
    one of …" or "<label>: "suppressionPrefix" is a string or a list of
    strings".
- `define(config)`: `validate` for a house config (`KEYS` and
  `PASSTHROUGH_KEYS`), labelled `house config`.
  - `config`: the house config.
  - Throws the `validate` errors.
- `options(options)`: `validate` for a rule's options (`KEYS` only),
  labelled `house rule options`. An unknown `orphanTests` mode or an
  unknown name in `naming.replace` is an error here too; it used to mean
  `free` and to be ignored.
  - `options`: a rule's first option object.
  - Throws the `validate` errors.
- `own(config)`: `config` without the `PASSTHROUGH_KEYS`.
  - `config`: the house config.
- `layered(layers)`: `CORE` with every layer merged in order, then the
  default roots and test extensions where still empty.
  - `layers`: preset layers by name; default `{}`.
- `apply(base, layer)`: `merge` with `REPLACED_BY_CONFIG`, then each list
  the layer names in its own `naming.replace` set to the layer's list (empty
  when the layer leaves it out). The step `resolve` runs for the config and
  again for the rule options.
  - `base`: the settings so far; not changed.
  - `layer`: a house config (without the passthrough keys) or a rule's
    options.
- `resolve({ layers, config, options })`: the resolved settings for one
  combination of layers, config and rule options; cached. The argument is
  one object, default `{}`.
  - `layers`: preset layers by name (`HousePresets.layersFor`); default `{}`.
  - `config`: the house config; default `{}`.
  - `options`: a rule's first option object; default `{}`. Checked with
    `options` before it is applied.
  - Returns the settings with `commentRoots` (the final `roots` unless set),
    `orphanTests`, `naming.dirRegexes`, compiled `privateFolders[].regex`,
    and `libLayout` either `null` or `{ dir, layers, allow }`. Throws the
    `validate` errors for the options, and on an invalid regex source. The
    config is checked where it is defined (`define`), not here.
- `normalize(merged)`: the compile step of `resolve`.
  - `merged`: merged settings.

## Tests

`settings.test.mjs`: defaults, layer order, replace and add semantics,
`skipDirs` replaced by the config and by rule options, comment roots
defaulting to the final roots, `naming.replace`, the orphan test mode and
the suppressible rules, the suppression prefix as a string or a list
(replaced by the options, cleared with `[]`, a second namespace's rule in
`suppressible`) and every shape it refuses, rule options and every error
for an option the config would refuse, `libLayout` enabling, private folder regexes, caching,
the passthrough keys, and every `define` error.
