# eslint-plugin-ts-house-rules

House rules for TypeScript repositories, as an ESLint plugin (namespace
`house`, for ESLint `^9.39.0` and `^10.0.0`) plus a repo-wide check with a
baseline ratchet:

- component files PascalCase, every other file and every directory
  kebab-case, with framework exceptions (Next App Router, Vite, shadcn);
- an `index` file only re-exports;
- private folders (`app/**/_components`) are imported only from their
  parent subtree;
- `lib/` holds only `server/`, `client/` and `shared/`, and those layers
  import only what they may;
- no comments in the code roots (or in the part of them you name):
  rationale goes in the sibling `.md`;
- every source in the tested roots has a colocated test.

Every path and list comes from options; nothing about a particular
repository is built in.

## Install

```sh
pnpm add -D --save-exact eslint-plugin-ts-house-rules eslint typescript-eslint
```

(`npm install -D --save-exact`, `yarn add -D --exact`, `bun add -d --exact`.) Needs Node
`^20.19.0 || ^22.13.0 || >=24`.

`eslint` (`^9.39.0 || ^10.0.0`) is a peer dependency. `typescript-eslint`
(^8) is an optional peer: you need it to lint `.ts`/`.tsx` files and for
`house-repo-check` to parse them. The presets do not set a parser; add
`typescript-eslint`'s configs (or its parser) yourself. The package's own
suite runs on ESLint 9.39.5 and 10.16.0, each with TypeScript 5.9.3
(typescript-eslint 8.69.0) and TypeScript 6.0.3 (typescript-eslint 8.75.0).
typescript-eslint 8 does not run on TypeScript 7. A project on 7 can keep it for `tsc` and
[install 6.0 beside it](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/#running-side-by-side-with-typescript-6.0).

Run the bin through a `package.json` script or your package manager's exec
(`pnpm exec house-repo-check`), never `npx house-repo-check`: the bin name
is not a package name.

## Usage

Put the repository's choices in `house.config.mjs` and hand it to ESLint
and to the repo check, so both read one config:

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

### Presets

Each preset is an array of flat configs, and every preset already includes
the base rules. `configure` spreads the ones the config names. Without a
house config you can spread them yourself
(`...house.configs.next, ...house.configs.shadcn` from the default export),
but then ESLint lints with the preset defaults and never reads
`house.config.mjs`, so the repo check and ESLint can disagree. Prefer
`configure`.

| Preset                       | Rules                                                                               | Settings layer                                                                                                                                                                                                                                                                                                          |
| ---------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `base` (alias `recommended`) | `file-naming`, `index-reexports-only`, `no-comments`, `no-raw-html`, `sibling-test` | core defaults: `src` is the code and tested root                                                                                                                                                                                                                                                                        |
| `next`                       | base + `private-imports`, `lib-layout`                                              | roots `app`, `components`, `lib`, `hooks`, `src`; tested `lib`, `hooks`, `src/lib`, `src/hooks`; App Router file names under `**/app`; `proxy.*`, `middleware.*`, `instrumentation*.*`, `next-env.d.ts`, `sentry.*`; `[param]`, `(group)`, `_private`, `@slot` folders; `_*` folders under `app` private; `lib/` layers |
| `vite`                       | base + `private-imports`                                                            | root `src`; tested `src/lib`, `src/hooks`; `@/` → `src`; `main.*` (while it exports no component), `vite-env.d.ts`; no lib layout                                                                                                                                                                                       |
| `shadcn`                     | base                                                                                | root `components`; `**/components/ui` is written by the shadcn CLI, so a kebab component gets "rename button.tsx → Button.tsx"; `lib/utils.ts` (with `cn`) allowed beside the lib layers                                                                                                                                |
| `library`                    | base                                                                                | roots `packages`; tested `packages/*/src`                                                                                                                                                                                                                                                                               |

Presets compose: their list settings are concatenated (`next` + `shadcn`
gives both sets of roots and exceptions), whatever order you spread them in.

## Options

The same keys work in `house.config.mjs`, in `settings.house.config`, and as
the first option of any rule (`["error", { root: import.meta.dirname }]`).
Precedence: core defaults, preset layers, the house config, rule options.
The config and rule options **replace** `roots`, `testedRoots`,
`commentRoots`, `skipDirs`, `testExtensions`, `privateFolders`,
`suppressionPrefix` and `suppressible`; every other list is **added to**; objects merge key by key.
The lists inside `naming` are added to as well, unless `naming.replace`
names them (see [Stricter naming](#stricter-naming)).

| Key                 | Meaning                                                                                                                                                                                                                                                              |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `root`              | Repository root; default ESLint's `cwd` (the repo check uses `--root`).                                                                                                                                                                                              |
| `presets`           | Preset names for `HousePlugin.configure` and the repo check.                                                                                                                                                                                                         |
| `baseline`          | Repo check baseline file, relative to the root; default `house-baseline.json`.                                                                                                                                                                                       |
| `roots`             | Code roots (patterns): naming of files, directories and `.md` files, and the comment check unless `commentRoots` is set.                                                                                                                                             |
| `testedRoots`       | Where every source needs a colocated test, and tests need a source.                                                                                                                                                                                                  |
| `commentRoots`      | Where comments are not allowed (patterns), for `house/no-comments` and the repo check alike; default `roots`. A comment root need not be one of the roots. The `house/*` suppression lock stays on in every root.                                                    |
| `privateDirs`       | Patterns never checked (local scripts and the like).                                                                                                                                                                                                                 |
| `skipDirs`          | Folder names never looked into, at any depth. Default `node_modules`, `dist`, `build`, `coverage`, `__snapshots__`, plus `.next` and `out` in the `next` preset. Your list **replaces** all of these: restate the names you still want skipped.                      |
| `testExtensions`    | Test names that count as the colocated test; default `.test.{ts,tsx,mts,js,jsx,mjs}`. Match your runner's include glob.                                                                                                                                              |
| `orphanTests`       | When the repo check calls a test an orphan. `"free"` (default): `reader.load.test.ts` may test `reader.ts`, one free kebab qualifier. `"listed"`: only qualifiers in `naming.qualifiers` may be added. `"exact"`: a source must have the test's exact base name.     |
| `aliases`           | Import prefix → root-relative folder, e.g. `{ "@/": "src" }`.                                                                                                                                                                                                        |
| `naming`            | `componentCase` (`"pascal"` or `"kebab"`), `qualifiers` (allowed dots, default `test`, `d`), `reserved` (`{ stems?, files?, under?, at?, entry? }`), `dirPatterns` (regex sources), `generated` (`{ under, tool }`), `replace` (the lists above that yours replace). |
| `privateFolders`    | `{ pattern, under? }`: a folder whose name matches `pattern`, below `under`, is private to its parent.                                                                                                                                                               |
| `libLayout`         | `{ dir, layers, allow }` or `false`; `layers` maps each layer to the layers it may import.                                                                                                                                                                           |
| `suppressionPrefix` | Rules that can never be suppressed, apart from those in `suppressible`: a prefix or a list of prefixes (`["house/", "extra/"]`); default `house/`. `[]` locks nothing; `""` locks every rule.                                                                        |
| `suppressible`      | Rules under the prefixes that a listed `## Suppressions` entry may still suppress (full names, from any prefix); default `house/no-raw-html`. `[]` locks every rule under the prefixes.                                                                              |
| `docs`              | Not used here: read by the `@ts-house-rules/docs` package. Passed through unvalidated.                                                                                                                                                                               |
| `commitHygiene`     | Read by `house-commit-check` only: `{ blocked, allowed }`, see [Commit check](#commit-check).                                                                                                                                                                        |

Patterns are root-relative segments where `*` matches inside one segment and
`**` any number of segments (`packages/*/src`, `**/app`). Any other key is
an error.

### Skipped folders

`skipDirs` holds folder names, and a file with one of them anywhere in its
path is checked by nothing: no rule, no repo check. The defaults are names
of build output. When a project tracks sources in a folder with such a name
(`lib/dev/coverage/`, `scripts/build/`), set the list yourself; it replaces
the defaults and the preset's additions:

```js
skipDirs: ["node_modules", "__snapshots__"],
```

Ignored output stays unchecked without being listed: the repo check reads
`git ls-files`, and ESLint has its own ignores. Outside git the repo check
never walks into `.git` or `node_modules`, whatever the list says.

### Stricter naming

A preset's naming exceptions are deliberately wide, so they fit a monorepo.
A reserved entry applies where it is placed:

- no `under` and no `at`: anywhere;
- `under`: in that folder or any folder below it (a pattern or a list);
- `at`: directly in that folder (a pattern or a list; `"."` is the root).

`naming.replace` names the naming lists (`reserved`, `dirPatterns`,
`qualifiers`, `generated`) that your config **replaces** instead of adding
to. A list you name and leave out becomes empty. `HousePresets` exports what
the `next` preset adds (`NEXT_STEMS`, `NEXT_FILES`, `NEXT_DIRS`), so a
replaced list restates it with your own placement:

```js
// house.config.mjs
import { HousePresets, defineHouseConfig } from "eslint-plugin-ts-house-rules"

export default defineHouseConfig({
  root: import.meta.dirname,
  presets: ["next", "shadcn"],
  naming: {
    replace: ["reserved", "dirPatterns"],
    reserved: [
      { stems: ["index"] },
      // page, layout, route, … only in the root app/ and src/app,
      // not in any folder that happens to be called app
      { under: ["app", "src/app"], stems: HousePresets.NEXT_STEMS },
      // proxy.*, middleware.*, instrumentation*.*, sentry.* only at the
      // root or directly in src/: components/home/proxy.tsx is a component
      { at: [".", "src"], files: HousePresets.NEXT_FILES },
    ],
    // [param], (group), _private, @slot, and __name__ in lowercase letters only
    dirPatterns: [...HousePresets.NEXT_DIRS, "^__[a-z]+__$"],
  },
})
```

| Default (`next` preset)                                  | With the config above                                                  |
| -------------------------------------------------------- | ---------------------------------------------------------------------- |
| `components/shell/app/page.tsx` passes (`**/app`)        | `pascal`: rename to `Page.tsx`                                         |
| `components/home/proxy.tsx` exporting a component passes | `pascal`: rename to `Proxy.tsx`                                        |
| `__test-fixtures__/` and `__mocks2__/` pass              | `dir`: only lowercase letters between the underscores (`__fixtures__`) |

### Comment scope

`commentRoots` sets the comment check apart from naming. A project that
names files in every root but bans comments only in its core writes:

```js
roots: ["app", "components", "lib", "hooks", "scripts", "tests"],
commentRoots: ["lib/core", "components/core"],
```

Both `house/no-comments` and `house-repo-check` read it, so the editor, the
commit hook and the baseline agree. Left out, comments are checked in every
root, as before.

Only plain comments follow `commentRoots`. The lock on `house/*` rules
stays on across `roots`: in `app/` above, a note and an
`eslint-disable-next-line no-console` are fine, but a directive that
would silence a house rule is reported by the rule and by the repo check
alike: one that names a locked rule (`eslint-disable-next-line
house/file-naming`, `/* eslint-disable house/sibling-test */`), one that
names no rule (`/* eslint-disable */`), and `house/no-raw-html` without
its `## Suppressions` entry or in any form but `eslint-disable-next-line`.

### Orphan tests

```js
naming: { qualifiers: ["harness", "parity"] },
orphanTests: "listed",
```

| Test beside `reader.ts`         | `"free"` | `"listed"` | `"exact"` |
| ------------------------------- | -------- | ---------- | --------- |
| `reader.test.ts`                | ok       | ok         | ok        |
| `reader.parity.test.ts`         | ok       | ok         | orphan    |
| `reader.load.test.ts`           | ok       | orphan     | orphan    |
| `reader.tz.parity.test.ts`      | ok       | orphan     | orphan    |
| `reader.harness.parity.test.ts` | ok       | ok         | orphan    |

### Layers in a Vite app

A Vite app that wants layers opts in, for example
`libLayout: { dir: "src/lib", layers: { client: ["client", "shared"], shared: ["shared"] } }`;
with no server, API contracts can live in `client` (or `shared`).

## Rules

| Rule                         | Reports                                                                                                                                                                                   |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `house/file-naming`          | `pascal`, `kebab`, `generated` (with the rename), `suffix` (a dot qualifier not allowed), `case`, `dir`.                                                                                  |
| `house/index-reexports-only` | an `index` file (`.d.ts` included) with anything but imports and re-exports (type re-exports too).                                                                                        |
| `house/private-imports`      | an import, re-export, `import()`, `require` or `vi`/`jest` mock of a private folder from outside its parent.                                                                              |
| `house/lib-layout`           | a file in the lib folder outside its layers (`placement`), an import into a layer the importer may not use (`crossing`).                                                                  |
| `house/no-comments`          | any comment in the comment roots (`commentRoots`, default `roots`), a shebang included, except listed suppressions; in every other root, a directive that would silence a `house/*` rule. |
| `house/no-raw-html`          | `dangerouslySetInnerHTML`, `innerHTML`/`outerHTML` assignments, `insertAdjacentHTML`, `document.write`; off under `components/ui/**` in the shadcn preset.                                |
| `house/sibling-test`         | a source in the tested roots without `<name><testExtension>` beside it, unless it exports only types.                                                                                     |

## Suppressions

Comments are not allowed in the comment roots (`commentRoots`, default
`roots`), with two exceptions: an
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
reported, in the comment roots and in every other root (see "Comment
scope"). A file-level `/* eslint-disable */` silences ESLint, but the repo
check still reports the comment.

`suppressionPrefix` is one prefix or a list. A project with rules of its own
in another namespace puts them under the same lock by listing both, and
opens single rules of either with `suppressible`:

```js
export default defineHouseConfig({
  suppressionPrefix: ["house/", "extra/"],
  suppressible: ["house/no-raw-html", "extra/print-safe"],
})
```

A rule is locked when its name starts with any of the prefixes. An empty
list locks nothing (a bare `eslint-disable` outside the comment roots is
then not reported either); an empty string, alone or in a list, is a prefix
of every rule name and locks them all. Anything other than a string or a
list of strings is a configuration error.

One house rule is open to a listed suppression: `house/no-raw-html`, for a
static, data-free use (a `<style>` built from constants, a marker built
from a fixed template). Its message asks for exactly this, and
`house/no-comments` accepts it:

```tsx
export const Theme = () => (
  // eslint-disable-next-line house/no-raw-html
  <style dangerouslySetInnerHTML={{ __html: THEME_CSS }} />
)
```

```md
## Suppressions

- `house/no-raw-html` — static CSS built from constants, never data
```

Unlisted, the directive is reported like any other. `suppressible: []` in
the house config locks the rule again; its message then asks for a per-file
override in `eslint.config.mjs` (`{ files: [...], rules: {
"house/no-raw-html": "off" } }`) instead.

## Repo check

`house-repo-check` walks the roots (`git ls-files` in a git repository,
skipping ignored files; a plain walk otherwise) and reports what ESLint does
not see: directory and `.md` names, files ESLint ignores, comments behind a
disable directive, orphan tests (by default a test may add one kebab
qualifier: `reader.load.test.ts`; see `orphanTests`), missing tests, index
files and misplaced lib files. It compares the result with
`house-baseline.json`: a new violation fails, and a fixed one must be
removed.

The baseline is a JSON array of lines. Comments are kept as one count per
file, every other violation as the line the check prints:

```json
["comment lib/legacy/parse.ts x3", "kebab lib/legacy/parseDate.ts"]
```

So a comment that moves when the file is edited is neither new nor fixed. A
file with more comments than its count fails (the report lists every
comment line in it, in line order, since the new one cannot be told apart);
one with fewer asks for `--update-baseline`. The count is all the baseline
keeps, so removing one baselined comment and adding another in the same
file is not seen by the repo check; `house/no-comments` still reports both
in ESLint. That is the accepted cost of counting. A baseline written by an earlier version, one
`comment <path>:<line>` entry per comment, is read as counts and rewritten
in the new form by the next `--update-baseline`; no flag is needed.

```sh
house-repo-check                       # check; exit 1 on new or fixed entries
house-repo-check --update-baseline     # remove fixed entries (never adds)
house-repo-check --update-baseline --allow-grow   # also add new ones
house-repo-check --root web --config web/house.config.mjs --baseline web/ratchet.json
```

Exit codes: `0` clean, `1` violations, `2` usage, config or baseline error.
The same check is available as `HouseRepoCheck` (`files`, `violations`) and
`HouseBaseline` (`read`, `compare`) for a test that pins the baseline;
compare through `HouseBaseline`, not line by line, so comment counts are
honoured.

## Commit check

`house-commit-check` refuses a commit whose staged files look like secrets
(`.env*`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa*` and the like,
`credentials*.json`, `.netrc`, `.git-credentials`, an `.npmrc` with a literal
token) or match the project's list of data samples. Samples such as
`.env.example` pass, and so does deleting a file. It reads what git is about
to commit, so it does not matter which agent, editor or command staged it.

Nothing registers it for you. Add it as the last command of the pre-commit
hook the project already has (Husky, Lefthook, simple-git-hooks):

```sh
pnpm exec house-commit-check
```

Without a hook manager, commit an executable `.githooks/pre-commit`:

```sh
#!/bin/sh
exec pnpm exec house-commit-check
```

and point each clone at it from `package.json`:
`"prepare": "git config core.hooksPath .githooks"`.

Run `house-commit-check --all` in CI. It checks every tracked file, and
`git commit --no-verify` cannot skip it.

```js
export default defineHouseConfig({
  commitHygiene: {
    blocked: ["mocks/**", "**/*.har", "exports/**/*.csv"],
    allowed: [".env.test", "certs/public-ca.pem"],
  },
})
```

- `blocked`: globs of files never to commit, from the repository root.
  Default `mocks/**` and `**/*.har`; your list replaces it.
- `allowed`: globs the check lets through, whatever they match. Default none.
- `**` crosses folders, `*` and `?` do not, `{a,b}` is a choice, and `[id]`
  is itself.

The config is `house.config.mjs` at the repository root, or the file named
with `--config`. Exit codes: `0` nothing to refuse, `1` files refused, `2` it
could not check (a git, config or usage error), which stops the commit too.

It stops accidents, not someone who means to get past it, and it does not
catch everything:

- it goes by file name, so a key pasted into `config.ts` passes; use a
  secret scanner for contents;
- git runs no pre-commit hook for `--no-verify` or for a merge without
  conflicts, which is why CI should run `--all`;
- by the time CI fails the file has been pushed: replace a real secret.

## Changes

### 0.6.0

- `suppressionPrefix` takes one prefix or a list (`["house/", "extra/"]`): a rule is locked when
  its name starts with any of them, and `suppressible` may name a rule of any of them. The
  default stays `"house/"`; `[]` locks nothing, `""` (alone or in a list) every rule. A list in
  the config or rule options replaces the one before it. Anything else is a configuration error.
  The `house/no-comments` `locked` and `bare` messages name each matching namespace (data key
  `namespaces`, was `prefix`).

### 0.5.0

- **`skipDirs` replaces.** A `skipDirs` list in the house config (or in a rule's options) now
  replaces the built-in names and the preset's additions instead of being added to them, so
  tracked sources in a folder named `coverage`, `build`, `dist` or `out` can be checked. **If
  your config sets `skipDirs`, restate the defaults you still want**
  (`node_modules`, `dist`, `build`, `coverage`, `__snapshots__`, and `.next`, `out` with the
  `next` preset).
- `commentRoots`: a separate scope for the comment check, read by `house/no-comments` and the
  repo check; default `roots`.
- The baseline keeps comments as a count per file (`comment <path> x<count>`), so a moved comment
  is not "one new, one fixed". A line-keyed baseline is still read and is migrated by the next
  `--update-baseline`. `HouseBaseline` is exported.
- `orphanTests`: `"free"` (default, as before), `"listed"` or `"exact"`.
- Rule options are checked like the house config: an unknown `orphanTests` value or an unknown
  name in `naming.replace` in a rule's options is an ESLint configuration error (it used to mean
  `"free"` and to be ignored).
- The `house/*` suppression lock holds in every root, also where `commentRoots` is narrower: a
  directive that would silence a house rule there (a locked name, no name at all, or an unlisted
  `house/no-raw-html`) is reported by `house/no-comments` and by the repo check.
- `naming.replace`, `at` on a reserved entry, lists for `under`, and
  `HousePresets.NEXT_FILES` / `NEXT_DIRS`: a project can limit the Next file names to the root
  `app/`, the tool file names to the root, and `__name__` folders to lowercase letters.
- `house/no-raw-html` no longer asks for a suppression that `house/no-comments` refuses: a
  listed `## Suppressions` entry for it is honoured (`suppressible`, default
  `["house/no-raw-html"]`), and with `suppressible: []` the message points at a config override.
- Peer range `eslint: ^9.39.0 || ^10.0.0`. The suite passes on ESLint 9.39.5 and 10.16.0, with
  TypeScript 5.9.3 + typescript-eslint 8.69.0 and TypeScript 6.0.3 + typescript-eslint 8.75.0.
- Published on npm (`pnpm add -D --save-exact eslint-plugin-ts-house-rules`); the git-dependency
  form is no longer needed. The version now follows the repository's (0.2.0 → 0.5.0; there is no
  0.3 or 0.4 of this package). `housePlugin.meta.version` says the same.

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
