---
name: new-component
description: Scaffold a React component the house way (PascalCase file, kebab-case directories, placement by reuse in a route's _components, components/<package> or components/ui, Tailwind with theme tokens, pure props-in component, 300-line limit, helpers in utils.ts, sibling .md and a react-dom/server test). Works for Next App Router, Vite + React, shadcn and library packages. Use when the user asks to create, scaffold or add a React component. Argument is the component name, optionally followed by a parent directory. If the project has its own skill for the same task, use that one instead.
argument-hint: "<ComponentName> [parent-directory]"
---

# New component

Follow the project's `.agents/rules/` (core and stack layers), which win
over this skill. Without them, read `../../rules/house-core.md` from this skill's folder
and the layer that fits (`house-next.md`, `house-vite.md`, `house-shadcn.md`, `house-library.md`).

**Project rules first.** The project's own rules (every file
not named `house-*` in `.agents/rules/` or `.claude/rules/`, and its
`AGENTS.md` or `CLAUDE.md`) win over every `house-*.md` file and
over this skill where they disagree, including a narrower scope or a
named exception. Read them before the house files; follow them, and
never report the difference as a violation.

**Usage:** `new-component <ComponentName> [parent-directory]`

## Steps

1. **Name** it PascalCase; if the argument is not, convert it and confirm.
2. **Place it** by who uses it (the stack layer's table):
   - one route only → that route's `_components/` (Next:
     `app/<route>/_components/`; Vite: `src/app/<route>/_components/`);
   - the root layout or page only → `app/_components/`;
   - two or more routes, or a feature package → `components/<package>/`
     (`src/components/<package>/` in Vite);
   - a generic primitive → `components/ui/`; confirm with the user first,
     and with shadcn prefer `new-shadcn-component` if the CLI has it;
   - in a library → the package and directory its tier allows.

   A given parent directory wins unless it breaks these rules; then ask.
   Never in `lib/`, `src/client/` or `src/shared/`.

3. **Write the file** `<dir>/<ComponentName>.tsx`:

   ```tsx
   export interface UserCardProps {
     readonly name: string
     readonly onSelect?: (name: string) => void
   }

   export function UserCard({ name, onSelect }: UserCardProps) {
     return (
       <button
         type="button"
         className="min-w-0 rounded-md border border-border bg-background p-3 text-left break-all"
         onClick={() => onSelect?.(name)}
       >
         {name}
       </button>
     )
   }
   ```

   - A named export, unless the framework needs a default export (a Next
     `page.tsx` or `layout.tsx`).
   - Props are a `readonly` interface; data comes in through props and
     actions leave through callbacks. Reading a store or fetching belongs in
     a container or the route, not a presentational component.
   - Tailwind only, colours through theme tokens (`bg-background`,
     `text-muted-foreground`, `border-border`); merge a caller's
     `className` with `cn` when the component accepts one.
   - Data text wraps (`break-all`, `min-w-0` on flex items); interactive
     elements are native and labelled; no `dangerouslySetInnerHTML`.
   - In Next, add `"use client"` only if it needs state, effects or browser
     APIs.
   - No comments.

4. **Keep it pure and small**: constants and helpers go in a sibling
   `utils.ts` as a class with static methods. If it will clearly pass 300
   lines, create a kebab-case directory with one PascalCase file per part
   and an `index.ts` that only re-exports (see `split-component`).
5. **Doc and test**: a sibling `<ComponentName>.md` in the docs format (the
   `docs-convention` skill: description, declaration block, `### Props`,
   keyboard and focus, empty state) and `<ComponentName>.test.tsx`
   rendering it with `react-dom/server` `renderToStaticMarkup` in node, with
   invented data (see `write-tests`).
6. **Run** its test, the typecheck, ESLint on the new files and the docs
   check. Report the files created.
