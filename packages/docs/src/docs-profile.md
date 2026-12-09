# docs-profile.mjs

Layer: `@ts-house-rules/docs` `src/` (Node only, framework-free). Names the doc format a repo
checks against (`docs.format`) and says which checks each format runs. Both formats need a
sibling `.md` per source, a ``## `Name` `` heading that names a current export, and every
public method named in a backtick span.

| Format     | A const is documented by          | Format rules (`DocsFormat`)                                            | Tree rules               |
| ---------- | --------------------------------- | ---------------------------------------------------------------------- | ------------------------ |
| `house`    | the one `## Constants` code block | run: `constants`, `description`, `codeblock`, `signature`, `params`, … | `nodoc`, `orphan`, `dup` |
| `headings` | its own ``## `Name` `` heading    | not run: a section's prose is free-form                                | `nodoc` only (see `of`)  |

`headings` is the format of an app whose docs predate the house format: one heading per
export, consts and types included, with free-form prose under it. It runs no `orphan` or `dup`
rule and checks no H1 or `Layer:` line, so a Markdown note beside the code is not a finding. A
project opts back into `orphan` for chosen folders with `docs.orphanDirs`
(`DocsFindings.orphans`); the profile itself does not change.

## `DocsProfile`

Validates the format name and answers what it turns on.

```ts
class DocsProfile {
  static HOUSE: "house"
  static HEADINGS: "headings"
  static NAMES: string[]
  static PROFILES: Map<string, Profile>
  static normalize(given: unknown, where?: string): string
  static of(format: string | undefined): Profile
  static constantsBlock(format: string): boolean
  static formatRules(format: string): boolean
  static treeRules(format: string): string[]
  static shadowedNeedDoc(format: string): boolean
}
type Profile = {
  constantsBlock: boolean
  formatRules: boolean
  treeRules: string[]
  shadowedNeedDoc: boolean
}
```

- `HOUSE`: the default format, described in the package README.
- `HEADINGS`: one heading per export, consts and types included; nothing else is fixed.
- `NAMES`: both names, as `docs.format` accepts them.
- `PROFILES`: the table above, by name.
- `normalize(given, where)`: the format name, `house` when none is given.
  - `given`: the configured value.
  - `where`: named in errors; default `"house config"`.
  - Throws ``<where>: `docs.format` is one of house, headings`` on any other value.
- `of(format)`: the profile of a name; `house` for an unknown or missing one.
  - `format`: a format name.
- `constantsBlock(format)`: whether a name declared in the `## Constants` block counts as
  documented.
  - `format`: a format name.
- `formatRules(format)`: whether `DocsFormat.check` runs on a doc.
  - `format`: a format name.
- `treeRules(format)`: the tree rules `DocsFindings.tree` reports, a copy.
  - `format`: a format name.
- `shadowedNeedDoc(format)`: whether a source that shares its base name with the source its doc
  pairs with (`a.ts` beside `a.tsx`) is reported as `nodoc`. In `headings` it is: the doc
  belongs to the last of them in path order. In `house` the pair is one `dup` finding instead.
  - `format`: a format name.

Used by: `docs-config.mjs` (`normalize`) and `docs-findings.mjs`.

## Tests

`docs-profile.test.mjs`: the default and the refusal; what each format turns on; one house doc
and one heading-per-export doc checked in both formats; stale headings and unnamed methods
still reported in `headings`; the tree rules of each format on one hand-made tree (no orphan or
`dup` in `headings`, the shadowed twin a `nodoc`).
