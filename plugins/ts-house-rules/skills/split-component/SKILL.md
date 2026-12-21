---
name: split-component
description: Split a React component file over 300 lines into a kebab-case directory of PascalCase sub-component files, a utils.ts class for non-JSX code, and an index.ts that only re-exports, moving its .md and test along and updating every import. Use when the user asks to split, break up or refactor a large component file, or when lint reports a component over the size limit. Argument is the path to the component file. If the project has its own skill for the same task, use that one instead.
argument-hint: "<path-to-component-file>"
---

# Split component

Follow the project's `.agents/rules/` (core and stack layers), which win
over this skill. Without them, read `../../rules/house-core.md` from this skill's folder.

**Project rules first.** The project's own rules (every file
not named `house-*` in `.agents/rules/` or `.claude/rules/`, and its
`AGENTS.md` or `CLAUDE.md`) win over every `house-*.md` file and
over this skill where they disagree, including a narrower scope or a
named exception. Read them before the house files; follow them, and
never report the difference as a violation.

**Usage:** `split-component <path-to-component-file>`

## Steps

1. **Read the file** and count its lines. At 300 or fewer, say so and stop.
2. **Find the parts**:
   - inner functions or local components that return JSX, and large JSX
     blocks with one job (a header, a table, a dialog): each becomes a
     PascalCase file under 300 lines;
   - module-level constants and non-JSX helpers: they go to `utils.ts` as
     static methods on a class;
   - pure logic with no UI: a module in the shared layer (`lib/shared/`,
     `src/shared/`, a framework-free package) instead of `utils.ts`;
   - parts another route or package needs: placement per the stack layer
     (`components/<package>/`), noted in the plan.
3. **Plan the layout**, next to the original file:

   ```
   <parent>/<original-name>/      kebab-case directory
     <OriginalName>.tsx           composes the parts
     <PartName>.tsx               one per part
     utils.ts                     only if needed
     index.ts                     export { OriginalName } from "./OriginalName"
   ```

   Each new source gets its `.md` (split from the original doc) and test.

4. **Show the plan** (each file, its contents, estimated lines) and wait for
   a yes.
5. **Execute**: write the parts with `readonly` props interfaces, the
   composing component, `utils.ts`, and the `index.ts`; split the `.md` and
   test; then delete the original file and its old doc and test.
6. **Fix references**: imports of the old path (the directory's `index.ts`
   keeps most working), `vi.mock` paths, `.md` links, snapshot files. A
   `grep -rn` for the old path finds none afterwards.
7. **Run** the typecheck, the tests of the touched files, ESLint and the docs
   check. Report files created and deleted with their line counts.

## Must hold after the split

- No file in the directory exceeds 300 lines.
- Component files hold only components and their prop types.
- `index.ts` only re-exports.
- Behaviour, markup and classes are unchanged; a snapshot or
  `renderToStaticMarkup` comparison before and after proves it.
