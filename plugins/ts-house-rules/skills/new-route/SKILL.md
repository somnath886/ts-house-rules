---
name: new-route
description: Add a page or route the house way. Next App Router — app/<route>/page.tsx with optional layout, loading, error, not-found and a private _components/ directory, metadata, server components by default, and route.ts handlers via new-api-endpoint. Vite + React — src/app/<route>/page.tsx with _components/, registered lazily in the router table. Handles dynamic segments, route groups and search-param hygiene (no user values in URLs). Use when the user asks to add a page, screen, route, layout or URL to the app. If the project has its own skill for the same task, use that one instead.
argument-hint: "<route-path> [layout|loading|error|not-found]"
---

# New route

Follow the project's `.agents/rules/` (core, security, `house-next.md` or
`house-vite.md`). Without them, read them from `../../rules/` from this skill's folder.
For Next, read the routing guide of the installed version first
(`node_modules/next/dist/docs/` when present): file conventions and
`params`/`searchParams` handling change between majors.

**Project rules first.** The project's own rules (every file
not named `house-*` in `.agents/rules/` or `.claude/rules/`, and its
`AGENTS.md` or `CLAUDE.md`) win over every `house-*.md` file and
over this skill where they disagree, including a narrower scope or a
named exception. Read them before the house files; follow them, and
never report the difference as a violation.

**Usage:** `new-route <route-path> [extra files]`, for example
`new-route settings/billing loading error` or `new-route notes/[id]`.

## Next App Router

1. **Directory**: `app/<segments>/`, each segment kebab-case, or a router
   form: `[id]`, `[...slug]`, `(group)` (no URL segment), `@slot`. A route
   group shares a layout without changing the URL.
2. **`page.tsx`**: a server component, default export (the framework's
   module-scope exception), thin: it reads `params` (awaited where the
   installed version makes them async), loads data on the server and
   renders components from `_components/`. Add `metadata` or
   `generateMetadata`.
3. **Extras** when asked or needed: `layout.tsx` (shared frame, keep state
   out of it), `loading.tsx` (a skeleton matching the page's layout),
   `error.tsx` (a client component with a reset button; shows a fixed
   message, never `error.message`), `not-found.tsx`.
4. **Private parts** in `app/<route>/_components/` (new-component). Only
   this route's subtree imports them.
5. **Data**: server-side loads go through `lib/server/` classes; mutations
   through a route handler (`new-api-endpoint`) or a server action that
   parses its input with the contract and checks auth inside.
6. **Auth**: a protected page checks the session on the server (in the
   layout or page, or in middleware/proxy) and redirects; hiding a link is
   not protection.

## Vite + React

1. **Directory**: `src/app/<segments>/page.tsx` (default or named export as
   the router table expects) with `src/app/<route>/_components/`.
2. **Register** it in the router table (`src/app/router.tsx`) with
   `lazy(() => import("./<route>/page"))`, under the layout route it
   belongs to, with an error element showing a fixed message.
3. **Data** through `src/client/api/` services (`new-api-endpoint`), in a
   hook or the route's loader.
4. **Auth** gating in the client is UX only; the API refuses unauthorised
   requests itself.

## Both

- **URLs carry no user values**: no search term, email, free text or
  user-chosen URL in a path segment or query string (security §2). Use an
  opaque id or a handoff id, and pass the value in a POST body or state.
- Every page has a heading (`h1`), a document title, and works at 390px
  wide (a11y-audit, verify-in-browser).
- Each new source has its `.md` and test; a page test renders it with
  `react-dom/server` with its data layer mocked.
- Run the typecheck, ESLint, tests and the docs check; open the route in a
  browser (`verify-in-browser`) and report the files created and the URL.
