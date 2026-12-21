---
name: typed-env
description: Add or audit typed environment variables, parsed with a schema and split server from client. Extends the project's existing env modules where it has them and asks before moving them; by default, Next — server secrets in lib/server/env.ts, NEXT_PUBLIC_ values in lib/shared/public-env.ts; Vite — VITE_ values in src/client/env.ts, no secrets at all. Parses once at startup, fails fast with the variable name (never its value), keeps .env.example in sync and keeps secrets out of client bundles. Use when the user adds, renames or reads an env var, a secret or an API key, or asks to type, validate or audit env. If the project has its own skill for the same task, use that one instead.
argument-hint: "[VAR_NAME ...]"
---

# Typed env

Follow the project's `.agents/rules/` (core, security, stack layer). Without
them, read `house-core.md`, `house-security.md` and the stack layer from
`../../rules/` from this skill's folder.

**Project rules first.** The project's own rules (every file
not named `house-*` in `.agents/rules/` or `.claude/rules/`, and its
`AGENTS.md` or `CLAUDE.md`) win over every `house-*.md` file and
over this skill where they disagree, including a narrower scope or a
named exception. Read them before the house files; follow them, and
never report the difference as a violation.

**Usage:** `typed-env [VAR_NAME ...]` adds the named variables; with no
argument, audit how the project reads env.

## 0. Find the project's env modules first

Before adding or auditing anything, find where the project already reads
env: `grep -rn "process\.env\|import\.meta\.env" --include="*.ts" --include="*.tsx"`
(skip `node_modules` and build output), then open the files that parse or
validate it, and read what the project's rules say about env.

- **The project has env modules** (under any name, in any folder, with
  any validation library): they are the place. Add each new variable
  there, in their style (their schema, their export shape, their naming),
  and keep their server/client split. Do not create `lib/server/env.ts`,
  `lib/shared/public-env.ts` or `src/client/env.ts` beside them: two env
  modules is worse than one in an unexpected place.
- **Ask before migrating** to the house file names, class shape or zod.
  It is a move with its own diff (the `move-file` skill), never a side
  effect of adding a variable. Without a yes, extend what is there.
- **The project has none** (scattered `process.env` reads, or a new
  project): use the house default below, and ask before replacing the
  scattered reads.

The rules further down (no secret with a public prefix, names never
values in errors, `.env.example` in sync) hold whichever module holds the
schema.

## Where env lives by default

| Stack   | Server (secrets allowed)                              | Client (public, shipped to every browser)        |
| ------- | ----------------------------------------------------- | ------------------------------------------------ |
| Next    | `lib/server/env.ts`                                   | `lib/shared/public-env.ts`, `NEXT_PUBLIC_*` only |
| Vite    | none (the app has no server)                          | `src/client/env.ts`, `VITE_*` only               |
| Library | packages take config as arguments; only apps read env |                                                  |

Nothing but the env modules reads `process.env` or `import.meta.env`.

## Server env (Next)

```ts
import "server-only"
import { z } from "zod"

export class ServerEnv {
  static readonly SCHEMA = z.object({
    DATABASE_URL: z.url(),
    SESSION_SECRET: z.string().min(32),
    UPSTREAM_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
  })

  private static cached: z.infer<typeof ServerEnv.SCHEMA> | null = null

  static get(): z.infer<typeof ServerEnv.SCHEMA> {
    if (ServerEnv.cached) return ServerEnv.cached
    const parsed = ServerEnv.SCHEMA.safeParse(process.env)
    if (!parsed.success) {
      const names = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ")
      throw new Error(`Invalid server env: ${names}`)
    }
    ServerEnv.cached = parsed.data
    return parsed.data
  }
}
```

The error names the variables, never their values. Keep the
`import "server-only"` line only when the project depends on that package
and the module is never loaded in plain Node (a script, a config file);
see the Next layer §1.

## Public env

Next inlines `NEXT_PUBLIC_*` at build time only when written out literally,
so list each one; never pass `process.env` whole:

```ts
export class PublicEnv {
  static readonly SCHEMA = z.object({ NEXT_PUBLIC_APP_URL: z.url() })

  static get() {
    return PublicEnv.SCHEMA.parse({ NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL })
  }
}
```

Vite: the same with `import.meta.env.VITE_*`, and add the names to
`ImportMetaEnv` in `src/vite-env.d.ts`.

## Rules

- A secret (keys, tokens, passwords, signing secrets, private URLs) never
  has a public prefix and is never imported by client code; a Vite app has
  none. A value the browser needs at runtime that is per-user comes from
  the session, not env.
- Every variable is in `.env.example` with a placeholder value and a
  one-line note; real `.env*` files are gitignored.
- Defaults only for non-secrets. A missing secret fails at startup.
- Tests set env through the schema (`ServerEnv.SCHEMA.parse({...})` with
  placeholders), never by reading a real `.env`.

## Audit (no argument)

1. `grep -rn "process\.env\|import\.meta\.env" --include="*.ts" --include="*.tsx"`
   outside the env files: each hit is a finding.
2. Public-prefixed names that look secret (`KEY`, `SECRET`, `TOKEN`,
   `PASSWORD`, `PRIVATE`).
3. Server env imported from a client component or `lib/client/` /
   `lib/shared/` (follow the imports).
4. Variables read but missing from `.env.example`, and the reverse.
5. After a build, grep the client output (`.next/static`, `dist/assets`)
   for each secret's variable name and for a placeholder value you set for
   the build: nothing may match.

Report a table `file:line | variable | problem`, then fix if asked. Write a
sibling `.md` and test for each env file (docs-convention, write-tests).
