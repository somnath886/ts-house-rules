---
name: lint-conventions
description: Audit the project against its house conventions (file and directory naming, component placement, lib/ or src/client layering, class-method functions, component size and purity, docs and test triples, comments, styling tokens, imports, package boundaries) and report every violation in a table. Use when the user asks to lint or audit conventions, check code against the house rules, or work down a naming or docs baseline. Optional argument narrows the scope to a path or to the branch diff. If the project has its own skill for the same task, use that one instead.
argument-hint: "[path | --diff]"
---

# Lint conventions

Audit against the project's `.claude/rules/` (core plus its stack layers;
without them, `${CLAUDE_SKILL_DIR}/../../rules/house-core.md` and the layers that
fit the stack: `next` for `next.config.*`, `vite` for `vite.config.*`,
`shadcn` for `components.json`, `library` for a workspace). Report every
violation. Do not fix anything unless asked.

**Project rules first.** The project's own rules (`.claude/rules/*.md`
not named `house-*`, and `CLAUDE.md`) win over every `house-*.md` file and
over this skill where they disagree, including a narrower scope or a
named exception. Read them before the house files; follow them, and
never report the difference as a violation.

**Scope:** a path, `--diff` (files changed against the main branch), or the
whole repo (default).

## 1. Run the tools first

Run each tool from the project's own install only, through its package
manager's exec (`pnpm exec <tool>`, `npm exec --no -- <tool>`,
`yarn <tool>`, `bunx --no-install <tool>`), or through the project's
script (`repo:check`, `docs:check`). Never `npx <tool>` or `npm exec`
without `--no`: when the tool is missing they download a package of that
name from the registry and run it. `house-repo-check`,
`house-docs-check` and the ts-house-rules package names are not on npm,
so whatever answers to them there is not ours.

- `eslint <scope>` (the `house/*` rules and the stack presets).
- `house-repo-check` (names, directories, `.md` names, orphan and
  missing tests, comments; against the naming baseline).
- `house-docs-check` (missing, orphan and malformed docs).
- `tsc --noEmit`.

Record each tool's findings with its rule id. If a tool is not in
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
   `house.config.mjs` boundaries forbid; framework-free packages touching
   React or the DOM.

Use `grep`/`find` to find candidates, then open each file: a grep hit is a
lead, not a finding.

## Report

| #   | File | Rule | Problem | Found by |
| --- | ---- | ---- | ------- | -------- |

End with the counts per rule, which checks were done by tools and which by
reading, and the baseline entries that are now fixed and can be removed.
