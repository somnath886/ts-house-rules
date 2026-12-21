---
name: write-tests
description: Write colocated vitest tests the house way — node environment, components rendered with react-dom/server (no jsdom), invented data only (192.0.2.x, *.example, +1555…), contract tests for zod schemas, route-handler tests with mocked auth, client tests with a stubbed HTTP layer, and a planted-value leak test for code generators, exporters and error paths. Use when the user asks to add, write or fix tests, raise coverage, or when a new source file needs its colocated test. Argument is a source path or directory. If the project has its own skill for the same task, use that one instead.
argument-hint: "<source-path | directory>"
---

# Write tests

Follow the project's `.agents/rules/` (core §5, security §7). Without them,
read `house-core.md` and `house-security.md` from `../../rules/` from this skill's folder.

**Project rules first.** The project's own rules (every file
not named `house-*` in `.agents/rules/` or `.claude/rules/`, and its
`AGENTS.md` or `CLAUDE.md`) win over every `house-*.md` file and
over this skill where they disagree, including a narrower scope or a
named exception. Read them before the house files; follow them, and
never report the difference as a violation.

**Usage:** `write-tests <source-path | directory>`

## Shape

- The test sits next to its source and takes its name: `price-format.ts` →
  `price-format.test.ts`; `UserCard.tsx` → `UserCard.test.tsx`. One kebab
  qualifier is allowed (`parser.edge-cases.test.ts`). Shared helpers and
  fixtures only go in `tests/`.
- Vitest in the `node` environment. No jsdom or happy-dom: components render
  with `react-dom/server`:

  ```tsx
  import { renderToStaticMarkup } from "react-dom/server"
  import { describe, expect, test } from "vitest"
  import { UserCard } from "./UserCard"

  describe("UserCard", () => {
    test("renders the name as text", () => {
      const html = renderToStaticMarkup(<UserCard name="Test User 1" />)
      expect(html).toContain("Test User 1")
      expect(html).toContain('type="button"')
    })
  })
  ```

  Interaction (clicks, focus, layout) is checked in a real browser with
  `verify-in-browser`, not simulated.

- No comments. Test names say the behaviour (`refuses a null body`).
- Deterministic: no network, no real clock (`vi.setSystemTime` relative to
  `Date.now()`), no real env (parse a placeholder object through the env
  schema), no order dependence.

## Invented data only

Documentation IPs (192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24),
`*.example` / `*.test` domains and emails (`user1@example.test`), `+1555…`
phones, "Test User N", obviously fake ids and tokens (`token-placeholder`).
Never copy a value from a real sample, a HAR, a log or production; read
those for shape only.

## What to cover by kind

- **Pure class**: each public method, its edge cases (empty, `null`,
  boundaries, unicode), and that it never throws when its doc says so.
- **zod contract**: accepts the valid shape; refuses unknown keys, wrong
  types, `null`, `[]`, over-long strings and out-of-range numbers.
- **Route handler**: `vi.mock` the auth and data layers. Unauthenticated →
  401; `null`, array, string and wrong-typed bodies → 400, never 500; happy
  path → the contract's shape and nothing more; upstream failure → the
  fixed code and status.
- **API client**: stub the HTTP layer; ok envelope → data; error envelope →
  its code; HTML body, network error, garbage → the default error; never
  throws.
- **Component**: renders with typical, empty and very long data
  (a 500-character unbroken string keeps `break-all`); links get
  `rel="noopener noreferrer"`; no `javascript:` href survives.

## The planted-value leak test

For anything that turns input into output another party sees (a code
generator, an exporter, a report, a log formatter, an error path that wraps
an upstream response): plant a unique marker string in every input field
that must **not** reach the output (`PLANTED-7f3a`), run it, and assert the
output does not contain the marker. For an upstream error path, the marker
goes in the upstream's HTML error page and error message.

```ts
test("an upstream error page never reaches the response", async () => {
  upstream.respondWith(502, "<html>PLANTED-7f3a internal-host</html>")
  const res = await POST(request({ title: "Test note" }))
  expect(res.status).toBe(503)
  expect(await res.text()).not.toContain("PLANTED-7f3a")
})
```

Where a value **should** pass through, assert it appears exactly where
expected and escaped.

## Run

Run the new tests, then the whole suite of the touched package or app, and
the typecheck. If a test fails, decide whether the test or the code is
wrong before changing either, and say which. Report the cases added per
file.
