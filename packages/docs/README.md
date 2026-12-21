# @ts-house-rules/docs

`house-docs` keeps a TypeScript or JavaScript codebase documented file by file, and renders
those docs as a static site.

- `house-docs check`: every source has a sibling Markdown doc (`plan-compact.ts` →
  `plan-compact.md`), kept in step with the source's exports and in one fixed format. Existing
  gaps go into a baseline that can only shrink.
- `house-docs build`: a static site of the same docs, one page per doc, with a home page, a page
  per folder and a report page that lists what the check finds.

It works on any layout: an app (one tree, such as a Next or Vite app) or a monorepo (a section
per package). Point it at the folders you want covered.

## Install

```sh
pnpm add -D --save-exact @ts-house-rules/docs typescript typescript-eslint
```

(`npm install -D --save-exact`, `yarn add -D --exact`, `bun add -d --exact`.) `typescript`
(`>=5.9.3 <6.1.0`) and `typescript-eslint` (`^8.69.0`) are peer dependencies; see
[Requirements](#requirements). The site's renderers (`react`, `react-dom`, `react-markdown`,
`remark-gfm`, `shiki`) are regular dependencies and come with the package. Run the bin through a
`package.json` script or your package manager's exec (`pnpm exec house-docs check`), never
`npx house-docs`: the bin name is not a package name.

## The house format

````md
# plan-compact.ts

Layer: `src/rows` (framework-free). What the file is for, in a sentence or two.

## Constants

- `MAX_ROWS`: rows read before the file is refused.

```ts
const MAX_ROWS: 200000
```

## `PlanCompact`

Makes a plan list only the columns its page uses.

```ts
class PlanCompact {
  static of(plan: Plan): Plan
  static keeps(column: ColumnPlan, used: ReadonlySet<string>): boolean
}
```

- `of(plan)`: every set compacted.
  - `plan`: a full or compact `Plan`.
- `keeps(column, used)`: whether a column stays.
  - `column`: the column to test.
  - `used`: the keys the page uses.

## Tests

What the colocated test covers.
````

Every doc follows the same layout:

- an H1 with the file name, then a `Layer:` paragraph;
- one `## Constants` section with one code block that declares every exported const;
- then one ``## `Name` `` section per other export: a description, a declaration code block
  (no bodies), and the parameters, each named in its own backtick span. React components list
  their props the same way.

Barrels (`index.*`) list the modules they re-export instead.

## What `check` checks

Each problem prints as one line: `<rule> <doc> <name>: <what>`.

| Rule                 | Fails when                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `nodoc`              | a source has no sibling doc (`<doc>` is the doc that should exist)                                                              |
| `orphan`             | a doc has no source with its base name (guides, `README.md` and the like excepted)                                              |
| `dup`                | two sources in one folder share a base name (`a.ts` and `a.tsx`)                                                                |
| `parse`              | the source does not parse                                                                                                       |
| `stale`              | a ``## `Name` `` heading names something the source no longer exports                                                           |
| `undoc`              | an export has no section (and is not in `## Constants`), or a class's public method is never named                              |
| `constants`          | an exported const has its own heading or is missing from the one `## Constants` code block, or that section is malformed        |
| `description`        | an export section has no prose before its code block                                                                            |
| `codeblock`          | an export section has no code block in an accepted language                                                                     |
| `codeblock-unparsed` | the declaration block does not parse (no `...` placeholders)                                                                    |
| `signature`          | the block's names differ from the source: class members, parameter names, order and `?` marks, props, type properties, zod keys |
| `params`             | a parameter, destructured key or prop is not named in its own backtick span after the block                                     |
| `guard`              | the Next guard is on and a doc would be served as a route, or `next.config` is missing or unreadable (see [Next](#next))        |

The check compares names, never types, so a block may simplify a type. Sources are parsed
with the typescript-eslint parser, so "export" means the same thing here as in the house lint
rules.

The `headings` format runs a subset: see [Formats](#formats). `guard` findings are never
baselined.

## Formats

`docs.format` picks the format the check holds docs to.

| Format              | Checks                                                                                                                                                                                             |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `"house"` (default) | every rule above, the format of [The house format](#the-house-format)                                                                                                                              |
| `"headings"`        | `nodoc`, `parse`, `stale` and `undoc`: every source has a doc, every export a ``## `Name` `` heading (constants too), every public method a backticked mention; `orphan` in `docs.orphanDirs` only |

The `headings` format is for a codebase whose docs name each export in a heading and describe it
in prose, without declaration blocks. It has no `orphan`, `dup` or format findings, except
`orphan` in the folders listed in `docs.orphanDirs`. Where two sources in a folder share a base
name (`a.ts`, `a.tsx`), one pairs with `a.md` and the other is reported as `nodoc`.

To keep the `orphan` check in part of a `headings` codebase, list those folders:

```js
export default {
  docs: { format: "headings", orphanDirs: ["lib/shared/kit", "components/kit"] },
}
```

A `.md` in one of them, at any depth, whose base name matches no source beside it is an
`orphan` finding, with the same rule id, message and baseline entry as in the `house` format.
Guides, the `standalone` names (`README.md` and the like) and folders outside the list are not
reported, and a doc beside only a test (`Foo.md` and `Foo.test.ts`) is an orphan, as it is in
the `house` format. The default `[]` reports none; the `house` format reports every orphan and
ignores the key.

## Usage

```sh
house-docs check                                 # exit 1 on anything new, worse, or fixed but still baselined
house-docs check --all                           # also print the baselined findings
house-docs check --update-baseline               # shrink the baseline after fixing docs
house-docs check --update-baseline --allow-grow  # accept new findings (needs sign-off)
house-docs check --root packages/web             # check another folder, with its own config
house-docs check --config tools/house.config.mjs # read the config from another file
house-docs build                                 # write the site to docs.site.out (docs-site)
house-docs build --out site --source-base https://host/repo/blob/main
house-docs --help
```

`--config` is resolved against the root (an absolute path works too) and replaces the lookup
of `house.config.mjs` and `package.json`. `build` takes `--root` and `--config` too; `--out` and
`--source-base` override `docs.site.out` and `docs.site.sourceBase`.

Exit codes: `0` clean, `1` problems or an error (bad config, bad baseline), `2` bad arguments or
an unknown subcommand. `build` exits `0` whatever the docs say: the check is the gate, the site
only reports.

## Config

Both subcommands read the `docs` key of the house config. They look in `house.config.mjs` (or
`house.config.js`) at the root first, then in the `house` key of `package.json`. Other keys in
that file belong to other house tools and are ignored here. Every key is optional. A list you
give replaces the default list; it is never merged with it.

```js
export default {
  docs: {
    roots: ["src", "scripts"],
    requireDocs: ["src"],
    privateDirs: ["src/generated"],
    ignore: ["*.config.*", "*.stories.tsx"],
    baseline: "house-docs-baseline.json",
  },
}
```

| Key             | Default                                                                                                 | Meaning                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `roots`         | `["."]`                                                                                                 | folders walked for sources and docs                                                                               |
| `requireDocs`   | same as `roots`                                                                                         | folders whose sources must have a doc; docs elsewhere in the roots are still checked                              |
| `guides`        | `["docs"]`                                                                                              | free-form Markdown folders: never orphans, their code is not a source                                             |
| `orphanDirs`    | `[]`                                                                                                    | folders (at any depth) where the `headings` format reports `orphan` too ([Formats](#formats)); `house` ignores it |
| `skipDirs`      | `node_modules`, `dist`, `build`, `coverage`, `out`, `public`, `vendor`, `__snapshots__`, `__fixtures__` | folder names skipped anywhere (folders starting with `.` always are)                                              |
| `privateDirs`   | `[]`                                                                                                    | paths skipped entirely                                                                                            |
| `ignore`        | `["*.config.*"]`                                                                                        | file globs (`*`, `?`, `**`); without a `/` they match the base name, with one the whole path                      |
| `barrels`       | `["index"]`                                                                                             | barrel base names: only `barrelRules` apply                                                                       |
| `extensions`    | `.ts .tsx .mts .cts .js .jsx .mjs .cjs`                                                                 | source extensions (`.d.ts` never counts)                                                                          |
| `testInfixes`   | `[".test", ".spec"]`                                                                                    | `x.test.ts` is a test, not a source; it shares `x.md`                                                             |
| `standalone`    | `README.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `LICENSE.md`                                            | docs that are never orphans                                                                                       |
| `languages`     | `ts tsx mts cts typescript js jsx mjs cjs javascript`                                                   | code-block languages that hold a declaration                                                                      |
| `baseline`      | `"house-docs-baseline.json"`                                                                            | the baseline file, relative to the root                                                                           |
| `baselineRules` | every rule                                                                                              | rules whose findings may go into the baseline; any other rule always fails                                        |
| `barrelRules`   | `["stale"]`                                                                                             | rules a barrel's doc is checked against (`parse` always is); add `undoc` to make barrel docs name every re-export |
| `format`        | `"house"`                                                                                               | the doc format: `"house"` or `"headings"` ([Formats](#formats))                                                   |
| `routes`        | `{ under: [] }`                                                                                         | which files are route files ([Routes](#routes))                                                                   |
| `next`          | `{ pageExtensions: false }`                                                                             | the Next guard ([Next](#next))                                                                                    |
| `site`          | see [Site](#site)                                                                                       | the options of `house-docs build`                                                                                 |

A typo in a key, or a value of the wrong type, stops the check (and the build) with an error that
names the file and the key, down to the entry (`docs.site.packages[1]`).

The check and the site never walk the site's output: `docs.site.out`, and any folder that holds
the `.docs-site` marker file the build writes, are skipped wherever they sit.

### Routes

```js
routes: {
  under: ["app"]
} // an app: routes live under app/
routes: {
  under: ["**/app"]
} // a monorepo: any folder named app
```

A route file is one whose base name is a route stem (`page`, `layout`, `route`, `loading`,
`error`, `not-found`, … ; `routes.stems` replaces the list) below a folder an `under` glob
matches. The site titles its page with the route (`/settings/billing`), and the Next guard looks
for docs named like one. With no `under`, nothing is a route file.

### Next

```js
next: {
  pageExtensions: true
}
```

In a Next app whose `next.config` lists `md` or `mdx` in `pageExtensions`, a doc named like a
route file (`page.md` beside `page.tsx`) is served as a page. With the guard on, `check` reads
`next.config.ts` (or `.mts`, `.mjs`, `.js`) at the root and reports each such doc as `guard`.
The guard is never on without effect:

- it needs `routes.under`; without it the config is refused;
- a missing `next.config`, or a `pageExtensions` that is not a literal array, is a `guard`
  finding, not a silent pass;
- `check` prints a status line: `next guard: on (next.config.ts serves no Markdown)`, or
  `next guard: off (next.config.ts found; set docs.next.pageExtensions to turn it on)`.

### Site

`docs.site` configures `house-docs build`. Every key is optional and validated.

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
| `tones`        | default pairs        | `[pattern, tone]` pairs that colour a layer chip; tones `amber blue green violet slate neutral`        |

A `packages` entry is a package folder (`apps/web`) or every folder of one (`packages/*`),
inside the root; no other glob. At build time each entry must match at least one folder with a
`package.json`, inside `docs.roots`.

The site has a home page, one page per folder, one page per doc and guide (in walk order), and a
report page. The report lists coverage, stale headings, unparsed sources, missing docs and every
other finding, from the same engine as `house-docs check --all`, before the baseline. The build
writes the site in memory, then replaces the output folder; it refuses to replace a non-empty
folder without its `.docs-site` marker.

## Examples

An app (Next, with docs in the `headings` format):

```js
export default {
  docs: {
    format: "headings",
    roots: ["app", "components", "lib", "hooks", "scripts"],
    guides: ["docs"],
    skipDirs: ["node_modules", "__snapshots__"],
    ignore: [],
    testInfixes: [".test"],
    barrels: [],
    routes: { under: ["app"] },
    next: { pageExtensions: true },
    site: {
      name: "web",
      linkRoots: ["public"],
      requiredDirs: ["lib/server", "components/core"],
      checkCommand: "pnpm docs:check",
    },
  },
}
```

A monorepo (house format, a site section per package):

```js
export default {
  docs: {
    roots: ["packages", "apps"],
    requireDocs: ["packages", "apps"],
    routes: { under: ["**/app"] },
    site: {
      name: "Sample Kit",
      packages: ["packages/*", "apps/*"],
      checkCommand: "pnpm docs:check",
    },
  },
}
```

## Baseline workflow

`house-docs-baseline.json` maps each doc to the number of findings of each rule it is allowed
today:

```json
{
  "src/rows/plan-compact.md": {
    "params": 2,
    "signature": 1
  }
}
```

1. **Adopt.** Run `house-docs check --update-baseline --allow-grow` once and commit the file.
   The check now passes, and every existing gap is listed by doc and rule.
2. **No new debt.** A new doc with a finding fails (it isn't in the baseline). So does a
   baselined doc whose count goes up (`worse <doc>: <rule> 3, baseline allows 2`).
3. **Ratchet down.** When you fix a doc, the check fails with
   `fixed <doc>: <rule> 0, baseline still allows 1`. Run `house-docs check --update-baseline`
   and commit the smaller file. That way the allowance can't silently cover a later
   regression.
4. **Growing it is a decision.** `--update-baseline` refuses to raise any count unless you add
   `--allow-grow`. Treat that flag as needing a reviewer's sign-off.

`--all` prints every finding, baselined ones included, when you want the full list to work
through.

### Rules that are never baselined

By default every rule can be baselined. A project that already passes the structural rules can
keep them strict, so a missing doc or a stale heading always fails, however the baseline is
updated:

```js
export default {
  docs: {
    baselineRules: [
      "constants",
      "description",
      "codeblock",
      "codeblock-unparsed",
      "signature",
      "params",
    ],
  },
}
```

A finding of any other rule is printed and fails the run; it is never written to the baseline,
and a baseline entry for it reads as fixed until `--update-baseline` removes it.

## CI

Run it next to your lint and tests:

```json
{
  "scripts": {
    "docs:check": "house-docs check",
    "docs": "house-docs build"
  }
}
```

```yaml
- run: pnpm docs:check
```

The baseline lives in the repository, so a pull request that fixes docs must also shrink the
baseline, and one that adds debt fails until it is fixed or signed off. In a workspace, give
each package its own run if packages keep their own config:
`house-docs check --root packages/web`. Add the site's output folder to `.gitignore`.

## Requirements

- Node 20.10 or later.
- Peer dependencies: `typescript-eslint` `^8.69.0` (its parser reads sources and code blocks)
  and `typescript` `>=5.9.3 <6.1.0`. The suite runs on TypeScript 5.9.3 with typescript-eslint
  8.69.0 and on TypeScript 6.0.3 with typescript-eslint 8.75.0. typescript-eslint 8
  does not run on TypeScript 7. A project on 7 can keep it for `tsc` and
  [install 6.0 beside it](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/#running-side-by-side-with-typescript-6.0).

## Programmatic use

```js
import { DocsConfig, DocsFindings } from "@ts-house-rules/docs"
import { SiteBuild } from "@ts-house-rules/docs/site"

const config = await DocsConfig.load(root)
const findings = DocsFindings.run(root, config) // [{ rule, doc, name, message }]
await SiteBuild.build({ root, config })
```

The entry exports `DocsBaseline`, `DocsCli`, `DocsConfig`, `DocsExports`, `DocsFindings`,
`DocsFormat`, `DocsProfile`, `DocsRoutes`, `DocsScope`, `DocsSections`, `DocsShapes`,
`DocsTree`, `HouseDocs`, `ModuleExports` and `NextPageExtensions`; the site is under
`@ts-house-rules/docs/site`. Each module's own doc sits beside it in `src/`.

## Changes

### 0.6.0

- `docs.orphanDirs` (default `[]`): folders where the `headings` format reports `orphan` too
  ([Formats](#formats)). Nothing changes without it, or in the `house` format.

### 0.5.0

- Renamed from `@ts-house-rules/docs-check`. The bin `house-docs-check` is now
  `house-docs check`, with no alias; `house-docs build` is new. The exported `DocsCheck` is now
  `DocsFindings`.
- Published on npm (`pnpm add -D --save-exact @ts-house-rules/docs`); the git-dependency form is
  no longer needed. The version now follows the repository's (0.2.0 → 0.5.0; there is no 0.3 or
  0.4 of this package).
- `docs.format` (`"house"` or `"headings"`), `docs.routes`, `docs.next` (the Next guard) and
  `docs.site` (the site) are new config keys. The house format's checks and the baseline format
  are unchanged.
- The check and the site skip the site's output folder.
- Peer ranges narrowed to what is tested: `typescript` `>=5.9.3 <6.1.0` (was `>=5.0.0`, which
  also allowed TypeScript 7) and `typescript-eslint` `^8.69.0` (was `^8.0.0`). TypeScript 6.0 is
  supported.
- The tarball also carries each module's `.md` and the licence.

### 0.2.0

- Installable as a pnpm git dependency:
  `pnpm add -D "github:somnath886/ts-house-rules#<commit>&path:/packages/docs-check"` (now `packages/docs`).
- `--config <file>` reads the house config from any file.
- `docs.baselineRules` chooses which rules may be baselined; the others always fail. Default:
  every rule, as before.
- `docs.barrelRules` chooses the rules a barrel's doc is checked against. Default: `stale`, as
  before.
- A `memo(Name)`, `React.memo(...)`, `forwardRef(...)` or nested wrapper in a `.tsx` or `.jsx`
  file is a component: the check follows the name to its function in the same file and uses its
  parameters and props (it used to read `memo(Name)` as a constant).
- Object types and props written as an intersection (`Base & { ... }`), `Pick<T, ...>` or
  `Omit<T, ...>` are compared by the names that can be resolved in the same file; names from
  other files are skipped, never guessed. A doc's code block may refer to the source's own
  types (`Base & { ... }`) without repeating them. Docs that relied on the old readings may get
  new `constants`, `codeblock` or `params` findings.
