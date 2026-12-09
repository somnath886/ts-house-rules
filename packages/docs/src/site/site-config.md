# site-config.mjs

Layer: `@ts-house-rules/docs` `src/site` (Node only, framework-free). The options of
`house-docs build`, the `docs.site` object of the house config. It imports none of the site
packages, so the check can validate a config that has a `site` block.

| Key            | Default              | Meaning                                                                                                |
| -------------- | -------------------- | ------------------------------------------------------------------------------------------------------ |
| `name`         | `package.json` name  | the site's name: the brand, the page titles (`<name> docs`) and the home heading                       |
| `out`          | `"docs-site"`        | the output folder, inside the root; the check and the walk never read it                               |
| `sourceBase`   | `null`               | a URL source buttons link under; `null` links to `vscode://file<path>`                                 |
| `packages`     | `[]`                 | `[]`: an app, one tree of `docs.roots` and `docs.guides`. Else a monorepo, a section per package       |
| `linkRoots`    | `[]`                 | extra folders a backticked path may start with (`public`); `docs.roots` and `docs.guides` always count |
| `requiredDirs` | `[]`                 | folders whose missing docs get their own "Required, missing" column in the report                      |
| `coverageNote` | `null`               | the sentence under the report's Coverage heading; backticks become code                                |
| `checkCommand` | `"house-docs check"` | how the report names the check (`pnpm docs:check`)                                                     |
| `tones`        | `TONES`              | `[pattern, tone]` pairs that colour a layer chip of one or two words; first match wins                 |

A `packages` entry is a package folder (`apps/web`) or every folder of one (`packages/*`), inside
the root; no other glob. Each entry must find at least one folder with a `package.json` inside
`docs.roots` when the site is built (`SiteTree.packages`).

## `SiteConfig`

Validates `docs.site` and fills the defaults. Every error names the file and the key, down to
the entry (`docs.site.packages[1]`).

```ts
class SiteConfig {
  static OUT: "docs-site"
  static TONE_NAMES: string[]
  static TONES: [string, string][]
  static DEFAULTS: Readonly<SiteOptions>
  static TEXT: Set<string>
  static PATHS: Set<string>
  static EACH: "/*"
  static GLOB: RegExp
  static SCHEME: RegExp
  static path(entry: string): string
  static text(key: string, given: unknown, where: string): string | null
  static paths(key: string, given: unknown, where: string): string[]
  static inside(path: string): boolean
  static packages(given: unknown, where: string): string[]
  static out(given: unknown, where: string): string
  static sourceBase(given: unknown, where: string): string | null
  static tones(given: unknown, where: string): [RegExp, string][]
  static normalize(given: unknown, where?: string): SiteOptions
  static manifestName(root: string): string | null
  static resolve(root: string, site: SiteOptions): SiteOptions
}
```

- `OUT`: the default output folder.
- `TONE_NAMES`: the chip colours: `amber`, `blue`, `green`, `violet`, `slate`, `neutral`.
- `TONES`: the default pairs (server words amber, client words blue, shared words green,
  export words violet, tooling words slate).
- `DEFAULTS`: the table above.
- `TEXT`: the keys that hold one string.
- `PATHS`: the keys that hold paths.
- `EACH`: the `/*` suffix a `packages` entry may end with.
- `GLOB`: the glob characters a `packages` entry may not hold otherwise.
- `SCHEME`: what a `sourceBase` URL starts with (`https://`, `vscode://`, …).
- `path(entry)`: a posix path without leading `./` or a trailing `/`.
  - `entry`: a configured path.
- `text(key, given, where)`: a non-empty string, or `null` where the default is `null`.
  - `key`: the option name.
  - `given`: its value.
  - `where`: named in errors.
- `paths(key, given, where)`: a list of cleaned paths, each inside the root (`inside`).
  - `key`: the option name.
  - `given`: its value.
  - `where`: named in errors.
- `inside(path)`: whether a cleaned path names a folder inside the root: not empty, not `.`,
  not absolute, no `..` segment.
  - `path`: a cleaned path.
- `packages(given, where)`: the `paths` of `packages`, each a folder or `folder/*`, none twice.
  - `given`: the configured list.
  - `where`: named in errors.
- `out(given, where)`: the cleaned output folder, inside the root.
  - `given`: the configured folder.
  - `where`: named in errors.
- `sourceBase(given, where)`: `null`, or a URL with a scheme.
  - `given`: the configured URL.
  - `where`: named in errors.
- `tones(given, where)`: the pairs with each pattern compiled case-insensitively; a `RegExp`
  is kept as given.
  - `given`: the configured pairs.
  - `where`: named in errors.
- `normalize(given, where)`: every key validated and filled.
  - `given`: the `docs.site` object, or nothing.
  - `where`: named in errors; default `"house config"`.
  - Throws on a value that is not an object, an unknown key or a wrong shape.
- `manifestName(root)`: the `name` of the root `package.json`, or `null`.
  - `root`: the repo root.
- `resolve(root, site)`: the options with `name` filled: the configured one, else the
  manifest's, else the folder's name.
  - `root`: the repo root.
  - `site`: the normalised options.

Used by: `docs-config.mjs` (`normalize`), `site-build.mjs` (`resolve`, `OUT`).

## Tests

`site-config.test.mjs`: the defaults; cleaned paths and compiled tones; every refusal, each
naming its key (a `packages` string, an empty entry, a deep glob, a path outside the root, a
repeated entry, an `out` of `.` or `..`, a `sourceBase` without a scheme); the same refusal
through `DocsConfig`; the three sources of the name.
