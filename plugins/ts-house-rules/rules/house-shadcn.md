# House shadcn/ui + Tailwind layer

**Project rules win.** This file is installed by ts-house-rules. The
project's own rules (every file not named `house-*` in `.agents/rules/` or
`.claude/rules/`, and its `AGENTS.md` or `CLAUDE.md`) override it wherever
they disagree: a stricter or looser rule, a narrower scope (for example no
comments only in some folders) or a named exception. Follow the project's
rule, never edit the project's files to match this one, and never report the
difference as a violation.

Adds to `house-core.md` and the app layer (Next or Vite) for a project with a
`components.json`. Paths below are relative to the source root (`.` in
Next, `src/` in Vite); `components.json` `aliases` is the source of truth.

## 1. What shadcn puts where

- `components/ui/` holds the primitives the CLI copies in
  (`npx shadcn@latest add <name>`). They are generic: never edit one for a single feature;
  compose it in a feature component, or add a variant that is useful
  everywhere.
- **The CLI writes kebab-case files; rename them to PascalCase** right after
  adding (`button.tsx` → `Button.tsx`, in two steps on macOS) and fix every
  import, including the ones between primitives
  (`@/components/ui/button` → `@/components/ui/Button`). The
  `new-shadcn-component` skill does this.
- `lib/utils.ts` holds `cn` (`clsx` + `tailwind-merge`). shadcn imports it
  from that exact path, so it is the one file allowed at the `lib/` root
  and `cn` the one allowed module-scope function. Do not move or rename it;
  put other helpers elsewhere.
- Hooks the CLI adds (`hooks/use-mobile.ts`) keep their kebab-case names.

## 2. Module scope in primitives

A primitive file in `components/ui/` may keep its `cva` variants const
(`buttonVariants`) and the exports the CLI writes, since other primitives
import them by name. Feature components follow `house-core.md` §2: constants and
variant maps go in `utils.ts`.

## 3. Tailwind and tokens

- Tailwind utilities only; the one stylesheet is the global CSS file named
  in `components.json` (`tailwind.css`), holding `@import "tailwindcss"`,
  the theme tokens and `@layer base`.
- Colours, radii and shadows come from the theme tokens (CSS variables such
  as `--background`, `--foreground`, `--primary`, `--muted-foreground`,
  `--border`, `--ring`, `--destructive`, `--radius`, mapped in `@theme`).
  Use the semantic utilities (`bg-background`, `text-muted-foreground`,
  `border-border`, `ring-ring`, `text-destructive`); no raw hex, `rgb()` or
  default-colour utilities (`text-gray-500`, `bg-blue-600`) in components.
  This applies to new code and to the lines a change already touches.
  Default-colour utilities already in a file are not a violation to chase
  and not a reason to rewrite it: leave them unless the user asks for a
  token migration.
- Every token has a light and a dark value (`:root` and `.dark`); check both
  (the `verify-in-browser` skill screenshots both).
- Merge classes with `cn(...)`, never string concatenation, so a caller's
  `className` overrides the defaults.
- Prettier with `prettier-plugin-tailwindcss` orders classes; run it before
  re-reading a file you will patch again.
