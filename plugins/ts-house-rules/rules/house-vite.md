# House Vite + React layer

**Project rules win.** This file is installed by ts-house-rules. The
project's own rules (every file not named `house-*` in `.agents/rules/` or
`.claude/rules/`, and its `AGENTS.md` or `CLAUDE.md`) override it wherever
they disagree: a stricter or looser rule, a narrower scope (for example no
comments only in some folders) or a named exception. Follow the project's
rule, never edit the project's files to match this one, and never report the
difference as a violation.

Adds to `house-core.md` for a client-only React app built with Vite. There is no
server in this app: every file ships to the browser, and every check that
matters is done by the API it calls.

## 1. Where things live

| Kind                                            | Place                                                      |
| ----------------------------------------------- | ---------------------------------------------------------- |
| Entry                                           | `src/main.tsx`, `index.html`                               |
| A route and its private parts                   | `src/app/<route>/page.tsx`, `src/app/<route>/_components/` |
| The app frame and router table                  | `src/app/layout.tsx`, `src/app/router.tsx`                 |
| A shared feature package                        | `src/components/<package>/`                                |
| A generic primitive                             | `src/components/ui/`                                       |
| A React hook used across routes                 | `src/hooks/use-<name>.ts`                                  |
| API clients                                     | `src/client/api/<area>.ts`                                 |
| zod contracts of those APIs                     | `src/client/contracts/<area>.ts`                           |
| Other browser code (storage, env, browser APIs) | `src/client/`                                              |
| Pure, framework-free code (no React, no DOM)    | `src/shared/`                                              |

- The contracts live beside the clients in `src/client/contracts/`: the app
  is their only consumer. When a server in the same workspace also needs
  them, move them into a shared workspace package (the library layer) and
  import them from both.
- Nothing outside a route's directory imports its `_components`.
- `src/shared/` imports no React, `window`, `document` or storage.
- A route is lazy-loaded from the router table (`lazy(() => import(...))`)
  unless it is the landing route.

## 2. API clients

- When the project already has API clients, copy their shape (base class,
  result type, where contracts live); what follows is the default for a
  project with none.
- `<Area>ApiService` in `src/client/api/<area>.ts` extends `BaseApiService`
  (`src/client/api/base.ts`, the `api-client` kit) and has one method per
  endpoint. Each method describes the call and how to read the answer
  (`this.send(request, ApiReader.envelope(Data, Errors))`, or `json`,
  `text`, `binary`), returning an `AsyncResult` of the parsed value or an
  `ApiFailure`. It never throws or rejects on HTTP or parse failure, and
  never surfaces the server's raw text. `Result` lives in
  `src/shared/result.ts` (the `result` kit); install both with
  `npx github:somnath886/ts-house-rules#<tag> install --with api-client`.
- Requests carry user values in POST bodies, never query strings
  (security §2).
- Dev-only proxying (`server.proxy` in `vite.config.ts`) forwards to the API
  origin; it is not a security layer.

## 3. Names a tool requires

`index.html`, `src/main.tsx`, `src/vite-env.d.ts`, `vite.config.*`,
`vitest.config.*`, `public/` assets as served. `src/main.tsx` keeps its
name only while it exports no component: it renders the app, it does not
define one. Routes are named `page.tsx`
and `layout.tsx` by this house, so they read like the Next layout.

## 4. Module scope the tools require

Allowed outside a class: the `createRoot(...).render(...)` call in
`src/main.tsx`, the router object in `src/app/router.tsx`, `lazy()`
route imports, and `defineConfig` in config files.

## 5. Env

Only `VITE_*` variables reach the app (`import.meta.env`), and all of them
are public: a Vite app holds no secrets. Parse them once with a schema in
the project's env module (`src/client/env.ts` by default; the `typed-env`
skill); never read `import.meta.env` elsewhere.
