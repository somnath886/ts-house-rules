---
name: setup
description: Set up ts-house-rules in a TypeScript + React project. Detects the stack (Next App Router, Vite + React, shadcn + Tailwind, library/monorepo), makes sure the installer has put the matching rules in .claude/rules/, adds the eslint-plugin-ts-house-rules presets to eslint.config.mjs, a house.config.mjs, and the docs-check and repo-check scripts. Asks before overwriting anything.
when_to_use: The user asks to install, set up, adopt or update the house rules, conventions or checks in a project.
argument-hint: "[next|vite|shadcn|library ...]"
disable-model-invocation: true
---

# Set up the house rules

Install the rules, the lint presets and the checks into the current project.
Never overwrite a file without showing the difference and getting a yes.

**Usage:** `/setup [stacks...]` (`/ts-house-rules:setup` when it runs from
the plugin). With no argument, detect the stacks and confirm them with the
user.

The rules, the skills and the commit-hygiene hook are copied into the
project's `.claude/` by the installer,
`npx github:somnath886/ts-house-rules install`, which records what it wrote
in `.claude/ts-house-rules.json`. The rule files are `house-core.md`,
`house-security.md` (always), and the stack layers `house-next.md`,
`house-vite.md`, `house-shadcn.md`, `house-library.md`. The hook is
opt-out: ask whether the user wants it, and pass `--no-hook` if not (a
hook removed from `settings.json` later stays removed; `--hook` adds it
back). Offer the optional source kits too: `--with result` (the
`Result` type) or `--with api-client` (the browser API client, which
includes `result`); in a workspace they need `--kits-dir <app or
package>`. Copy them only with the user's yes, and only when the project
has no `Result` or base API service of its own.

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

1. If `.claude/ts-house-rules.json` exists and its `stacks` match the
   confirmed list, the rules are in place: go to step 3.
2. Otherwise ask, then run the installer with the confirmed stacks, first as
   a dry run:
   `npx github:somnath886/ts-house-rules install --stacks <list> --dry-run`.
   It prints every file it would write, update, remove, or that conflicts
   (a file the project changed, or one that was there before). Show the
   user the conflicts and ask, per file or for all, whether to overwrite or
   keep theirs. Recommend keeping the project's own skills: the shipped
   skills defer to a project skill for the same task. An overwritten file
   is copied to `.claude/ts-house-rules-backup/` first; tell the user where
   it is. Then run it again without `--dry-run`, with `--keep` or
   `--overwrite` (Claude's shell is not a terminal, so the installer cannot
   ask itself; for a per-file choice, tell the user to run it in their
   terminal). Changing the stacks later is the same command with a new
   `--stacks`.
3. The installer never writes the project's own rule files (a
   `security.md` or `conventions.md`); the `house-` files load beside them
   and the project's own file wins. If the project has its own rule files,
   read them and list for the user any house rule they contradict (for
   example an app that, by design, calls an endpoint URL its user
   configured), so the user can decide; do not edit the project's files.

Then make sure the project's `CLAUDE.md` mentions the rules: add (or ask to
add) one line, "The house rules live in `.claude/rules/` and load in every
session; the `ts-house-rules` skills follow them."

## 3. Lint presets and config

Two dev dependencies carry the checks:

- `eslint-plugin-ts-house-rules`: the `house/*` ESLint rules, a preset per
  stack (`base`, `next`, `vite`, `shadcn`, `library`), `defineHouseConfig`,
  and the `house-repo-check` CLI.
- `@ts-house-rules/docs-check`: the `house-docs-check` CLI.

After installing, read both packages' `README.md` in `node_modules` for the
exact export and option names; they win over this skill.

1. Ask before installing, then add both as dev dependencies from this
   GitHub repository, pinned to a release tag or a full commit SHA the
   user confirms:

   ```sh
   pnpm add -D "github:somnath886/ts-house-rules#<tag-or-sha>&path:/packages/eslint-plugin-ts-house-rules" \
     "github:somnath886/ts-house-rules#<tag-or-sha>&path:/packages/docs-check"
   ```

   Never install them by bare name (`pnpm add eslint-plugin-ts-house-rules`,
   `npm i @ts-house-rules/docs-check`): the names are not published on npm,
   so a bare name installs whatever someone else publishes under it. The
   `&path:` form needs pnpm; with npm, yarn or bun (the lockfile tells:
   `package-lock.json`, `yarn.lock`, `bun.lock`), stop and tell the user
   there is no safe install form for them yet.

2. `eslint.config.mjs`: add the presets for the confirmed stacks (`base`
   always, then the others) after the project's existing config, for
   example `...house.configs.base, ...house.configs.next` with
   `import house from "eslint-plugin-ts-house-rules"`. If the file exists,
   show the change and ask. If the project still uses `.eslintrc*`, stop
   and ask; migrating to flat config is its own change.
   Also make ESLint and Prettier skip `.claude/` when the installer
   reported them missing (`globalIgnores([".claude/**"])` in the flat
   config, `.claude/` in `.prettierignore`); show each change and ask.
   Without them, the project's naming rules fail on the installed hook,
   a lint-staged `eslint --fix` aborts the commit, and Prettier rewrites
   installed files so the next install reports them as conflicts. ESLint
   only warns about an ignored file passed by name, so if lint-staged runs
   it with `--max-warnings 0`, add `--no-warn-ignored` there too.
3. `house.config.mjs` at the root:

   ```js
   import { defineHouseConfig } from "eslint-plugin-ts-house-rules"

   export default defineHouseConfig({
     presets: ["next", "shadcn"],
     roots: ["app", "components", "hooks", "lib"],
     docs: { roots: ["app", "components", "hooks", "lib"] },
     commitHygiene: { blocked: ["mocks/**", "**/*.har"] },
   })
   ```

   Roots: `app`, `components`, `hooks`, `lib` for Next; `src` for Vite;
   `packages`, `apps` for a workspace. Add `aliases` only when the
   project's `tsconfig.json` `paths` differ from the preset's (`@/` → the
   root in Next, `@/` → `src` in Vite). `docs` configures
   `house-docs-check`; `commitHygiene.blocked` lists the globs (relative to
   the repo root) the commit-hygiene hook refuses to commit, replacing the
   default `mocks/**` and `**/*.har`. Write it as an array of string
   literals: the hook reads the file as text and never runs it. Ask the user
   which folders hold real data samples and add them.

4. `package.json` scripts (show the change, then add):
   `"lint": "eslint ."`, `"repo:check": "house-repo-check"`,
   `"docs:check": "house-docs-check"`. Keep existing scripts; if a name is
   taken, ask.
5. `.gitignore`: make sure `.env*` (with `!.env.example`) and the
   `commitHygiene.blocked` folders are ignored, and that the installed
   files are not. When the installer reported `gitignored` files (rerun
   it with `--dry-run` to see), show the user the rule that ignores them
   and the lines it printed (for example `!/.claude/hooks/`,
   `!/.claude/settings.json`, `!/.claude/ts-house-rules.json`, or
   replacing a `.claude/` rule with `/.claude/*`), and ask before editing
   `.gitignore`. Otherwise the hook, `settings.json` and the manifest stay
   on one machine.

## 4. First run

Run the lint, the repo check and the docs check once. An existing project
will fail: do not fix anything now. Report the counts per rule, then offer
to adopt the current state as the baselines
(`house-repo-check --update-baseline --allow-grow` and
`house-docs-check --update-baseline --allow-grow`, run once, with the
user's yes) so only new violations fail. From then on the baselines only
shrink; `lint-conventions` and `docs-convention` work them down.

## 5. Report

List every file written or changed, what was skipped and why, the detected
stacks, and the first-run counts. Remind the user to commit `.claude/`
(including `ts-house-rules.json`) and to rerun the installer to update.
