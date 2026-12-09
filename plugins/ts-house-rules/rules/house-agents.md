# House rules for agents: delegating and handling work

**Project rules win.** This file is installed by ts-house-rules. The
project's own rules (every `.claude/rules/*.md` not named `house-*`, and
`CLAUDE.md`) override it wherever they disagree. Follow the project's rule
and never edit the project's files to match this one.

How the main agent and every subagent it starts plan, delegate, verify and
report work. The agent definitions this rule routes to (`haiku-lookup`,
`sonnet-writer`, `engineer`) are installed beside it in `.claude/agents/`.

**Project specifics come from the project.** The gate commands are the
scripts `package.json` names; the critical paths are the ones the project's
rules or `house-security.md` name (auth, sessions, crypto, payments, access
control, sync, API routes, migrations, env and secret loading, the request
proxy or middleware). When the project names neither, treat those folders as
critical.

## 1. Model routing

Pick the cheapest model that does the task WELL. Routing goes by the risk of
the work, not by its size.

| Model                        | Use it for                                                                                                                                                                                                                                                                                                                                                                                 | Never use it for                                                                        |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| **Haiku** (`haiku-lookup`)   | "Where is X used" lookups, file inventories, log and CI-output triage, summarizing a long file                                                                                                                                                                                                                                                                                             | Writing code or tests; any judgement                                                    |
| **Sonnet** (`sonnet-writer`) | Boilerplate and scaffolds; sibling `.md` docs and doc rewrites; tests written from a given case list; fixtures with invented data; e2e specs from a flow description; mass mechanical edits after a script has made the risky part deterministic                                                                                                                                           | Product logic, bug fixes, reviews, gates, deciding what a test asserts in critical code |
| **Opus** (`engineer`)        | Plans and contracts; features; UI; refactors that change behaviour; bug fixes; integration across modules; dependency upgrades; performance work; test strategy; verification gates and conformance reviews; and the critical paths: crypto, auth, sessions, access control, payments, sync and concurrency, production data migrations, adversarial reviews, final review of a risky diff | Docs, boilerplate and routine tests in bulk                                             |

**Fable is the user's call.** The `engineer` agent runs on Opus. It runs on
Fable only when the user asks for it in the session ("use Fable for this
review"): the main agent then starts `engineer` with `model: "fable"`, for
that task alone. Never pick Fable on your own judgement; when a task seems to
need it (a critical-path design, a bug that survived two Opus attempts), say
so and let the user decide.

Effort: `low` for Haiku and mechanical Sonnet work, `high` for building and
review, and the highest tier only for critical-path reviews and stuck
debugging.

## 2. Escalation and hand-offs between models

- **Up after two misses.** A task that fails verification twice at one tier
  moves up one tier, with both failed attempts in the brief. Above Opus, ask
  the user whether to run it on Fable.
- **Critical paths always get an independent review.** A diff that touches a
  critical path gets a review by a fresh `engineer` that did not build it
  before it counts as done (on Fable when the user asks).
- **A test writer never fixes product code.** When a Sonnet-written test
  exposes a bug, the failing test stays as it is. The report names the test,
  the failure and the suspected file, and the fix goes to `engineer`.
- **Strong models design critical tests.** For critical code, `engineer`
  writes the case list: inputs, expected results, the property asserted.
  Sonnet implements it, and the strong model checks that the tests assert
  what the list says.
- **Down for bulk.** `engineer` does not write docs or test boilerplate in
  bulk. They hand those to Sonnet with an exact spec.
- **Reviewers are independent.** A reviewer gets the code and the spec, never
  the builder's conclusion: a fresh agent, never the builder resumed. Ask it
  to refute, not to confirm.

## 3. Delegating: the brief

A subagent knows only its brief. Every brief states:

1. **The goal** and why it matters, in one or two sentences.
2. **The spec** to follow (file paths and sections) and the rules files, by
   path. A subagent may have been given the rules of the directory its
   session started in, not of the repository it works on.
3. **Scope:** the files or directories it owns and may edit; everything else
   is read-only. Anything it needs changed elsewhere goes in its report.
4. **Done criteria:** the exact commands that must pass, and the manual or
   browser check, if there is one.
5. **What has been ruled out already**, and known failures it should expect.
6. **Constraints:** no commits or pushes; no edits to `package.json` or
   lockfiles unless that is the task; no real secrets or real personal data;
   stop every server, container and browser it starts.
7. **The report format:** files changed, commands run with their results,
   deviations from the spec with reasons, open problems, and requests for
   others. It returns the report as text; the main agent saves it to a file.

A brief that cannot be written clearly means a task that is not understood
yet: plan it first (`engineer`).

## 4. Parallel work

- Parallelize only work that is independent. Give each agent disjoint files,
  or a git worktree when the edits could overlap.
- Pipeline rather than barrier: one item's next stage starts when its own
  previous stage finishes. Wait for every result only to dedupe or merge.
- Do not run several full suites, builds or e2e runs at once: timing-sensitive
  tests fail under the load. Run the final verification alone.
- A shared resource (dev port, database, browser profile) gets one owner, or a
  separate instance per agent.
- Another session may be working in the same checkout. Check `git status` and
  recent file times before editing; when someone else's work is in progress,
  use a worktree.

## 5. Verification

- Never accept a report's "all green": the main agent reruns the done
  commands itself before it reports done.
- UI changes are checked in a real browser (console errors, page errors,
  failed requests), not by typecheck alone (the `verify-in-browser` skill).
- A security or correctness claim is proven by a test that fails without the
  fix. Check that it does fail.
- Report results as they are: failures with their output, skipped steps by
  name. Never weaken, skip or retry-loop a test to make it pass.
- Pre-existing problems in files the diff touches are in scope for review.

## 6. Long tasks, limits and handoffs

- Work longer than one session keeps a handoff file in the plan directory:
  the state per track, the blockers, the decisions with their dates, and the
  next steps in order. Update it at every milestone and before a usage limit
  is likely.
- Save each agent's report to a file as soon as it finishes: a workflow run
  cannot be resumed from another session.
- Big phases (a multi-track build, an audit) may use a workflow; one-file
  fixes, doc tweaks and commits are done inline.
- When a limit stops work, record where it stopped and what is half-written:
  half-written files are unreviewed until someone reviews them.

## 7. Rules for every agent

- **Git:** no commit, push, merge, branch switch, stash or rebase unless the
  user asked. Before a commit, review the staged diff; never `git add -A`
  blindly.
- **Secrets:** never read, print or paste real secrets. Fixtures use invented
  data only (`*.example`, `192.0.2.x`, `+1555…`).
- **Permissions:** a refused command is a decision. Do not route around it
  with another flag, tool or agent: ask the user.
- **Dependencies:** exact versions, at least 7 days old. A new dependency
  needs a reason in the report; removing someone else's dependency needs
  their OK (the `dependency-upgrade` skill).
- **External effects:** deploys, production databases, messages and
  publishing need explicit approval for each action.
- **Processes:** stop every dev server, container, watcher and browser you
  started. Leave processes you did not start alone.

## 8. Enforcing the routing (Claude Code)

- The Agent tool takes `model: "haiku" | "sonnet" | "opus" | "fable"`
  directly, or a `subagent_type` from `.claude/agents/` whose `model:` sets
  it. A `model` passed with a `subagent_type` wins over the definition's:
  that is how `engineer` runs on Fable when the user asks.
- Agent definitions load at session start: one installed or edited during a
  session is not available until the next one.
- A settings variable that forces one model on workflow subagents (such as
  `CLAUDE_CODE_WORKFLOW_SUBAGENT_MODEL`) overrides the per-agent choice there.
  Leave it unset when workflows must route per agent.
- After changing any of these, check the routing once: start one agent per
  model and have each report the model ID from its system prompt.
- Claude Code loads `CLAUDE.md` and `.claude/rules/`, not `AGENTS.md`. For
  other agent tools, copy this file to `AGENTS.md` at the repository root.
