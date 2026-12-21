---
name: setup
description: Set up ts-house-rules in a TypeScript + React project, new or existing. Detects the stack (Next App Router, Vite + React, shadcn + Tailwind, library/monorepo), makes sure the installer has put the matching rules in .agents/rules/, reads the project's own conventions and checkers into house.config.mjs, installs eslint-plugin-ts-house-rules and the docs check from npm at an exact version, dry-runs every rule and reports the counts before enabling any, and never leaves the project's lint red. Asks before changing anything.
when_to_use: The user asks to install, set up, adopt, update or remove the house rules, conventions or checks in a project.
argument-hint: "[next|vite|shadcn|library ...]"
disable-model-invocation: true
---

# Set up the house rules

Install the rules, the lint rules and the checks into the current project.
Three promises hold from the first step to the last:

- **Ask first.** Never write, overwrite or install without showing the
  change and getting a yes.
- **The project's own conventions win.** Read them before configuring
  anything (step 3) and carry them into the house config. Setup never
  removes, replaces or loosens a rule, checker or baseline the project
  already has; switching over to the house one is its own change.
- **Nothing goes red.** No rule or check is enabled before its dry run
  (step 6), and every gate that passed before setup passes after it
  (step 8).

**Usage:** `/setup [stacks...]` (`/ts-house-rules:setup` when it runs from
the plugin). With no argument, detect the stacks and confirm them with the
user.

The rules and the skills are copied into the project's `.agents/` by the
installer,
`npx github:somnath886/ts-house-rules#<tag> install`, which records what it
wrote in `.agents/ts-house-rules.json`. Always pin it to a release tag
(`#v<version>`: the version in `.agents/ts-house-rules.json` to reinstall
what the project has, or the release the user names); without a tag `npx`
runs whatever the default branch holds that day. The rule files are `house-core.md`,
`house-security.md` (always), and the stack layers `house-next.md`,
`house-vite.md`, `house-shadcn.md`, `house-library.md`. Claude Code does
not read `.agents/`, so the installer also puts a link to each skill and
rule in `.claude/`; the files themselves are only in `.agents/`. An install
from before 1.0.0 is moved from `.claude/` to `.agents/` by the same command.
Its options:

- The installer sets up no commit check (step 7 offers it). An install over
  0.3 to 0.6.0 removes the old commit-hygiene hook script and its
  `settings.json` entry; `--hook` is ignored with a warning.
- `--skip <names>` leaves out the named skills (by folder name) and
  stack rule layers (`house-next`, `house-vite`, `house-shadcn`,
  `house-library`); never `house-core` or
  `house-security`; and remembers it. Offer it for every shipped skill the project already has its own
  skill for, and for a layer the project's own rules replace.
  `--restore <names>` (or `--restore all`) brings them back, and also a
  shipped file the project deleted, which the installer otherwise treats
  as declined and does not write again.
- `--apply-ignores` writes the `.gitignore` and `.prettierignore` lines the
  installer otherwise only prints (step 7).
- `--with result` (the `Result` type) or `--with api-client` (the browser
  API client, which includes `result`) copies the optional source kits; in
  a workspace they need `--kits-dir <app or package>`. Only with the user's
  yes, and only when the project has no `Result` or base API service of its
  own.
- `npx github:somnath886/ts-house-rules#<tag> uninstall` removes what the
  manifest lists. It does not undo steps 4 to 7; when the user asks to remove the
  house rules, list those changes too and ask about each.

## 1. Detect the stacks

Read `package.json` (root and, in a workspace, each app), then:

| Signal                                                                                                 | Layer     |
| ------------------------------------------------------------------------------------------------------ | --------- |
| `next` in dependencies, or `next.config.*`, or an `app/` router dir                                    | `next`    |
| `vite` in devDependencies and a `vite.config.*`, no `next`                                             | `vite`    |
| `components.json`                                                                                      | `shadcn`  |
| `pnpm-workspace.yaml`, `workspaces`, `packages/*/package.json`, or a package with `exports` and no app | `library` |

Several can apply (a monorepo of a Next app and packages: `library` +
`next`; shadcn always sits on `next` or `vite`). Tell the user what was
found and why, and ask them to confirm or correct the list. In a
workspace, ask whether the rules go at the root (default) or per app.

## 2. Install the rules

1. If `.agents/ts-house-rules.json` exists and its `stacks` match the
   confirmed list, the rules are in place: go to step 3.
2. Otherwise ask, then run the installer with the confirmed stacks, first as
   a dry run:
   `npx github:somnath886/ts-house-rules#<tag> install --stacks <list> --dry-run`.
   It prints every file it would write, update, remove, or that conflicts
   (a file the project changed, or one that was there before). Show the
   user the conflicts and ask, per file or for all, whether to overwrite or
   keep theirs. Recommend keeping the project's own skills (`--skip` them):
   the shipped skills defer to a project skill for the same task. An
   overwritten file is copied to `.agents/ts-house-rules-backup/` first;
   tell the user where it is. Then run it again without `--dry-run`, with
   `--keep` or `--overwrite` (an agent's shell is not a terminal, so the
   installer cannot ask itself; for a per-file choice, tell the user to run
   it in their terminal). Changing the stacks later is the same command
   with a new `--stacks`.
3. The installer never writes the project's own rule files (a
   `security.md` or `conventions.md`); the `house-` files load beside them
   and the project's own file wins. If the project has its own rule files,
   read them and list for the user any house rule they contradict (for
   example an app that, by design, calls an endpoint URL its user
   configured), so the user can decide; do not edit the project's files.

Never write to the project's `AGENTS.md`, `CLAUDE.md` or another agent
instruction file. Claude Code loads the rules through the links. For other
agents, give the user this line to add to `AGENTS.md` themselves: "Before
changing code, read every file in `.agents/rules/` and follow it."

## 3. Read the project's own conventions

A new project has none: use the defaults in step 5. An existing project
usually has some, and the house config must say the same thing they do.
Read, and change nothing:

- its rule files, `AGENTS.md` and `CLAUDE.md`;
- `eslint.config.*`: every local rule or plugin (an `eslint-rules/` folder,
  a workspace plugin), its `files` globs, ignores and options;
- `package.json` scripts and what each gate script really runs (`lint`,
  `lint:*`, `typecheck`, `test`, `check`, `docs:check`, …), the lint-staged
  config and the git hooks;
- any repo-wide checker of its own (a naming baseline and the test that
  pins it, a docs checker) and its config;
- the test runner's config (`vitest.config.*`, `jest.config.*`) and
  `tsconfig.json` `paths`.

Run each gate script once now and note which pass; that is the state step
8 must keep. Then map what you read:

| The project's convention                                | `house.config.mjs` key                                |
| ------------------------------------------------------- | ----------------------------------------------------- |
| Folders its own lint and naming rules cover             | `roots`                                               |
| Folders where every source needs a colocated test       | `testedRoots`                                         |
| Test file names its runner really runs (`include` glob) | `testExtensions`, `docs.testInfixes`                  |
| Dots it allows in a file name (`x.<qualifier>.ts`)      | `naming.qualifiers`                                   |
| Folder names and paths its checks never enter           | `skipDirs` (names), `privateDirs` (paths)             |
| Folders where its no-comments rule applies, if narrower | `commentRoots`                                        |
| Whether a test may add a qualifier its source lacks     | `orphanTests` (`"free"`, `"listed"`, `"exact"`)       |
| File names its tools require                            | `naming.reserved` (`under`, `at`), `naming.replace`   |
| Private folders, lib layers, import aliases             | `privateFolders`, `libLayout` (or `false`), `aliases` |
| Folders its docs rule covers, guides, barrels           | `docs.roots`, `docs.requireDocs`, `docs.guides`, …    |

Show the user the table filled in: each convention, where it was read, the
key and the value. **List what could not be mapped** (a rule with no house
key, an exception a key cannot express, a format the house check does not
accept) and what the house rules would add that the project does not have
today. Do not guess a mapping; an unmapped convention stays with the
project's own rule.

## 4. Install the packages

Two dev dependencies carry the checks, both published on npm:

- `eslint-plugin-ts-house-rules`: the `house/*` ESLint rules, a preset per
  stack, `defineHouseConfig`, `HousePlugin.configure`, and the
  `house-repo-check` and `house-commit-check` CLIs.
- `@ts-house-rules/docs`: the `house-docs` CLI (`house-docs check`, and
  `house-docs build` for the docs site).

1. Pick the versions: the latest of each (`npm view <name> version`), or
   the ones the user names. Check the source with
   `npm view <name>@<version> repository.url`: it must be the
   ts-house-rules repository. If a name is missing from the registry or
   points elsewhere, stop and tell the user.
2. Check the peers before installing: compare
   `npm view <name>@<version> peerDependencies` with the project's
   `eslint`, `typescript` and `typescript-eslint`, and
   `npm view typescript-eslint@<version> peerDependencies` with its
   `typescript` too. Compare installed versions
   (`node_modules/<name>/package.json`), not the ranges in `package.json`.
   If the project is behind (an older ESLint major, a `.eslintrc*` config),
   stop: that upgrade is its own change (the `dependency-upgrade` skill). If
   its TypeScript is too new, follow "TypeScript is too new" below before
   installing. Never an override, `--force` or `--legacy-peer-deps`, and
   never read a pnpm, yarn or bun install that only warned as support.
3. Ask, then install with the project's package manager (the lockfile
   tells), pinned to the exact versions:

   ```sh
   pnpm add -D --save-exact eslint-plugin-ts-house-rules@<version> @ts-house-rules/docs@<version>
   ```

   (`npm install -D --save-exact`, `yarn add -D --exact`,
   `bun add -d --exact`.) No range, no `latest`.

4. Read both packages' `README.md` in `node_modules` for the exact export
   and option names; they win over this skill.

Run the bins only through `package.json` scripts or the package manager's
exec (`pnpm exec house-repo-check`, `npm exec --no -- house-repo-check`,
`yarn house-repo-check`, `bunx --no-install house-repo-check`). Never
`npx house-repo-check` or `npx house-docs`: the bin names are not
package names, so `npx` would download whatever package has that name.

### TypeScript is too new

TypeScript 7 does not have the compiler API that `typescript-eslint` 8 loads
from the `typescript` package, so ESLint and `house-docs` crash on it and
`house-repo-check` reports every `.ts` file as `parse`. The ranges decide,
not this paragraph: when the newest `typescript-eslint` and
`@ts-house-rules/docs` accept the project's version, use those and skip this
section. Otherwise explain the problem and ask which way to go:

- **Both versions side by side** (recommended for TypeScript 7). `tsc` stays
  on 7, and tools that import `typescript` get the 6.0 API from Microsoft's
  compatibility package. Keep the project's own 7.x version in the second
  alias, and take the first from
  `npm view @typescript/typescript6 version`:

  ```json
  "devDependencies": {
    "@typescript/native": "npm:typescript@<the project's 7.x version>",
    "typescript": "npm:@typescript/typescript6@<version>"
  }
  ```

- **TypeScript 6.0 only**: `typescript` at the newest version the ranges
  accept. One compiler, but the project gives up TypeScript 7.
- **Rules and skills only**: keep the project as it is, skip steps 4 to 6,
  do only the ignore files in step 7 (items 2 and 4), and say in the report
  that no check was installed and why.

For either of the first two:

1. Change `typescript` where the project declares it (in a workspace, every
   `package.json` or catalog entry that does), install, and do this before
   adding the house packages: npm refuses them while `typescript` is 7.
2. Check `tsc --version` through the package manager's exec: 7.x side by
   side, 6.0.x otherwise. Side by side, `tsc6` runs the 6.0 compiler. pnpm
   may warn about an unmet `@typescript/native` peer; `typescript-eslint`
   lists it as optional, for an experimental backend that is off by default.
3. Run step 3's gates again. Each one that passed must still pass, and a
   lint that crashed on TypeScript 7 should now run. A tool that imports
   `typescript` (a bundler plugin, a test transformer, a framework's build)
   now gets 6.0, so run the production build too. If a gate that passed now
   fails, show it and ask; restore `package.json` and the lockfile if the
   user does not want the fix.
4. Go on with the install above. In the report, name the change and when to
   undo it: once both ranges accept the project's TypeScript 7, replace the
   two entries with a plain `typescript`.

## 5. `house.config.mjs`

Write it at the root from step 3's table; show it and ask. Nothing reads it
yet.

```js
import { defineHouseConfig } from "eslint-plugin-ts-house-rules"

export default defineHouseConfig({
  root: import.meta.dirname,
  presets: ["next", "shadcn"],
  roots: ["app", "components", "hooks", "lib"],
  docs: { roots: ["app", "components", "hooks", "lib"] },
})
```

- Defaults for a project with no conventions of its own: roots `app`,
  `components`, `hooks`, `lib` for Next; `src` for Vite; `packages`, `apps`
  for a workspace. In an existing project every value comes from step 3,
  not from this example.
- `roots`, `testedRoots`, `commentRoots`, `skipDirs`, `testExtensions`,
  `privateFolders` and `suppressible` replace the preset's lists; other
  lists add to them. A `skipDirs` list therefore restates every default it
  still wants (`node_modules`, `dist`, `build`, `coverage`,
  `__snapshots__`, and `.next`, `out` in Next), and `docs.skipDirs` must
  be set alongside it: the docs check keeps its own list, with its own
  defaults, and does not read `skipDirs`, so a folder opened to one check
  stays closed to the other until both lists say so. A `suppressible`
  list likewise stands
  alone: `[]` locks every `house/*` rule, and a list that should keep the
  default restates `house/no-raw-html`. The `naming` lists add too, unless
  `naming.replace` names them. Add `aliases` only when the
  project's `tsconfig.json` `paths` differ from the preset's (`@/` → the
  root in Next, `@/` → `src` in Vite). An unknown key is an error.
- `docs` configures `house-docs check` and `house-docs build`; leave it
  out when the docs check is not adopted (step 6).
- `commitHygiene` configures `house-commit-check`: `blocked` lists globs of
  real-data samples (default `mocks/**`, `**/*.har`; a list replaces it) and
  `allowed` the files a match is wrong for. Leave it out when the commit
  check is not adopted (step 7).

## 6. Dry run, then decide rule by rule

Nothing is wired into a gate yet. Count first; fix nothing.

1. **ESLint.** Write a temporary config beside the project's own (never
   edit `eslint.config.mjs` for the dry run), run it without `--fix`, and
   delete it afterwards:

   ```js
   import { HousePlugin } from "eslint-plugin-ts-house-rules"
   import base from "./eslint.config.mjs"
   import house from "./house.config.mjs"

   export default [...base, ...HousePlugin.configure(house)]
   ```

   ```sh
   pnpm exec eslint -c eslint.house-dry-run.config.mjs --format json -o <scratch>/house-dry-run.json .
   ```

   Count the messages per `ruleId` and severity, and the files per rule.

2. **Repo check.** `pnpm exec house-repo-check` writes nothing without
   `--update-baseline`; with no baseline every violation prints.
3. **Docs check.** `pnpm exec house-docs check --all` writes nothing
   either; its last lines give the count per rule.

Report one table, `check | rule | findings | files`, and where the house
rule and a rule of the project's own report the same thing. Then decide
with the user:

**ESLint has no baseline.** A `house/*` rule with findings turns `eslint`
red the moment it is enabled. For each such rule, offer:

- **Fix now**, when the findings are few and mechanical (`move-file`,
  `write-tests`, `docs-convention`); rerun the dry run after.
- **Scope it** to where the code already passes: narrow the key that feeds
  it (`testedRoots` for `house/sibling-test`, `commentRoots` for
  `house/no-comments`, `naming.qualifiers` or `naming.reserved` for
  `house/file-naming`, `privateFolders`, `libLayout`), or add a
  `files`-scoped override after the house configs. `commentRoots` scopes
  plain comments only and leaves naming where `roots` puts it; a directive
  that would silence a `house/*` rule is still reported in every root.
- **List a suppression**, for `house/no-raw-html` only: where a finding is
  a static, data-free use (a `<style>` built from constants), keep the
  code, put `// eslint-disable-next-line house/no-raw-html` above it and
  add ``- `house/no-raw-html` — <reason>`` under `## Suppressions` in the
  file's sibling `.md`. Every other use is fixed, not suppressed.
- **Turn it off** with `{ rules: { "house/<rule>": "off" } }` after the
  house configs, and a dated note: today's date, the count, and what would
  turn it back on. Put the note beside the override (in the config's
  sibling `.md` where comments are not allowed) and in the report.

Where the project's own rule already enforces the same thing, recommend
leaving the house twin off, or scoped to what theirs does not cover, so one
finding is not reported twice. Rerun the dry run until every rule that will
be enabled reports nothing.

**The repo check has a baseline.** Offer to adopt the current state
(`house-repo-check --update-baseline --allow-grow`, once, with the user's
yes) so only new violations fail, or to leave the script out. A project
with its own naming baseline keeps it.

**The docs check is a gate only where the docs follow a format it knows.**
It has two: the house format (the default) and `docs.format: "headings"`
(a doc per source, one `` ## `Name` `` heading per export, a backticked
mention of each public method, no stale heading; none of the format
rules; orphan docs only in the folders `docs.orphanDirs` lists). A
project whose own checker defines the headings format may switch to it
only after `house-docs check --all` and its own checker report the same
findings on the same tree; where that checker reports orphan docs in some
folders, list them in `docs.orphanDirs`. Otherwise, if the project has its own docs
checker or docs rule, or the format rules
(`constants`, `description`, `codeblock`, `codeblock-unparsed`,
`signature`, `params`) fail across the existing docs, do not add
`house-docs check` to any script, hook or CI step. Report the counts per
rule, leave the project's own checker and its `docs:check` script exactly
as they are, leave `docs` out of `house.config.mjs`, and say that moving
the docs to the house format is its own project (no doc can pass two
formats that disagree). Ask whether to keep the package for later counts
or remove it. Only a project with no docs convention of its own is offered
the baseline (`house-docs check --update-baseline --allow-grow`, once, with
the user's yes).

## 7. Enable what was decided

Show each change and ask.

1. `eslint.config.mjs`: after the project's existing config, add
   `...HousePlugin.configure(house)` with
   `import { HousePlugin } from "eslint-plugin-ts-house-rules"` and
   `import house from "./house.config.mjs"`, then the scoped overrides and
   the rules turned off. `configure` returns the base preset, every preset
   in `presets` and the config as shared settings. Do not spread the
   presets by hand (`...house.configs.next`): ESLint would then never read
   `house.config.mjs`, and would lint with defaults the repo check does not
   share.
2. Make ESLint and Prettier skip `.agents/` when the installer reported
   them missing: `globalIgnores([".agents/**"])` in the flat config by
   hand; the `.prettierignore` and `.gitignore` lines with the installer's
   `--apply-ignores`, after showing the lines it printed (for example
   `!/.claude/skills/`, `!/.agents/ts-house-rules.json`, or replacing a
   `.claude/` rule with `/.claude/*`). Without them, the project's naming
   rules fail on the installed files, a lint-staged `eslint --fix` aborts
   the commit, Prettier rewrites installed files so the next install
   reports them as conflicts, and the links and the manifest stay on one
   machine.
   ESLint only warns about an ignored file passed by name, so if
   lint-staged runs it with `--max-warnings 0`, add `--no-warn-ignored`
   there too.
3. `package.json` scripts, only for what was adopted:
   `"repo:check": "house-repo-check"` and
   `"docs:check": "house-docs check"`. Keep every existing script; if a
   name is taken (the project's own `docs:check`), theirs stays and the
   house check gets another name or none. Add a check to the project's
   aggregate gate (`check`, CI, a git hook) only with the user's yes.
4. `.gitignore`: make sure `.env*` (with `!.env.example`) and the folders
   that hold real data samples (ask the user which) are ignored.
5. The commit check, if the user wants it. Run
   `pnpm exec house-commit-check --all` first and go through what it reports
   with the user: a file that is safe to commit goes into
   `commitHygiene.allowed`, a real secret is replaced and untracked. Then add
   `pnpm exec house-commit-check` as the last command of the hook the project
   already has (Husky, Lefthook, simple-git-hooks, `core.hooksPath`), never a
   second hook system. With none, offer the `.githooks/` setup in the
   package README. Offer `house-commit-check --all` as a CI step too:
   `git commit --no-verify` skips the hook.

## 8. Prove nothing went red

Run every gate script noted in step 3 again, by its `package.json` name,
plus `eslint` over the whole project. Each one that passed before must pass
now (a warning counts where a script runs `--max-warnings 0`). If one does
not, the cause is a change from step 7: fix it, scope the rule or turn it
off as in step 6, or take the change back. Never leave `eslint` or a lint
script failing for the user to find, and never report a gate that was
already failing before setup as caused by it.

## 9. Report

List every file written or changed, what was skipped and why, the detected
stacks, the conventions mapped and not mapped, the versions installed, the
dry-run counts per rule, and for each rule or check whether it is enabled,
scoped, off (with its dated note) or not adopted. Give the before and after
result of each gate script. Remind the user to commit `.agents/` (including
`ts-house-rules.json`) and the links in `.claude/`, and to rerun the
installer to update.
