---
name: house-security-review
description: Review a diff against the house security rules — upstream responses relayed verbatim, user values or URLs in GET query strings, fetches of user-supplied URLs, missing server-side auth or body validation, secrets reaching client code or public env, dangerouslySetInnerHTML and unsafe links, real data in fixtures or commits — including the pre-existing failure modes of every file the diff touches. Use when the user asks for a security review or check of a change, branch or PR, or before merging work on routes, API clients, env, auth or rendering of external data. Argument is a git range, PR branch or path; default is the branch diff. If the project has its own security review skill or security rules with their own checklist, use those first.
argument-hint: "[git-range | path]"
---

# Security review

Review against the project's own security rules (for example
`security.md` in `.agents/rules/` or `.claude/rules/`) first, then the project's
`.agents/rules/house-security.md` (without one,
`../../rules/house-security.md` from this skill's folder). Report findings; fix only
if asked.

**Project rules first.** The project's own rules (every file
not named `house-*` in `.agents/rules/` or `.claude/rules/`, and its
`AGENTS.md` or `CLAUDE.md`) win over every `house-*.md` file and
over this skill where they disagree, including a narrower scope or a
named exception. Read them before the house files; follow them, and
never report the difference as a violation.

**Usage:** `house-security-review [range | path]`. Default: the current branch
against its merge base with the main branch, plus staged and unstaged
changes.

## Scope

1. List the changed files (`git diff --name-only <base>...HEAD`, plus
   `git diff --name-only` and `--cached`).
2. **Every touched file is in scope whole**, not only its changed lines
   (security §8). A leak that predates the diff is still reported, marked
   "pre-existing".
3. Follow the data: for a changed route, read its contract, the server
   classes it calls and the client that calls it.
4. Learn the project's route shape before judging one: its auth gate, the
   wrapper its handlers go through if there is one (for example a function
   that runs auth first and turns a returned `Result` into the response)
   and its response envelope. Read the wrapper itself once. A check the
   wrapper does for every route (auth, body parsing, the catch-all error
   answer) is done; a route that bypasses the wrapper, or a wrapper that
   skips a check, is the finding.

## Checks

| #   | Rule (house-security.md) | Look for                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | §1 upstream relayed      | `res.text()`, `await res.json()` returned without a schema, `error.message` / upstream `message` in a response or UI, `new Response(upstreamBody)`, catch blocks that return the caught error                                                                                                                                                                                                                                                                     |
| 2   | §2 values in URLs        | `?q=`, `searchParams.set`, template strings building GET URLs from user input, `router.push` with a value, `<img src>` with a user URL in its query                                                                                                                                                                                                                                                                                                               |
| 3   | §3 fetching user URLs    | `fetch(`/`axios` on a variable that came from input or third-party data; a fallback that passes a raw URL to another service; a user-owned endpoint call missing one of §3's exception conditions                                                                                                                                                                                                                                                                 |
| 4   | §4 trust boundaries      | a route without the project's auth gate first, in the handler or in the wrapper it goes through; a route on an existing resource without a server-side access check (owner, member or role) before it acts; a second auth path, route wrapper or response envelope beside the project's own; a body read without schema validation (`safeParse` or the wrapper's parse); `req.json()` without `.catch`; owner ids taken from the body; checks only in client code |
| 5   | §5 secrets               | secrets in `NEXT_PUBLIC_*`/`VITE_*`; server env imported into client code; tokens in logs, URLs or storage; `.env*` staged                                                                                                                                                                                                                                                                                                                                        |
| 6   | §6 rendering             | `dangerouslySetInnerHTML`, `innerHTML`, `href` from data without an http(s) check, `target="_blank"` without `rel="noopener noreferrer"`, SVG from data, unescaped string-built markup                                                                                                                                                                                                                                                                            |
| 7   | §7 data                  | real-looking emails, phones, IPs, names or tokens in fixtures, tests, snapshots or docs; sample folders staged                                                                                                                                                                                                                                                                                                                                                    |
| 8   | errors                   | 500s on malformed input, stack traces in responses, status codes that leak existence (404 vs 403 on another user's object)                                                                                                                                                                                                                                                                                                                                        |
| 9   | project rules            | every rule in the project's own security rules: the auth and access calls it names for each route, its own data and rendering rules. An exception those rules record (an approved fetch, an accepted residual) is not a finding                                                                                                                                                                                                                                   |

Use grep to find candidates (`grep -rn "dangerouslySetInnerHTML\|\.text()\|searchParams\|NEXT_PUBLIC_\|VITE_\|fetch(" <files>`),
then read each one: report only what you confirmed by reading.

## Verify

Where a finding is testable, say how to prove it (a request with a `null`
body, a planted marker in a mocked upstream error page, a build grep for a
secret's name). If the project has tests for the area, run them.

## Report

| #   | File:line | Rule | Finding | Severity | New or pre-existing |
| --- | --------- | ---- | ------- | -------- | ------------------- |

Severity: critical (exploitable now: secret exposed, auth missing, data
leak), high, medium, low. End with the counts, what was reviewed, and what
was out of reach (a backend not in this repo, infrastructure). Say so
plainly when nothing was found.
