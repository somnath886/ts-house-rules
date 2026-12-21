---
name: new-module
description: Create a non-component source file (service, utility, schema, adapter, client, store, hook) in the right layer — lib/server, lib/client or lib/shared in Next, src/client or src/shared in Vite, or a package's src/ in a library — as a kebab-case file holding a class with static methods, with its sibling .md and colocated test. Use when the user asks to add a lib file, module, service, utility, schema or class. Arguments are the kebab-case name, the layer or package, and an optional subdirectory. If the project has its own skill for this (for example a new-lib-file skill), use that one instead.
argument-hint: "<kebab-name> <server|client|shared|package> [subdirectory]"
---

# New module

Follow the project's `.agents/rules/` (core and stack layers), which win
over this skill. Without them, read `../../rules/house-core.md` from this skill's folder
and the layer that fits.

**Project rules first.** The project's own rules (every file
not named `house-*` in `.agents/rules/` or `.claude/rules/`, and its
`AGENTS.md` or `CLAUDE.md`) win over every `house-*.md` file and
over this skill where they disagree, including a narrower scope or a
named exception. Read them before the house files; follow them, and
never report the difference as a violation.

**Usage:** `new-module <kebab-name> <layer-or-package> [subdirectory]`, for
example `new-module price-format shared` or `new-module token-store client
auth`.

For an API endpoint's contract and client, use `new-api-endpoint`; for env
parsing, `typed-env`.

## Steps

1. **Name** the file kebab-case (`price-format.ts`; a hook
   `use-price.ts`). Convert and confirm if needed.
2. **Pick the layer** by where the code runs:

   | Stack   | Server only                      | Browser only  | Both / pure              |
   | ------- | -------------------------------- | ------------- | ------------------------ |
   | Next    | `lib/server/` (Next layer §1)    | `lib/client/` | `lib/shared/`            |
   | Vite    | (none: no server)                | `src/client/` | `src/shared/`            |
   | Library | the package whose tier allows it |               | a framework-free package |

   These are the default places; the stack layer and the project's own
   rules say where they really are. A server module imports `server-only`
   only where the Next layer §1 says so. Hooks go in `hooks/` (Next) or
   `src/hooks/` (Vite). Never create another top-level `lib/`
   subdirectory. If the choice is unclear, ask.

3. **Write a class**, static methods unless it holds live state:

   ```ts
   export class PriceFormat {
     static readonly DEFAULT_CURRENCY = "USD"

     static format(amount: number, currency = PriceFormat.DEFAULT_CURRENCY): string {
       return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount / 100)
     }
   }
   ```

   Types and zod schemas may be exported beside it. Module-scope functions
   only where the framework requires them (the stack layer lists them). No
   comments.

4. **Imports** through the alias or package subpath across directories,
   relative only within the directory or below, `import type` for types.
   Shared code imports neither server-only modules nor browser globals.
5. **Doc**: a sibling `<name>.md` in the docs format (the `docs-convention`
   skill), with `## Security` if it touches user data, URLs, tokens or
   upstream responses.
6. **Test**: a colocated `<name>.test.ts` (skip only for a types-only file)
   with invented data (see `write-tests`).
7. **Run** the test, the typecheck, ESLint on the new files and the
   project's docs check where it has one. Report the files created and the
   class scaffolded.
