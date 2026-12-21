# House Next.js (App Router) layer

**Project rules win.** This file is installed by ts-house-rules. The
project's own rules (every file not named `house-*` in `.agents/rules/` or
`.claude/rules/`, and its `AGENTS.md` or `CLAUDE.md`) override it wherever
they disagree: a stricter or looser rule, a narrower scope (for example no
comments only in some folders) or a named exception. Follow the project's
rule, never edit the project's files to match this one, and never report the
difference as a violation.

Adds to `house-core.md` for a Next.js App Router app. Next changes between
majors: before writing framework code, read the guide for the installed
version (`node_modules/next/dist/docs/` when present, else the docs for the
version in `package.json`) and heed deprecation notices.

## 1. Where things live

| Kind                                                    | Place                      |
| ------------------------------------------------------- | -------------------------- |
| Used by one route subtree only                          | `app/<route>/_components/` |
| Used only by the root layout or root page               | `app/_components/`         |
| A shared feature package (used by two or more routes)   | `components/<package>/`    |
| A generic primitive (button, dialog, input, tooltip, …) | `components/ui/`           |
| A React hook used across routes                         | `hooks/use-<name>.ts`      |
| Server-only code (DB, secrets, upstream clients, auth)  | `lib/server/`              |
| Browser-only code (API clients, storage, browser APIs)  | `lib/client/`              |
| Code for both (zod contracts, pure helpers, types)      | `lib/shared/`              |

- `lib/` has exactly three subdirectories: `server/`, `client/`, `shared/`
  (plus `lib/utils.ts` when the shadcn layer is present). Never put
  components in `lib/`.
- When the project depends on `server-only` (it is in `package.json`), a
  `lib/server/` module imports it so a client import fails the build.
  Leave it out of a module that also runs in plain Node (a script, a CLI, a
  config file or a test imports it without the bundler): there the import
  throws. When the project does not use the package, do what its existing
  server modules do and do not add it on your own. `lib/shared/` imports
  neither `server-only` nor browser globals.
- Nothing outside a route's directory imports its `_components`. When a
  second route needs one, move it to `components/<package>/`.
- `components/ui/` is for generic primitives only; feature composites, even
  widely used ones, get their own `components/<package>/`.
- Server components by default; `"use client"` only on the leaf that needs
  state, effects or browser APIs.

## 2. API endpoints

**The project's existing endpoints are the pattern.** When the project
already has route handlers, read one or two end to end and copy their
shape: the auth gate, the wrapper the handlers go through if there is one
(for example a function that runs auth first and turns a returned `Result`
into the response), the response envelope and status codes, the error
codes, and where its contracts and clients live. Never add a second auth
path, wrapper or envelope beside the project's own. The rest of this
section is the house default, for a project with no endpoints yet and for
any part an existing project does not have.

By default an endpoint is four parts (the `new-api-endpoint` skill
scaffolds them):

| Part                                                                                                                                                                    | File                                                                                                |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Contract: zod request, response and error schemas, inferred types                                                                                                       | `lib/shared/api/<area>.ts`                                                                          |
| Route handler: auth, body parse, action, answer                                                                                                                         | `app/api/<area>/<name>/route.ts`                                                                    |
| Client: `<Area>ApiService extends BaseApiService`, one method per endpoint                                                                                              | `lib/client/api/<area>.ts`                                                                          |
| Shared plumbing: `Result`/`SchemaResult` (the `result` kit), `ApiResponse` envelope, route auth, `BaseApiService` and its readers and transports (the `api-client` kit) | `lib/shared/result.ts`, `lib/server/api-response.ts`, `lib/server/route-auth.ts`, `lib/client/api/` |

- The route checks auth first (`RouteAuth.require…()` returns a `Result`
  whose error is the ready 401/403/503 response), then `safeParse`s the body
  with the contract (`req.json().catch(() => null)`; failure is a 400 with a
  fixed code), then acts, then answers `ApiResponse.ok(data)` or
  `ApiResponse.error({ code }, status)`, both the JSON envelope
  `{ isOk, isError, data | error }`. Error codes are a closed set in the
  contract; the client maps them to text.
- The client method describes the call and how to read the answer:
  `this.send({ method: "POST", url, body }, ApiReader.envelope(Data, ErrorCodes))`
  (or `ApiReader.json`, `text`, `binary` for other bodies). It returns an
  `AsyncResult` of the parsed data or an `ApiFailure` (`rejected` with the
  parsed error code, `invalid`, `timeout`, `network`, `aborted`,
  `unexpected`), never throws or rejects, and reads an error body only
  through the contract's error schema. `this.envelope(request, Data)` is the
  shortcut for routes that answer with fixed sentences. These come from the
  `result` and `api-client` kits
  (`npx github:somnath886/ts-house-rules#<tag> install --with api-client`).
- Values travel in POST bodies, never query strings (security §2); upstream
  text is never relayed (security §1).
- Server actions follow the same contract: parse the input with the schema,
  check auth inside the action, return a `Result`-shaped value.

## 3. Names a framework requires

These keep Next's names under `app/`: `page`, `layout`, `template`,
`loading`, `error`, `global-error`, `not-found`, `forbidden`,
`unauthorized`, `default`, `route`, `sitemap`, `robots`, `manifest`,
`icon`, `apple-icon`, `opengraph-image`, `twitter-image`. At the root:
`middleware.ts` or `proxy.ts` (whichever the installed version uses),
`instrumentation.ts`, `instrumentation-client.ts`, `next-env.d.ts`,
`next.config.*`.

## 4. Module scope Next requires

Allowed outside a class: the default export of a page, layout or other
route file; route handler exports (`GET`, `POST`, …); `metadata`,
`generateMetadata`, `generateStaticParams`, `viewport` and route segment
config (`dynamic`, `revalidate`, `runtime`, …); `next/font` loaders, which
must be called and assigned to a module-scope `const`; the `middleware`/
`proxy` function and its `config`.

## 5. Env

Env is read through the project's env modules: when the project already
has modules that parse `process.env`, add a variable there, in their
style. Only a project with none gets the house default: server env in
`lib/server/env.ts`, public env (`NEXT_PUBLIC_*`, inlined at build time) in
`lib/shared/public-env.ts`. Either way env is parsed with a schema at
startup (the `typed-env` skill) and `process.env` is never read elsewhere.
