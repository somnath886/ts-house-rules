---
name: new-shadcn-component
description: Add a shadcn/ui primitive the house way — run the shadcn CLI, rename the generated kebab-case files in components/ui to PascalCase (two-step on macOS), fix imports between primitives, keep cn from lib/utils, check theme tokens instead of raw colours, and add the .md and render test. Also composes a feature component on top of primitives in the right place. Use when the user asks to add a shadcn component (button, dialog, select, …), install a shadcn block, or build a UI piece from shadcn primitives. If the project has its own skill for the same task, use that one instead.
argument-hint: "<primitive-name ...>"
---

# New shadcn component

Follow the project's `.agents/rules/` (core, shadcn and the app layer).
Without them, read `house-core.md` and `house-shadcn.md` from
`../../rules/` from this skill's folder.

**Project rules first.** The project's own rules (every file
not named `house-*` in `.agents/rules/` or `.claude/rules/`, and its
`AGENTS.md` or `CLAUDE.md`) win over every `house-*.md` file and
over this skill where they disagree, including a narrower scope or a
named exception. Read them before the house files; follow them, and
never report the difference as a violation.

**Usage:** `new-shadcn-component <name ...>`, for example
`new-shadcn-component dialog select`.

## 1. Check the setup

- `components.json` exists (else ask whether to run
  `npx shadcn@latest init`). Read its `aliases` (`components`, `ui`,
  `utils`, `hooks`) and `tailwind.css`.
- `lib/utils.ts` exports `cn`. It stays where it is: the CLI imports it from
  that path.
- List what is already in `components/ui/`: if the primitive (or an
  equivalent) is there, use it instead of adding another.

## 2. Add with the CLI

Run `npx shadcn@latest add <name ...>` (ask before running: it writes files
and may install dependencies). Note every file it creates or overwrites; if
it wants to overwrite an existing primitive that was customised, stop and
ask.

## 3. Rename to PascalCase

The CLI writes kebab-case (`components/ui/dropdown-menu.tsx`). For each new
component file:

1. Rename in two steps (macOS is case-insensitive), with `git mv` when the
   file is tracked, otherwise `mv`:
   `dropdown-menu.tsx` → `dropdown-menu.tmp.tsx` → `DropdownMenu.tsx`.
2. Fix every import of the old path, including imports between primitives
   (`@/components/ui/button` → `@/components/ui/Button`) and any the CLI
   added to existing files.
3. Hooks the CLI adds (`hooks/use-mobile.ts`) stay kebab-case.

Then `grep -rn "components/ui/[a-z]" --include="*.ts" --include="*.tsx"`
finds no kebab-case import of a renamed file.

## 4. Review the generated code

- Colours are tokens (`bg-primary`, `text-muted-foreground`,
  `border-input`, `ring-ring`). If the CLI added CSS variables, they are in
  the global stylesheet with light (`:root`) and dark (`.dark`) values.
- The file may keep its `cva` variants const and the named exports the CLI
  wrote (shadcn layer §2). Do not add feature logic to a primitive.
- Keep the generated code otherwise as is, so later `shadcn add --diff`
  updates stay readable. Formatting with Prettier is fine.

## 5. Docs and tests

Each new primitive gets a sibling `.md` (docs-convention: the exported
components with `### Props`, keyboard and focus behaviour, which Radix or
Base UI primitive it wraps) and a `.test.tsx` rendering it with
`react-dom/server` (it renders, `className` merges, variants apply).

## 6. Composing a feature component

A feature component built from primitives is not a primitive: place it with
`new-component` (a route's `_components/` or `components/<package>/`), import
the primitives from `@/components/ui/<Name>`, merge classes with `cn`, and
keep constants in `utils.ts`.

## 7. Run and report

Run the typecheck, ESLint, the repo check (naming), the docs check and the
new tests. Report the CLI command, files added and renamed, imports fixed,
and dependencies the CLI installed.
