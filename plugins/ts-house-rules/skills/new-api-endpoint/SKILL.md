---
name: new-api-endpoint
description: Add an API endpoint with a zod contract end to end, matching the project's existing auth gate, route wrapper and response envelope where it has them. By default, Next App Router — contract in lib/shared/api/<area>.ts, route handler in app/api/<area>/<name>/route.ts (auth first, body safeParse, fixed error codes, ApiResponse envelope), client method on <Area>ApiService (the api-client kit) in lib/client/api/<area>.ts returning an AsyncResult that never rejects, and tests; Vite + React — contract in src/client/contracts/ beside the client in src/client/api/. Values in POST bodies, never query strings; upstream text never relayed. Use when the user asks to add or change an API route, endpoint, server call, API client method or request/response schema. If the project has its own skill for the same task, use that one instead.
argument-hint: "<area> <name> [GET|POST|PUT|PATCH|DELETE]"
---

# New API endpoint

Follow the project's `.agents/rules/` (core, security, stack layer), which
win over this skill. Without them, read `house-core.md`, `house-security.md` and
`house-next.md` or `house-vite.md` from `../../rules/` from this skill's folder.

**Project rules first.** The project's own rules (every file
not named `house-*` in `.agents/rules/` or `.claude/rules/`, and its
`AGENTS.md` or `CLAUDE.md`) win over every `house-*.md` file and
over this skill where they disagree, including a narrower scope or a
named exception. Read them before the house files; follow them, and
never report the difference as a violation.

**Usage:** `new-api-endpoint <area> <name> [method]`, for example
`new-api-endpoint notes create POST`.

## 0. Look before writing

- Detect the stack (`next.config.*` → Next; `vite.config.*` → Vite; a
  workspace with a server package → library).
- **Find the project's own auth and access pattern first, and use exactly
  that.** Its rules may name it (for example "every route calls
  `SessionService.require()`, then `ProjectAccessService.require(projectId,
userId, minRole)`"), and existing routes and server actions show it.
  The names in this skill (`RouteAuth`, `ApiResponse`, `BaseApiService`)
  are examples: replace them with the project's own. Never create
  `RouteAuth` or any second auth path beside an existing session, auth or
  access service; if the pattern the rules name does not exist yet, stop
  and ask instead of inventing a weaker one.
- **Match the existing route shape.** Read one or two existing endpoints
  end to end (the newest, or the one the project's rules point at) and
  write the new one the same way. If handlers go through a wrapper (for
  example a function that runs auth first, hands the handler the session
  and the parsed body, and turns a returned `Result` into the response),
  the new route goes through that wrapper and returns what it expects:
  no hand-written auth call, body parsing or `Response` beside it. The
  response envelope, status codes and error codes are the project's;
  never a second envelope or wrapper. Where existing routes differ from
  each other, ask which one is the pattern.
- Find the existing plumbing and reuse it as is: the result type
  (`Result`/`SchemaResult`, by default `lib/shared/result.ts`), the
  response envelope (`ApiResponse`, `lib/server/api-response.ts`), route
  auth (`RouteAuth`, `lib/server/route-auth.ts`), the base client
  (`BaseApiService`, `lib/client/api/base.ts` or `src/client/api/base.ts`)
  and the existing `<area>` contract and service, wherever the project
  keeps them.
- Only when a piece is missing, create it (see Plumbing) and tell the user.
  `Result` and the client side come from the ts-house-rules kits; ask
  before installing them.
- Choose the method: anything carrying a user value is `POST` (or `PUT`,
  `PATCH`, `DELETE` with a body). `GET` only for requests with no
  user-supplied value, or opaque non-sensitive ids (security §2).

## 1. Contract

Where the project's contracts already live; by default, Next:
`lib/shared/api/<area>.ts`, Vite: `src/client/contracts/<area>.ts`,
workspace with a server package: the shared contracts package.

```ts
import { z } from "zod"

export class NotesContract {
  static readonly CREATE_INPUT = z
    .object({ title: z.string().trim().min(1).max(200), body: z.string().max(10000) })
    .strict()

  static readonly NOTE = z.object({ id: z.string(), title: z.string(), createdAt: z.string() })

  static readonly ERROR_CODES = [
    "invalid_request",
    "unauthorized",
    "not_found",
    "unavailable",
  ] as const

  static readonly ERROR = z.object({ code: z.enum(NotesContract.ERROR_CODES) })

  static readonly MESSAGES: Record<NotesErrorCode, string> = {
    invalid_request: "Check the form and try again.",
    unauthorized: "Please sign in again.",
    not_found: "That note no longer exists.",
    unavailable: "Please try again later.",
  }

  static readonly DEFAULT_ERROR: NotesError = { code: "unavailable" }
}

export type CreateNoteInput = z.infer<typeof NotesContract.CREATE_INPUT>
export type Note = z.infer<typeof NotesContract.NOTE>
export type NotesErrorCode = (typeof NotesContract.ERROR_CODES)[number]
export type NotesError = z.infer<typeof NotesContract.ERROR>
```

- Inputs are `.strict()` (unknown keys refused) with bounds on every
  string, number and array.
- Errors are a closed set of codes. The **client** turns a code into text
  with `MESSAGES`; a server-sent sentence is never displayed.

## 2. Route handler (Next)

`app/api/<area>/<name>/route.ts`. The exported method functions are the
framework's module-scope exception; everything else lives in classes. The
code below is the house default, for a project whose routes have no shape
of their own yet. In a project with a route wrapper, keep the same order
and guarantees but express them the wrapper's way.

```ts
import type { NextRequest } from "next/server"
import { ApiResponse } from "@/lib/server/api-response"
import { RouteAuth } from "@/lib/server/route-auth"
import { NotesStore } from "@/lib/server/notes-store"
import { NotesContract } from "@/lib/shared/api/notes"

export async function POST(req: NextRequest) {
  const auth = await RouteAuth.requireUser()
  if (auth.isError()) return auth.unwrapError()
  const input = NotesContract.CREATE_INPUT.safeParse(await req.json().catch(() => null))
  if (!input.success) return ApiResponse.error({ code: "invalid_request" }, 400)
  const created = await NotesStore.create(auth.unwrap().id, input.data)
  if (created.isError()) return ApiResponse.error({ code: "unavailable" }, 503)
  return ApiResponse.ok(NotesContract.NOTE.parse(created.unwrap()))
}
```

Order: session, parse, access, act, answer. A missing, `null` or wrong-typed
body is a 400, never a 500. Set server-owned fields (owner id, tenant, role)
from the session, never from the body.

**Access to the resource.** A route that reads or changes something that
already exists (a note, a project, a document, a team) checks, on the
server and before acting, that the signed-in user may do this to that
resource: through the project's access service with the role the action
needs, or with the owner or member condition inside the query itself
(`where id = ? and owner_id = ?`), never by loading the row and checking
afterwards. An id from the path or body is a claim, not proof. Answer
another user's resource the same way as a missing one (or as the
project's rules say), so ids cannot be probed.

**Calling an upstream service** (in a `lib/server/<service>.ts` class):
send with a timeout, parse the JSON with a schema of the fields you use,
map recognised failure codes to your own codes, and fall back to
`unavailable`. Never return `res.text()`, an upstream `message`, an
exception message or a non-JSON body (a gateway's HTML error page); log
details on the server only (security §1).

## 3. Client

Beside the project's existing API clients, in their shape; by default,
Next: `lib/client/api/<area>.ts`, Vite: `src/client/api/<area>.ts`.

```ts
import { ApiReader } from "@/lib/client/api/api-reader"
import { BaseApiService } from "@/lib/client/api/base"
import { NotesContract, type CreateNoteInput } from "@/lib/shared/api/notes"

export class NotesApiService extends BaseApiService {
  create(input: CreateNoteInput) {
    return this.send(
      { method: "POST", url: "/api/notes/create", body: input },
      ApiReader.envelope(NotesContract.NOTE, NotesContract.ERROR),
    )
  }
}
```

A method describes the call (`ApiRequest`: method, url, a body for every
user value, never a query string) and how to read the answer
(`ApiReader.envelope`, `json`, `text` or `binary`). It returns an
`AsyncResult<Note, ApiFailure<NotesError>>` and never throws or rejects. An
error is an `ApiFailure`: `rejected` (with the parsed `detail`, here the
error code), `invalid`, `timeout`, `network`, `aborted` or `unexpected`;
the caller picks the words:

```ts
const created = await notesApi.create(input)
created.match({
  ok: (note) => show(note),
  error: (failure) =>
    toast(
      NotesContract.MESSAGES[
        failure.kind === "rejected" ? (failure.detail?.code ?? "unavailable") : "unavailable"
      ],
    ),
})
```

`this.envelope(request, NotesContract.NOTE)` is the shortcut when the route
answers with fixed sentences instead of codes: its error is that sentence or
`ApiFailures.DEFAULT_MESSAGE`. The server's raw text never reaches the user
either way: an error body is read only through the call's error schema.

In Vite there is no route handler: the endpoint lives in another service,
which must do every auth and validation check itself (client code is never
a trust boundary). Write the contract to that service's documented
responses, and note in the contract's `.md` which service owns it.

## 4. Tests (colocated, invented data)

- **Contract**: accepts a valid input; refuses an unknown key, a wrong type,
  an over-long string and `null`.
- **Route** (mock auth and the store with `vi.mock`): 401 without a
  session; 400 for `null`, `[]`, a string and a wrong-typed body; 200 with
  the parsed shape; for an existing resource, another user's id (and a role
  below the one the action needs) is refused and nothing changes; extra fields from the store are not in the response;
  an upstream failure returning an HTML error page with a planted marker
  string answers the fixed code and the response body does not contain the
  marker.
- **Client** (`new NotesApiService(new FakeApiTransport(...))`, never the
  network): an ok envelope parses; an error envelope gives its code as
  `rejected`; garbage and an HTML error page give `invalid` or `rejected`
  without a detail; a timeout and a network failure give their kinds; the
  request carries the body and no query string.

## 5. Docs and checks

A sibling `.md` for each new source in the docs format (`docs-convention`),
with `## Security` stating auth, the body-only values and the fixed errors.
Run the project's gate scripts as `package.json` names them (tests,
typecheck, lint, and the docs check where it has one), then
`house-security-review` on the diff. Report the files created and the endpoint's
method, path, input, success shape and error codes.

## Plumbing (only if missing)

Only when the project has none of these under any name, and its rules name
no other pattern. Never beside an existing auth or access layer.

- **`Result`, `AsyncResult`, `SchemaResult`** and the whole client side
  (`BaseApiService`, `ApiReader`, `ApiFailure`, `ApiTransport`,
  `FetchApiTransport`, `FakeApiTransport` for tests) are the ts-house-rules
  kits. Install them instead of writing them, with the user's yes:
  `npx github:somnath886/ts-house-rules#<tag> install --with api-client`
  (add `--kits-dir <app or package>` in a workspace). By default they
  land in `lib/shared/result.ts` and `lib/client/api/` (Next),
  `src/shared/` and `src/client/api/` (Vite), or a package's `src/`
  (library), each with its `.md` and test, and later installs keep them up
  to date.
- `ApiResponse` (server): `ok(data, status = 200)` and `error(error, status)`
  returning the envelope as JSON; with the `result` kit it is
  `Response.json(Result.ok(data), { status })`, since a `Result` serializes
  to the envelope.
- `RouteAuth` (server): `requireUser()` returns a `Result` whose error is
  the ready 401 response (503 when the auth provider is unreachable).

The server pieces are classes in their layer with their `.md` and test.
