# House library / monorepo layer

**Project rules win.** This file is installed by ts-house-rules. The
project's own rules (every file not named `house-*` in `.agents/rules/` or
`.claude/rules/`, and its `AGENTS.md` or `CLAUDE.md`) override it wherever
they disagree: a stricter or looser rule, a narrower scope (for example no
comments only in some folders) or a named exception. Follow the project's
rule, never edit the project's files to match this one, and never report the
difference as a violation.

Adds to `house-core.md` for a workspace of packages (`pnpm-workspace.yaml`,
`workspaces` in `package.json`) or a single published library.

## 1. Layout

| Kind                               | Place                                             |
| ---------------------------------- | ------------------------------------------------- |
| A published or shared package      | `packages/<name>/`                                |
| An app that consumes the packages  | `apps/<name>/` (its own app layer applies inside) |
| A package's source                 | `packages/<name>/src/`                            |
| Repo tooling (lint rules, scripts) | `packages/<tool>/` or `scripts/`                  |

- Package directories are kebab-case and match the package name's last
  segment (`@scope/date-utils` → `packages/date-utils/`).
- Each package states what it may import (in its README or the project's
  rules; the `lint-conventions` skill audits it, and a project may enforce
  it with a lint rule of its own). Typical tiers: framework-free
  core (zod only) ← API clients and contracts ← React widgets ← apps. A
  lower tier never imports a higher one; packages never import an app.
- Framework-free packages use no React, `window`, `document` or storage, so
  they run in node, the browser and server components.
- Contracts (zod schemas of an API) shared by a server and a client live in
  their own package (or a `contracts` subpath) that both import.

## 2. Public surface

- Every entry point is declared in `package.json` `exports`
  (`".": "./src/index.ts"` or built `dist/` paths with `types`). Consumers
  import only declared subpaths (`@scope/pkg/table`), never
  `@scope/pkg/src/...` or a relative path into another package.
- An entry `index.ts` only re-exports. A new public module is a new subpath
  or a new re-export, never a deep import.
- `"sideEffects": false` unless a module really has side effects (CSS).
- React and other frameworks are `peerDependencies` (and
  `devDependencies` for tests), never `dependencies`.
- Removing or renaming an export is a breaking change: note it in the
  changelog and bump the major (or minor below 1.0).

## 3. Names and tools

`package.json`, `tsconfig.json`, `tsconfig.*.json`, `README.md`,
`CHANGELOG.md`, `LICENSE` and `bin/` entries keep their names. Build output
(`dist/`) is gitignored and never edited.

## 4. Checks per package

Typecheck, lint and test each package on its own (`pnpm -r` or
`pnpm --filter <name>`), and run the repo-wide checks the project has
(repo check, docs check) from the root. A package's tests use its public entry points the way
a consumer would.
