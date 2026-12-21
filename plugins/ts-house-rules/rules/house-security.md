# House security rules

**Project rules win.** This file is installed by ts-house-rules. The
project's own rules (every file not named `house-*` in `.agents/rules/` or
`.claude/rules/`, and its `AGENTS.md` or `CLAUDE.md`) override it wherever
they disagree: a stricter or looser rule, a narrower scope (for example no
comments only in some folders) or a named exception. Follow the project's
rule, never edit the project's files to match this one, and never report the
difference as a violation.

Hard rules for every file in this repo, unless a project rule above says
otherwise. Each one exists because its failure
has happened somewhere before. Follow them when writing code and when
reviewing it (the `house-security-review` skill).

## 1. Never relay an upstream response verbatim

Parse every upstream response (a third-party API, an internal service, a
proxied fetch) into known shapes with zod and re-emit only the fields you
recognise. Anything else becomes a fixed error code with a fixed message.
Upstream text (an `error` or `message` string, an exception's `message`, a
gateway's HTML error page, a stack trace) is never shown to the user and
never returned by a route.

Why: when a proxied service is down, the "response" comes from the
infrastructure in front of it: a load balancer's or tunnel's 502 page with
internal hostnames, versions and timestamps. A pass-through ships that to
the browser. A service's failure modes speak with its transport's voice;
trust the service, never its transport.

Pattern: the route parses the upstream body with a schema, maps recognised
failure codes to a fixed status and message, and falls back to a generic
502 (or 503 when the service is unavailable). Log the upstream detail on
the server if needed, never in the response.

## 2. No user value or URL in a GET query string

A value the user typed or chose (a search term, an email, an id from their
data, a URL) travels in a POST body, never a query string, even same-origin.
URLs are written to access logs, browser history, the disk cache and
`Referer` headers.

- An `<img src>` or link can only GET. Do not "fix" that by putting the
  value in the query: POST it and display the bytes from a `blob:` URL.
- A link that opens a new view for a value carries a short-lived handoff id
  (the server or session storage maps it to the value), never the value.
- Opaque, non-sensitive ids (a page number, a public slug) may stay in the
  URL.
- A project may allow more (for example a public `?q=` search page) by
  recording that decision, and what may appear in the URL, in its own rules.

## 3. Never fetch a user-supplied URL from the browser or the server

Code never calls `fetch`/`axios` on a URL that came from the user or from
third-party data. Such URLs render as links or `<img>` only. When the
product needs the bytes, one dedicated service fetches them behind an SSRF
guard (http(s) only, private and link-local addresses refused at connect
time, redirects re-checked per hop, a size cap, content sniffed by magic
bytes, never SVG). Do not add a second fetcher, a client-side sniffer or a
fallback that hands the raw URL to another backend when the guarded path
fails: a fallback there is a bypass, not resilience.

**Exception: an endpoint the user owns and configured.** An app may call a
service URL the user entered as their own setting (for example a
bring-your-own AI endpoint called from the browser) when all of these hold:
the URL is a setting the user saved on purpose, not a value found in data;
it is checked to be http(s) and has no userinfo (`user:pass@`); the request
sends only what that feature needs, with `credentials: "omit"` and
`referrerPolicy: "no-referrer"`; its response is parsed into known shapes
like any upstream (rule 1); and the project's own rules name the feature.
URLs that arrive in third-party data (links, images, profile URLs) never
qualify.

## 4. Trust boundaries are server-side

- Client code is never a trust boundary. Every auth, ownership, credit and
  validation check exists on the server; the client copy is UX only.
- Every route handler checks auth first, then parses its body with the
  contract's schema (`safeParse`; a missing, `null` or wrong-typed body is a
  400, never a 500), then acts.
- A route that reads or changes an existing resource also checks, on the
  server and before acting, that the caller may do this to that resource
  (owner, member or role), through the project's access service or inside
  the query. An id from the path or body is a claim, not proof. There is
  one auth path: never add a second one beside the project's own.
- Strip unknown keys before forwarding a body anywhere; set
  server-controlled fields (tenant, tag, role) on the server.
- Status codes are part of the contract: keep 403 for "refused for content
  or permission" when the client treats it as final.

## 5. Secrets stay on the server

- Secrets come from typed server env (the `typed-env` skill) and are read
  only in server code. Anything with a public prefix (`NEXT_PUBLIC_`,
  `VITE_`) is shipped to every browser: never a secret.
- A Vite or other client-only app has no secrets at all; a token it needs
  comes from the user's session at runtime.
- Never log, cache or store a token, and never put one in a URL.
- `.env*` files (except `.env.example`) are gitignored and never committed.

## 6. Render data as text

- No raw HTML: `dangerouslySetInnerHTML`, `innerHTML`/`outerHTML`
  assignments, `insertAdjacentHTML` and `document.write` are banned (the
  `house/no-raw-html` rule, in every preset, enforces it where the project
  has the house ESLint rules). Data renders through React as
  text; code and JSON render as text in `<pre>`. The shadcn preset exempts
  `components/ui/**`, whose generated primitives (the chart's `<style>`)
  inject static CSS built from config, never data. Any other use needs a
  `## Suppressions` entry with its reason, and never carries data.
- Links to data are http(s) only, with `rel="noopener noreferrer"` and
  `target="_blank"` when they leave the app; a `javascript:` or `data:` URL
  is refused, not rendered. Images from data are http(s) only, with
  `referrerPolicy="no-referrer"`, never SVG.
- Markup built as a string for an export or a print view escapes every
  value.

## 7. Invented data only

Fixtures, tests, snapshots, docs examples and screenshots use invented
data: documentation IPs (192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24),
`*.example` / `*.test` domains, `+1555…` phone numbers, "Test User N". Real
samples (`mocks/`, HAR captures, exports, customer files) are read for
shape and counts only; reduce them to types or synthetic data before
anything is committed. A code generator or exporter has a planted-value
test proving no input value reaches its output unless it should (the
`write-tests` skill).

## 8. Reviews do not scope away "pre-existing"

When a change touches a file, that file's existing failure modes are in
scope. A leak that predates the diff is still a leak; flag it.
