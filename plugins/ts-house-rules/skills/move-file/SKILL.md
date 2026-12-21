---
name: move-file
description: Move or rename a source file together with its sibling .md, colocated tests and __snapshots__ entries, then update every import, re-export, vi.mock path, dynamic import and doc reference, and fix the naming baseline. Handles case-only renames on macOS in two steps (form.tsx → Form.tsx) and moving a component out of a route's _components when a second route needs it. Use when the user asks to move, rename, relocate or promote a file or directory, or to fix a naming violation. If the project has its own skill for the same task, use that one instead.
argument-hint: "<from> <to>"
---

# Move a file

Follow the project's `.agents/rules/house-core.md` §1 and §6 (without it,
`../../rules/house-core.md` from this skill's folder).

**Project rules first.** The project's own rules (every file
not named `house-*` in `.agents/rules/` or `.claude/rules/`, and its
`AGENTS.md` or `CLAUDE.md`) win over every `house-*.md` file and
over this skill where they disagree, including a narrower scope or a
named exception. Read them before the house files; follow them, and
never report the difference as a violation.

**Usage:** `move-file <from> <to>`; `<to>` is a file path or a directory.
Works for a directory too (every file in it moves with its companions).

## 1. Plan

1. Check the new name against the rules: PascalCase for a component file,
   kebab-case for everything else and for directories; the destination is
   allowed for this kind of file (stack layer placement). If not, say so
   and propose the right name or place.
2. Collect the companions that share the base name in the same directory:
   `<base>.md`, `<base>.test.*`, `<base>.<qualifier>.test.*`, and
   `__snapshots__/<base>.test.*.snap`.
3. Find every reference to the old path (without extension, and with
   `.js`/`.ts` extensions for ESM projects):

   ```bash
   grep -rn --include="*.ts" --include="*.tsx" --include="*.mts" --include="*.mjs" \
     --include="*.md" --include="*.json" -e "<old-import-path>" -e "<old-base-name>" .
   ```

   Covers static and dynamic `import`, `export ... from`, `vi.mock(` /
   `vi.importActual(` strings, `.md` links and code references,
   `tsconfig` `paths`, `package.json` `exports`, and config files. Exclude
   `node_modules`, build output and lockfiles.

4. Show the plan (files moving, references changing) when it touches more
   than a handful of files; otherwise proceed.

## 2. Move

- Tracked files: `git mv` (keeps history); untracked: `mv`.
- **Case-only rename on macOS** (case-insensitive file system): two steps
  through a temporary name:
  `git mv form.tsx form.tmp.tsx && git mv form.tmp.tsx Form.tsx`.
- Move the companions in the same way; rename them to the new base name.
- Snapshot files are keyed by test name and path: move the `.snap` with the
  test, then run the test; if Vitest reports an obsolete or new snapshot,
  check the content is unchanged before updating it (`-u`).

## 3. Update references

- Imports across directories use the alias or package subpath; within the
  same directory or below, relative (`./Name`). A move can turn one into
  the other: rewrite accordingly.
- Update `vi.mock` and `vi.importActual` strings: a stale mock path
  silently mocks nothing and tests pass for the wrong reason.
- Update the moved file's `.md` H1 and `Layer:` paragraph, and every `.md`
  that mentions the old path.
- If the move fixes a naming violation, remove its line from the naming
  baseline.
- A component leaving a route's `_components/` for `components/<package>/`:
  update both routes' imports and check nothing else in `_components`
  depended on it.

## 4. Verify

`grep -rn "<old path>"` finds nothing outside lockfiles and build output.
Run the typecheck, ESLint, the repo check, the docs check and the tests of
every file that imported the old path. Report the moves and the files whose
references changed.
