# docs-config.mjs

Layer: `@ts-house-rules/docs` `src/` (Node only, framework-free). Loads the `docs` part of
the house config and fills in the defaults. The config is the object a repo's
`house.config.mjs` (or `house.config.js`) exports by default, else the `house` key of its
`package.json`; it may hold keys for other house tools (the ESLint plugin's
`defineHouseConfig` returns the same object), and only `docs` is read here. A list given in the
config replaces the default list; it is never merged.

```js
export default {
  docs: {
    roots: ["src", "scripts"],
    requireDocs: ["src"],
    privateDirs: ["src/generated"],
    ignore: ["*.config.*", "*.stories.tsx"],
    barrels: ["index"],
    languages: ["ts", "tsx"],
    baseline: "house-docs-baseline.json",
  },
}
```

## `DocsConfig`

Reads and validates the config. `load` and `read` throw on a config file that fails to import or
a `package.json` that is not JSON; `from` and `normalize` throw on a wrong shape, naming the
file and the key.

```ts
class DocsConfig {
  static FILES: ["house.config.mjs", "house.config.js"]
  static PACKAGE_KEY: "house"
  static DOCS_KEY: "docs"
  static DEFAULTS: Readonly<DocsOptions>
  static PATHS: Set<string>
  static RULE_KEYS: Map<string, string[]>
  static SHAPED: Map<string, (given: unknown, where?: string) => unknown>
  static load(root: string, file?: string | null): Promise<DocsOptions>
  static importFile(file: string): Promise<unknown>
  static read(
    root: string,
    file?: string | null,
  ): Promise<{ origin: string | null; value: unknown }>
  static isObject(value: unknown): boolean
  static from(value: unknown, origin?: string | null): DocsOptions
  static normalize(docs: Record<string, unknown>, where?: string): DocsOptions
  static clean(key: string, list: string[] | string): string[] | string
  static path(entry: string): string
}
```

`DocsOptions`, with every path relative to the root and written without `./` (`"."` becomes
`""`, the whole root):

| Key             | Default                                                                                                 | Meaning                                                                                                |
| --------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `roots`         | `["."]`                                                                                                 | folders walked for sources and docs                                                                    |
| `requireDocs`   | `roots`                                                                                                 | folders whose sources must have a sibling doc (`nodoc`); a doc elsewhere in the roots is still checked |
| `guides`        | `["docs"]`                                                                                              | folders of free-form Markdown: never orphans, and their code is not a source                           |
| `orphanDirs`    | `[]`                                                                                                    | folders where the `headings` format reports `orphan` too, at any depth; the `house` format ignores it  |
| `skipDirs`      | `node_modules`, `dist`, `build`, `coverage`, `out`, `public`, `vendor`, `__snapshots__`, `__fixtures__` | folder names skipped anywhere; folders starting with `.` are always skipped                            |
| `privateDirs`   | `[]`                                                                                                    | paths (folders or files) skipped entirely                                                              |
| `ignore`        | `["*.config.*"]`                                                                                        | file globs skipped (`*`, `?`, `**`); a glob without `/` matches the base name, one with `/` the path   |
| `barrels`       | `["index"]`                                                                                             | base names of barrel files; only `barrelRules` apply to them                                           |
| `extensions`    | `.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs`                                            | source extensions; `.d.ts` files are never sources                                                     |
| `testInfixes`   | `[".test", ".spec"]`                                                                                    | a file named `<base><infix><extension>` is a test, not a source                                        |
| `standalone`    | `README.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `LICENSE.md`                                            | doc names that are never orphans                                                                       |
| `languages`     | `ts`, `tsx`, `mts`, `cts`, `typescript`, `js`, `jsx`, `mjs`, `cjs`, `javascript`                        | code-block languages that hold a declaration (lower-cased)                                             |
| `baseline`      | `"house-docs-baseline.json"`                                                                            | the baseline file, relative to the root                                                                |
| `baselineRules` | every rule (`DocsFindings.RULES`)                                                                       | rules whose findings may be counted in the baseline; any other rule always fails and is never written  |
| `barrelRules`   | `["stale"]`                                                                                             | rules a barrel's doc is checked against (`parse` always applies); any of `DocsFindings.DOC_RULES`      |

- `FILES`: the config files tried, in order.
- `PACKAGE_KEY`: the `package.json` key read when there is no config file.
- `DOCS_KEY`: the key of the docs options inside the config.
- `DEFAULTS`: the table above (`requireDocs: null` means "the roots").
- `PATHS`: the keys whose entries are paths and get `path`.
- `RULE_KEYS`: the keys that hold rule names, each with the names it accepts (`baselineRules`:
  `DocsFindings.RULES`; `barrelRules`: `DocsFindings.DOC_RULES`).
- `SHAPED`: the keys that are not lists, each with the function that validates and fills it:
  `format` (`DocsProfile.normalize`: `house` or `headings`), `routes` (`DocsRoutes.normalize`),
  `next` (`NextPageExtensions.normalize`) and `site` (`SiteConfig.normalize`, the options of
  `house-docs build`).
- `load(root, file)`: the options of the repo at `root`, defaults filled.
  - `root`: the absolute root folder.
  - `file`: a config file to read instead of looking for one, relative to `root` or absolute;
    default `null`.
  - Returns the normalised options; throws like `read` and `from`.
- `importFile(file)`: a config module's default export, or the module namespace without one.
  - `file`: an absolute path.
- `read(root, file)`: the raw config and where it came from: the given `file` (origin: its path
  relative to the root), else the first of `FILES`, else `package.json#house`, else
  `{ origin: null, value: {} }`.
  - `root`: the absolute root folder.
  - `file`: as in `load`; throws `house config not found: <path>` when it does not exist.
- `isObject(value)`: a non-null, non-array object.
  - `value`: anything.
- `from(value, origin)`: the options of a whole config object.
  - `value`: the config, `{ docs?: {...} }`; other keys are ignored.
  - `origin`: named in errors; default `"house config"`.
  - Throws `<origin>: must export an object` or ``<origin>: `docs` must be an object``.
- `normalize(docs, where)`: every key validated and filled from `DEFAULTS`.
  - `docs`: the `docs` object.
  - `where`: named in errors; default `"house config"`.
  - Throws on an unknown key (``unknown key `docs.<key>` ``), a list that is not an array of
    non-empty strings, an extension without a leading dot, a rule name a `RULE_KEYS` list does
    not accept, an empty `baseline`, a `SHAPED` value its function refuses (each error names the
    key, down to `docs.site.packages[1]`), or `docs.next.pageExtensions` on without
    `docs.routes.under` (`NextPageExtensions.requireRoutes`).
- `clean(key, list)`: a copy of a list, its paths normalised (`PATHS`) or languages lower-cased;
  the `baseline` string passes through.
  - `key`: the option name.
  - `list`: its value.
- `path(entry)`: a posix path relative to the root, without leading `./` or a trailing `/`.
  - `entry`: a configured path; backslashes become slashes.

## Tests

`docs-config.test.mjs`: the defaults and `requireDocs` following `roots`; lists replacing
defaults, cleaned paths (`orphanDirs` too) and languages, other top-level keys ignored; every refusal (not an
object, `docs` not an object, an unknown key, a string list (`orphanDirs` as a string too), an
empty entry, an extension
without a dot, an empty baseline); the rule lists and their refusals; path normalising; loading
with nothing configured, from `package.json#house`, preferring `house.config.mjs`, from an
explicit file (relative or absolute, or missing), and naming the file in an error.
