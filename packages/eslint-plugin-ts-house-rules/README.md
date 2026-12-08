# eslint-plugin-ts-house-rules

House rules for TypeScript repositories, as an ESLint 10 plugin (namespace
`house`) plus a repo-wide check with a baseline ratchet:

- component files PascalCase, every other file and every directory
  kebab-case, with framework exceptions (Next App Router, Vite, shadcn);
- an `index` file only re-exports;
- private folders (`app/**/_components`) are imported only from their
  parent subtree;
- `lib/` holds only `server/`, `client/` and `shared/`, and those layers
  import only what they may;
- no comments in the code roots: rationale goes in the sibling `.md`;
- every source in the tested roots has a colocated test.

Every path and list comes from options; nothing about a particular
repository is built in.

## Install

```sh
pnpm add -D "github:somnath886/ts-house-rules#<tag-or-sha>&path:/packages/eslint-plugin-ts-house-rules" eslint typescript-eslint
```

Install it from this repository, pinned to a tag or a commit, never by the bare name: the
package is not published on npm, so `eslint-plugin-ts-house-rules` there would be someone else's
code. The `&path:` form needs pnpm.

`eslint` (^10) is a peer dependency. `typescript-eslint` is an optional
peer: you need it to lint `.ts`/`.tsx` files and for `house-repo-check` to
parse them. The presets do not set a parser; add `typescript-eslint`'s
configs (or its parser) yourself.

## Usage

Each preset is an array of flat configs; spread one or several. Every preset
already includes the base rules.

```js
// eslint.config.mjs
import tseslint from "typescript-eslint"
import house from "eslint-plugin-ts-house-rules"

export default [...tseslint.configs.recommended, ...house.configs.next, ...house.configs.shadcn]
```

| Preset                       | Rules                                                                               | Settings layer                                                                                                                                                                                                                                                                                                          |
| ---------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `base` (alias `recommended`) | `file-naming`, `index-reexports-only`, `no-comments`, `no-raw-html`, `sibling-test` | core defaults: `src` is the code and tested root                                                                                                                                                                                                                                                                        |
| `next`                       | base + `private-imports`, `lib-layout`                                              | roots `app`, `components`, `lib`, `hooks`, `src`; tested `lib`, `hooks`, `src/lib`, `src/hooks`; App Router file names under `**/app`; `proxy.*`, `middleware.*`, `instrumentation*.*`, `next-env.d.ts`, `sentry.*`; `[param]`, `(group)`, `_private`, `@slot` folders; `_*` folders under `app` private; `lib/` layers |
| `vite`                       | base + `private-imports`                                                            | root `src`; tested `src/lib`, `src/hooks`; `@/` → `src`; `main.*` (while it exports no component), `vite-env.d.ts`; no lib layout                                                                                                                                                                                       |
| `shadcn`                     | base                                                                                | root `components`; `**/components/ui` is written by the shadcn CLI, so a kebab component gets "rename button.tsx → Button.tsx"; `lib/utils.ts` (with `cn`) allowed beside the lib layers                                                                                                                                |
| `library`                    | base                                                                                | roots `packages`; tested `packages/*/src`                                                                                                                                                                                                                                                                               |

Presets compose: their list settings are concatenated (`next` + `shadcn`
gives both sets of roots and exceptions), whatever order you spread them in.

### One config for ESLint and the repo check

Put the repository's choices in `house.config.mjs` and hand it to both:

```js
// house.config.mjs
import { defineHouseConfig } from "eslint-plugin-ts-house-rules"

export default defineHouseConfig({
  root: import.meta.dirname,
  presets: ["next", "shadcn"],
  roots: ["app", "components", "lib", "hooks", "tests"],
  testedRoots: ["lib", "hooks"],
  naming: { qualifiers: ["harness", "parity"] },
})
```

```js
// eslint.config.mjs
import tseslint from "typescript-eslint"
import { HousePlugin } from "eslint-plugin-ts-house-rules"
import house from "./house.config.mjs"

export default [...tseslint.configs.recommended, ...HousePlugin.configure(house)]
```

`HousePlugin.configure(config)` returns the base preset, every preset in
`config.presets`, and the config as shared settings
(`settings.house.config`). The config may also live under the `house` key
of `package.json` (the repo check reads it; for ESLint, import it yourself).

## Options

The same keys work in `house.config.mjs`, in `settings.house.config`, and as
the first option of any rule (`["error", { root: import.meta.dirname }]`).
Precedence: core defaults, preset layers, the house config, rule options.
The config and rule options **replace** `roots`, `testedRoots`,
`testExtensions` and `privateFolders`; every other list is **added to**;
objects merge key by key.

| Key                 | Meaning                                                                                                                                                                                                                                                                          |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `root`              | Repository root; default ESLint's `cwd` (the repo check uses `--root`).                                                                                                                                                                                                          |
| `presets`           | Preset names for `HousePlugin.configure` and the repo check.                                                                                                                                                                                                                     |
| `baseline`          | Repo check baseline file, relative to the root; default `house-baseline.json`.                                                                                                                                                                                                   |
| `roots`             | Code roots (patterns): no comments, naming of directories and `.md` files.                                                                                                                                                                                                       |
| `testedRoots`       | Where every source needs a colocated test, and tests need a source.                                                                                                                                                                                                              |
| `privateDirs`       | Patterns never checked (local scripts and the like).                                                                                                                                                                                                                             |
| `skipDirs`          | Folder names never looked into; default `node_modules`, `dist`, `build`, `coverage`, `__snapshots__`.                                                                                                                                                                            |
| `testExtensions`    | Test names that count as the colocated test; default `.test.{ts,tsx,mts,js,jsx,mjs}`. Match your runner's include glob.                                                                                                                                                          |
| `aliases`           | Import prefix → root-relative folder, e.g. `{ "@/": "src" }`.                                                                                                                                                                                                                    |
| `naming`            | `componentCase` (`"pascal"` or `"kebab"`), `qualifiers` (allowed dots, default `test`, `d`), `reserved` (`{ stems?, files?, under?, entry? }`; `entry: true` reserves only while the file exports no component), `dirPatterns` (regex sources), `generated` (`{ under, tool }`). |
| `privateFolders`    | `{ pattern, under? }`: a folder whose name matches `pattern`, below `under`, is private to its parent.                                                                                                                                                                           |
| `libLayout`         | `{ dir, layers, allow }` or `false`; `layers` maps each layer to the layers it may import.                                                                                                                                                                                       |
| `suppressionPrefix` | Rules that can never be suppressed; default `house/`.                                                                                                                                                                                                                            |
| `docs`              | Not used here: read by the docs-check package. Passed through unvalidated.                                                                                                                                                                                                       |
| `commitHygiene`     | Not used here: read by the plugin's commit hook (`{ blocked: string[] }`). Passed through unvalidated.                                                                                                                                                                           |

Patterns are root-relative segments where `*` matches inside one segment and
`**` any number of segments (`packages/*/src`, `**/app`). Any other key is
an error.

A Vite app that wants layers opts in, for example
`libLayout: { dir: "src/lib", layers: { client: ["client", "shared"], shared: ["shared"] } }`;
with no server, API contracts can live in `client` (or `shared`).

## Rules

| Rule                         | Reports                                                                                                                                                    |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `house/file-naming`          | `pascal`, `kebab`, `generated` (with the rename), `suffix` (a dot qualifier not allowed), `case`, `dir`.                                                   |
| `house/index-reexports-only` | an `index` file (`.d.ts` included) with anything but imports and re-exports (type re-exports too).                                                         |
| `house/private-imports`      | an import, re-export, `import()`, `require` or `vi`/`jest` mock of a private folder from outside its parent.                                               |
| `house/lib-layout`           | a file in the lib folder outside its layers (`placement`), an import into a layer the importer may not use (`crossing`).                                   |
| `house/no-comments`          | any comment in the code roots, a shebang included, except listed suppressions.                                                                             |
| `house/no-raw-html`          | `dangerouslySetInnerHTML`, `innerHTML`/`outerHTML` assignments, `insertAdjacentHTML`, `document.write`; off under `components/ui/**` in the shadcn preset. |
| `house/sibling-test`         | a source in the tested roots without `<name><testExtension>` beside it, unless it exports only types.                                                      |

## Suppressions

Comments are not allowed in the code roots, with two exceptions: an
`// eslint-disable-next-line <rule>` or `// @ts-expect-error <why>` whose
rule is listed as its own item under `## Suppressions` in the file's sibling
`.md`:

```md
## Suppressions

- `react-hooks/exhaustive-deps` — the deps are primitives on purpose
- `@ts-expect-error` — upstream types lag
```

Prose mentioning a rule does not count. Rules under `suppressionPrefix`
(`house/*`) can never be suppressed; the directive comment itself is
reported. A file-level `/* eslint-disable */` silences ESLint, but the repo
check still reports the comment.

## Repo check

`house-repo-check` walks the roots (`git ls-files` in a git repository,
skipping ignored files; a plain walk otherwise) and reports what ESLint does
not see: directory and `.md` names, files ESLint ignores, comments behind a
disable directive, orphan tests (a test may add one kebab qualifier:
`reader.load.test.ts`), missing tests, index files and misplaced lib files.
It compares the result with `house-baseline.json`: a new violation fails,
and a fixed one must be removed.

```sh
house-repo-check                       # check; exit 1 on new or fixed entries
house-repo-check --update-baseline     # remove fixed entries (never adds)
house-repo-check --update-baseline --allow-grow   # also add new ones
house-repo-check --root web --config web/house.config.mjs --baseline web/ratchet.json
```

Exit codes: `0` clean, `1` violations, `2` usage, config or baseline error.
The same check is available as `HouseRepoCheck` (`files`, `violations`) for
a test that pins the baseline.

## Changes

### 0.2.0

- A `naming.reserved` entry may set `entry: true`: the name is reserved only while the file
  exports no component. The `vite` preset reserves `main.*` this way, so a `main.tsx` that
  exports a component is reported like any other component file (`vite-env.d.ts` and the
  Next names are unchanged).
- `house/index-reexports-only` and the repo check also hold an `index.d.ts` to re-exports only.
- Checked for parity against a monorepo's own conventions plugin (file naming with
  `.harness`/`.parity`/`.vitest` qualifiers, private `_components` under `app`, route file names,
  `@/` alias, colocated tests, no comments, and `scripts/` checked only by `house-repo-check`):
  the same findings on its tree, and nothing it checks is checked less strictly.
  `docs/examples/vite-monorepo.house.config.mjs` in the repository is a worked example of a
  `library` + `vite` workspace with several roots.
- Installable as a pnpm git dependency:
  `pnpm add -D "github:somnath886/ts-house-rules#<commit>&path:/packages/eslint-plugin-ts-house-rules"`.

## House rules for this package

Every source in `src/` has a sibling `.md` (H1 the file name, a `Layer:`
line, `## Constants` for exported consts, then one ``## `Name` `` section
per export with a description, a declaration code block, parameters,
returns and throws) and a colocated `.test.mjs`; code holds no comments;
functions are static methods on classes. `eslint.config.mjs` lints the
package with its own base preset, and `src/repo-check.test.mjs` checks it
against its baseline.

## License

MIT
