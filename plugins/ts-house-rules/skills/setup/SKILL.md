---
name: setup
description: Set up ts-house-rules in a TypeScript + React project. Detects the stack (Next App Router, Vite + React, shadcn + Tailwind, library/monorepo), writes .claude/rules/ from the plugin's templates, adds the eslint-plugin-ts-house-rules presets to eslint.config.mjs, a house.config.mjs, and the docs-check and repo-check scripts. Asks before overwriting anything.
when_to_use: The user asks to install, set up, adopt or update the house rules, conventions or checks in a project.
argument-hint: "[next|vite|shadcn|library ...]"
disable-model-invocation: true
---

# Set up the house rules

Install the rules, the lint presets and the checks into the current project.
Never overwrite a file without showing the difference and getting a yes.

**Usage:** `/ts-house-rules:setup [stacks...]`. With no argument, detect the
stacks and confirm them with the user.

The rule templates are in `${CLAUDE_SKILL_DIR}/../../rules/`: `house-core.md`,
`house-security.md` (always), and the stack layers `house-next.md`, `house-vite.md`,
`house-shadcn.md`, `house-library.md`.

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

## 2. Write `.claude/rules/`

For each confirmed layer plus `house-core.md` and `house-security.md`:

1. Read the template. Adapt only what the project decides: the path alias
   (from `tsconfig.json` `paths`, default `@/`), the source root (`src/` or
   none), and the package names in `house-library.md`. Keep the wording otherwise,
   so later updates diff cleanly.
2. Write it as `.claude/rules/house-<name>.md`. The `house-` prefix keeps
   the plugin's files apart from the project's own rules (a project's
   `security.md` or `conventions.md` is never written, renamed or merged
   into); both load side by side, and where they disagree the project's own
   file wins. Say so in one line at the top of each written file.
3. If `.claude/rules/house-<name>.md` already exists (an earlier setup), show
   a short diff and ask: overwrite, merge (keep the project's additions,
   take the template's changes), or skip.
4. If the project already has its own rule files, read them and list for
   the user any house rule they contradict (for example an app that, by
   design, calls an endpoint URL its user configured), so the user can
   decide; do not edit the project's files.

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

1. Ask before installing, then add both as dev dependencies with the
   project's package manager (the lockfile tells: `pnpm-lock.yaml`,
   `package-lock.json`, `yarn.lock`, `bun.lock`).
2. `eslint.config.mjs`: add the presets for the confirmed stacks (`base`
   always, then the others) after the project's existing config, for
   example `...house.configs.base, ...house.configs.next` with
   `import house from "eslint-plugin-ts-house-rules"`. If the file exists,
   show the change and ask. If the project still uses `.eslintrc*`, stop
   and ask; migrating to flat config is its own change.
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
   `commitHygiene.blocked` folders are ignored.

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
stacks, and the first-run counts.
