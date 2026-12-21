---
name: lint-conventions
description: Audit the project against its house conventions (file and directory naming, component placement, lib/ or src/client layering, class-method functions, component size and purity, docs and test triples, comments, styling tokens, imports, package boundaries) and report every violation in a table. Use when the user asks to lint or audit conventions, check code against the house rules, or work down a naming or docs baseline. Optional argument narrows the scope to a path or to the branch diff. If the project has its own skill for the same task, use that one instead.
argument-hint: "[path | --diff]"
---

# Lint conventions

Audit against the project's `.agents/rules/` (core plus its stack layers;
without them, `../../rules/house-core.md` from this skill's folder and the layers that
fit the stack: `next` for `next.config.*`, `vite` for `vite.config.*`,
`shadcn` for `components.json`, `library` for a workspace). Report every
violation. Do not fix anything unless asked.

**Project rules first.** The project's own rules (every file
not named `house-*` in `.agents/rules/` or `.claude/rules/`, and its
`AGENTS.md` or `CLAUDE.md`) win over every `house-*.md` file and
over this skill where they disagree, including a narrower scope or a
named exception. Read them before the house files; follow them, and
never report the difference as a violation.

**Scope:** a path, `--diff` (files changed against the main branch), or the
whole repo (default).

## 1. Run the tools first

Run what the project has installed, and only that. Read `package.json`
first: the project's own gate scripts (`lint`, `typecheck`, `repo:check`,
`docs:check`, …) are the tools, whatever they run, a checker of the
project's own included. For a tool with no script, use the package
manager's exec (`pnpm exec <tool>`, `npm exec --no -- <tool>`,
`yarn <tool>`, `bunx --no-install <tool>`). Never `npx <tool>` or
`npm exec` without `--no`: when the tool is missing they download a
package of that name from the registry and run it, and `house-repo-check`
and `house-docs` are bin names, not package names, so whatever
answers to them there is not ours.

- `eslint <scope>` (the project's config: its own rules, and the `house/*`
  rules it has enabled).
- `house-repo-check`, where installed (names, directories, `.md` names,
  orphan and missing tests, comments; against the naming baseline).
- The docs check: the project's `docs:check` script, which is
  `house-docs check` only where the project adopted it (missing, orphan
  and malformed docs, in the format that checker defines).
- `tsc --noEmit`, or the project's typecheck script.

Record each tool's findings with its rule id. A `house/*` rule the
project turned off or scoped (its ESLint config and the note beside it
say why) is a decision, not a finding. If a house tool is not in
`node_modules/.bin`, say so and suggest the `setup` skill; do not install
it, and do not hand-check what it would have checked unless the user
asks.

## 2. Then read for what tools miss

1. **Names** (core §1): `.md` and test names match their source; `index.ts`
   only re-exports; no component in a `.ts` file.
2. **Placement** (stack layer §1): a `components/<x>` that only one route
   imports (move it into that route's `_components`); a `components/ui`
   entry that is a feature composite; components in `lib/` or `src/client`;
   a `lib/` subdirectory other than `server`, `client`, `shared`; server
   code reachable from client code; in Vite, contracts outside
   `src/client/contracts/`.
3. **Functions** (core §2): module-scope functions or arrow functions
   outside the framework exceptions the stack layer lists; instance methods
   on a class with no live state.
4. **Component purity and size**: module-level consts or helpers in a
   component file; files over 300 lines (`wc -l`).
5. **Styling**: `style={{...}}` holding constants; CSS modules or extra
   stylesheets; with shadcn, raw hex, `rgb()` or default-colour utilities
   (`text-gray-500`) instead of tokens, and string-concatenated classes
   instead of `cn`.
6. **Docs and tests** (core §5): sources without a sibling `.md` or test;
   comments that are not listed suppressions.
7. **Imports** (core §4): relative imports that climb out of the directory
   (`../`), deep imports into another package's `src/`, `import` of types
   without `import type`.
8. **Package boundaries** (library layer): imports that cross a tier the
   project's rules or package READMEs forbid; framework-free packages
   touching React or the DOM.

Use `grep`/`find` to find candidates, then open each file: a grep hit is a
lead, not a finding.

## Report

| #   | File | Rule | Problem | Found by |
| --- | ---- | ---- | ------- | -------- |

End with the counts per rule, which checks were done by tools and which by
reading, and the baseline entries that are now fixed and can be removed.
