# ts-house-rules

House rules for TypeScript + React projects, in three parts that work
together:

- **Rules, skills, agents and a hook for Claude Code** (`plugins/ts-house-rules`):
  rule files for `.claude/rules/`, skills that scaffold, audit and maintain
  code the house way, subagent definitions that route work to the right
  model, and a commit-hygiene hook. The installer
  (`packages/installer`) copies them into a project's `.claude/`.
- **`eslint-plugin-ts-house-rules`** (`packages/eslint-plugin-ts-house-rules`):
  the `house/*` ESLint rules (file naming, private folders, `lib/` layers,
  index files that only re-export, no comments, colocated tests), a preset
  per stack, `defineHouseConfig` for `house.config.mjs`, and the
  `house-repo-check` CLI that walks the whole repo against a baseline.
- **`@ts-house-rules/docs`** (`packages/docs`): the `house-docs` CLI.
  `house-docs check` keeps a sibling `.md` doc for every source in one
  format (the house format, or the `headings` profile), with a baseline
  that only shrinks; `house-docs build` renders the docs as a static site
  for an app or a monorepo.

All three are on npm at one version: the installer as `ts-house-rules`, and
the two check packages under their own names. `CHANGELOG.md` lists what
each release changes.

## Stacks

| Stack                | Detected by                                      | Rule layer         |
| -------------------- | ------------------------------------------------ | ------------------ |
| Next.js App Router   | `next` dependency, `next.config.*`               | `house-next.md`    |
| Vite + React         | `vite` dependency, `vite.config.*`               | `house-vite.md`    |
| shadcn/ui + Tailwind | `components.json`                                | `house-shadcn.md`  |
| Library / monorepo   | `pnpm-workspace.yaml`, `workspaces`, `packages/` | `house-library.md` |

Every project gets `house-core.md` (names, functions as class methods, component
size and purity, docs and tests, imports, moving files, commits) and
`house-security.md` (no relayed upstream text, no user values in query strings,
no fetching user URLs, server-side trust boundaries, server-only secrets,
data rendered as text, invented test data), and `house-agents.md` (which model
does which work, escalation, how to brief and verify subagents; it can be
skipped). The stack layers add where
code lives: in Next, zod contracts in `lib/shared/api/`, API clients in
`lib/client/api/`, route handlers in `app/api/`; in Vite, contracts beside
the clients in `src/client/contracts/`; with shadcn, `cn` in `lib/utils.ts`
and PascalCase primitives in `components/ui/`.

## Install into a project

The installer copies the rules, the skills, the agents and the commit-hygiene hook into
the project's own `.claude/` folder, so they are committed with the code and
load for everyone who clones it. Run it from the project root:

```sh
npx ts-house-rules@0.5.0 install
```

Needs Node 18 or later. The same installer runs straight from the
repository, without npm: `npx github:somnath886/ts-house-rules#v0.5.0 install`
(both unpack the same files), or from a clone:
`node /path/to/ts-house-rules/packages/installer/bin/ts-house-rules.mjs install`.

It detects the stacks (and asks you to confirm them), then writes:

| Path in the project                | What                                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------ |
| `.claude/rules/house-<name>.md`    | `house-core.md`, `house-security.md`, `house-agents.md` and one file per stack |
| `.claude/skills/<name>/`           | every skill below                                                              |
| `.claude/agents/<name>.md`         | the four agents below                                                          |
| `.claude/hooks/commit-hygiene.mjs` | the hook script                                                                |
| `.claude/settings.json`            | the hook entry, merged in; every other setting is kept                         |
| `.claude/ts-house-rules.json`      | the version, the stacks and a hash of every file it wrote                      |

The `house-` prefix keeps the shipped rules apart from the project's own: a
project's `conventions.md` or `security.md` is never touched, and where they
disagree the project's file wins.

**Updating** is the same command, with the new version. The manifest tells
the installer which files it wrote, so a file you have not touched is
updated without a question, a file it no longer ships is removed, and only
a file you changed (or one that was there before the first install) is a
conflict. For each conflict it asks: overwrite, skip, show the diff,
overwrite all, skip all, or quit (nothing is written until every conflict
has an answer). A file you overwrite is first copied to
`.claude/ts-house-rules-backup/`; a backup is never overwritten (a second,
different copy gets a numeric suffix, `SKILL.md.1`), so delete that folder
when you no longer need it. A file you skip is remembered and not asked
about again until the shipped version changes. Every shipped skill defers
to a project skill for the same task (a project `new-lib-file` over
`new-module`, a project `verify` over `verify-in-browser`), so keeping your
own skills is safe.

**Leaving things out.** `--skip <names>` leaves out skills (by folder name),
agents (by file name without `.md`, such as `opus-engineer`), stack rule
layers (`house-next`, `house-vite`, `house-shadcn`, `house-library`) and
the delegation rule `house-agents`; the list is remembered in the manifest and printed on
every run. A shipped file you delete after an install is treated the same
way: it is recorded as declined and not written again. `--restore <names>`
(or `--restore all`) brings skipped and declined files back.
`house-core.md` and `house-security.md` cannot be skipped and are always
written, and so is the hook script while the hook is registered.

| Flag                | Effect                                                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------ |
| `--dry-run`         | list what would change and write nothing                                                         |
| `--stacks <list>`   | `next`, `vite`, `shadcn`, `library`, comma-separated; remembered                                 |
| `--keep`            | skip every conflict without asking                                                               |
| `--overwrite`       | overwrite every conflict without asking, after a backup copy                                     |
| `--skip <names>`    | leave out skills, agents, stack layers and `house-agents`; remembered                            |
| `--restore <names>` | take names off the skip list and write declined files again; `all` restores everything           |
| `--apply-ignores`   | add the `.gitignore` and `.prettierignore` lines the installer otherwise only prints (see below) |
| `--no-hook`         | do not register the commit-hygiene hook (removes it if present)                                  |
| `--hook`            | register the hook again after `--no-hook` or a removal by hand                                   |
| `--dir <project>`   | install into another folder (a project root: `package.json` or `.git`)                           |
| `--with <kits>`     | also copy opt-in source kits: `result`, `api-client` (or `none`)                                 |
| `--kits-dir <dir>`  | the app or package the kits go to; required in a workspace                                       |

**Ignore files.** After a real install, when git ignores installed files or
ESLint or Prettier would process `.claude/`, the last line of output is a
one-line `warning:` and the lines to add are printed above it.
`--apply-ignores` writes the `.gitignore` negation lines (replacing a rule
of that file that excludes the whole `.claude` folder with `/.claude/*`)
and the `.claude/` line in `.prettierignore`, and changes nothing when run
again. It never edits an ESLint config: add `.claude/**` to its ignores by
hand.

### Uninstall

```sh
npx ts-house-rules@0.5.0 uninstall --dry-run
npx ts-house-rules@0.5.0 uninstall
```

Deletes the files the manifest lists that you have not changed, removes
the hook from `.claude/settings.json` (deleting that file only when the
installer created it and nothing else is in it), and deletes the manifest.
It reports and leaves the files you changed and your own files at shipped
paths. It does not touch kit files (your code imports them), the backup
folder, the ignore lines, or anything `/setup` added (the packages,
`house.config.mjs`, the ESLint config and the scripts): remove those by
hand.

### Optional kits

Source files a project owns once copied, opt-in with `--with`. Later installs
update an untouched copy, report one you changed as a conflict (backed up
before an overwrite), and never delete one, since your code imports it.

| Kit          | What                                                                                                                                                                                                                                            |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `result`     | `Result`, `AsyncResult`, `SchemaResult`: ok-or-error values with pattern matching, chaining, an async form, and parsing of the `{ isOk, isError, data \| error }` envelope. Needs `zod`.                                                        |
| `api-client` | `BaseApiService`, `ApiReader` (envelope, JSON, text, binary), `ApiFailure`, `ApiTransport` with `FetchApiTransport` (no dependencies), `AxiosApiTransport` (only when the project uses axios) and `FakeApiTransport` for tests. Needs `result`. |

Where they go:

| Project                  | `result`                                                                       | `api-client`      |
| ------------------------ | ------------------------------------------------------------------------------ | ----------------- |
| Next (server and client) | `lib/shared/result.ts`                                                         | `lib/client/api/` |
| Vite (client only)       | `src/shared/result.ts`                                                         | `src/client/api/` |
| Library                  | `src/result.ts`                                                                | `src/api/`        |
| Workspace (monorepo)     | `--kits-dir apps/web` or `--kits-dir packages/core`, then that folder's layout |

Every file comes with its `.md` and colocated test; the api files import
`result` through the project's alias (`@/lib/shared/result`,
`@/shared/result`) or relatively in a library. The source lives in
`packages/kits/src`.

Without a terminal (CI, or Claude running it), a conflict stops the install
unless `--keep` or `--overwrite` is given. Always name a version
(`ts-house-rules@0.5.0`, or `github:somnath886/ts-house-rules#<tag or commit>`).

Then start a new Claude Code session and run `/setup`. It reads the
project's own conventions into a `house.config.mjs`, installs the two check
packages from npm at exact versions, and dry-runs ESLint, the repo check
and the docs check before enabling anything: you decide rule by rule, a
project's own docs checker stays in place, and every gate that passed
before setup must still pass after it.

### As a Claude Code plugin

The same skills and agents also install as a plugin
(`/plugin marketplace add somnath886/ts-house-rules`, then
`/plugin install ts-house-rules@ts-house-rules-market`), invoked as
`/ts-house-rules:<name>`. Plugins cannot ship always-on rules, and a plugin
lives in each user's own Claude config rather than in the repository, so
the installer is the recommended way. Use one or the other: with both, every
skill is listed twice.

## Skills

Invoke as `/<name>` (`/ts-house-rules:<name>` from the plugin); Claude also
picks them up on its own when a request matches (except `setup`).

| Skill                   | What it does                                                                                               |
| ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| `setup`                 | Maps the project's conventions to `house.config.mjs`, installs the checks, dry-runs them, enables by rule. |
| `docs-convention`       | Writes, rewrites or audits a source's sibling `.md` in the project's docs format, by default the house's.  |
| `lint-conventions`      | Runs the checks and reads for what they miss; reports every convention violation in a table.               |
| `new-component`         | Scaffolds a React component in the right place with its `.md` and a `react-dom/server` test.               |
| `new-module`            | Creates a non-component file in the right layer as a class with static methods, with doc and test.         |
| `split-component`       | Splits a component over 300 lines into a directory of parts, `utils.ts` and a re-export `index.ts`.        |
| `break-all-text`        | Audits and fixes dynamic text that does not wrap, including clipped content in print/export views.         |
| `new-api-endpoint`      | Adds an endpoint end to end: zod contract, route handler, `ApiService` client method, tests.               |
| `typed-env`             | Adds or audits zod-typed env (the project's env modules first), server/client split, no client secrets.    |
| `new-shadcn-component`  | Runs the shadcn CLI, renames the files to PascalCase, fixes imports, checks tokens, adds doc and test.     |
| `new-route`             | Adds a Next App Router route (page, layout, loading, error, `_components`) or a Vite router entry.         |
| `write-tests`           | Writes colocated node-environment Vitest tests with invented data, contract and leak tests.                |
| `a11y-audit`            | Audits keyboard, focus, names, roles, 390px overflow and token contrast, in code and in a browser.         |
| `verify-in-browser`     | Drives the dev server with playwright-core: console errors and screenshots at four widths, light and dark. |
| `house-security-review` | Reviews a diff against the security rules, pre-existing issues in touched files included.                  |
| `move-file`             | Moves or renames a file with its `.md`, tests and snapshots, and updates every reference.                  |
| `dependency-upgrade`    | Upgrades packages after checking peers, prefers maintained replacements to overrides, reruns gates.        |

## Agents and model routing

`house-agents.md` routes work by its risk, and the agents give each route
a fixed model, so a subagent started by name always runs on the model its
work needs:

| Agent            | Model  | For                                                                                           |
| ---------------- | ------ | --------------------------------------------------------------------------------------------- |
| `haiku-lookup`   | Haiku  | Read-only lookups, file inventories, log and CI triage. Never edits.                          |
| `sonnet-writer`  | Sonnet | Boilerplate, `.md` docs, fixtures and tests from a given case list. Never fixes product code. |
| `opus-engineer`  | Opus   | Plans, features, UI, bug fixes, refactors, integration, upgrades, gates and reviews.          |
| `fable-engineer` | Fable  | Security, crypto, auth, sync and migration work and reviews; final review of a risky diff.    |

The rule also covers escalation (two failed attempts move up a tier; a
critical path always gets a Fable review), what a brief must say, parallel
work, verification and handoffs. Skip it or any agent with `--skip`
(`house-agents`, `opus-engineer`, …). For agent tools other than Claude
Code, copy `.claude/rules/house-agents.md` to `AGENTS.md` at the repository
root. Agent definitions load when a session starts, and a settings
variable that forces one model on workflow subagents overrides them there.

## Commit-hygiene hook

On every Bash command Claude runs, the PreToolUse hook:

- refuses a blanket `git add` or `git stage`: `-A`, `--all`, `-u` or
  `--update` without a named path, `.`, `..`, a bare glob (`*`, `"*"`,
  `./*`) or any path that resolves to the working directory or above it,
  asking for named paths instead (a scoped glob such as `src/*.ts`,
  `git add -u src` and a dry run with `-n` are fine);
- on `git commit`, reads the staged list (`git diff --cached --name-only`,
  plus tracked changes for `commit -a` and for `commit <paths>`) and
  refuses when a file looks like a secret (`.env*` except `.env.example`
  and friends, `*.pem`, `*.key`, `credentials*.json`, SSH private keys, an
  `.npmrc` holding a token) or matches a real-data glob, naming every file;
- on `git add <paths> … git commit` in one command, checks what the add
  names (a file by its name, also one the command makes with `touch`, a
  redirect, `tee` or `git mv`; a folder or pattern as git lists it) and
  asks for two calls when it cannot know what the add stages: a path from
  a shell expansion, `xargs`, `--pathspec-from-file`, or a folder after
  another program has run;
- refuses a command whose git program or subcommand comes from a shell
  expansion (`$G add …`, `git $SUB …`, `… | xargs git`), asking for the
  git command to be written literally;
- finds these wherever they sit in the command: in a subshell, a brace
  group, a loop or a function (the body is checked where the function is
  called, with its arguments), in a substitution, in `bash -c` / `sh -c` /
  `zsh -c` / `eval` / `trap`, in a script a shell reads from a heredoc, a
  here-string or a pipe, after `env`, `time`, `sudo`, `xargs`, `find -exec`
  and other programs that run a command, behind a shell or git alias, a
  git hook or `git config` value the command sets, and behind a quoted
  program name (`g"i"t`);
- reads a script file the command runs (`sh x.sh`, `./x.sh`,
  `python3 x.py`), also one the same command writes first, and the code
  given to an interpreter (`python -c`, `node -e`, `perl -e`, `ruby -e` and
  others), and checks the git commands it finds there as string or list
  literals;
- refuses a command that holds a `git add` or `git commit` as data (in a
  variable, an argument or a function) and also runs something the hook
  cannot read (a program named by an expansion, a missing script, a script
  from an unknown pipe), and a script that is decoded only when the command
  runs (`… | base64 -d | sh`);
- refuses rather than guesses when a command is nested too deeply or takes
  too long to read, or when the hook fails on a command that mentions git;
- lets everything else through.

It reads the command's text and does not run a shell, so it stops mistakes
and shortcuts, not someone set on getting around it. It does not see a git
command that inline code decodes or builds at run time, tools with their
own language or configuration (a `Makefile`, a package script, script files
for tools such as `expect`) and remote commands (`ssh`); a command given
inline to `fish -c`, `expect -c` or `tmux send-keys` is read. It does not see other ways to
stage followed by a commit in the same command (`git apply --cached`,
`git stash pop`), `git stash` itself, or `--git-dir`, `--work-tree` and
`GIT_DIR`. A lone `git add` of named paths is always allowed; the commit
that follows in a later call is checked against what is staged. A commit
whose repository comes from a shell expansion (`cd "$DIR" && git commit`)
is refused, since the hook cannot tell which repository is meant; `$PWD`
and `"$(git rev-parse --show-toplevel)"` are understood. It needs Node 18
or later on the `PATH`; on an older Node it says so on every Bash command
and checks nothing. The refusals with what to do instead, and the full list
of what still passes, are in
`plugins/ts-house-rules/scripts/commit-hygiene.md` in the repository.

The data globs default to `mocks/**` and `**/*.har`; set your own in
`house.config.mjs`:

```js
export default defineHouseConfig({
  commitHygiene: { blocked: ["mocks/**", "**/*.har", "exports/**"] },
})
```

The hook reads that file as text (the list must be string literals) and
never runs it.

## Packages

```sh
pnpm add -D --save-exact eslint-plugin-ts-house-rules@0.5.0 @ts-house-rules/docs@0.5.0
```

| Package                        | Peers                                                            | Tested on                                             |
| ------------------------------ | ---------------------------------------------------------------- | ----------------------------------------------------- |
| `eslint-plugin-ts-house-rules` | `eslint` `^9.39.0 \|\| ^10.0.0`; optional `typescript-eslint` ^8 | ESLint 9.39.5 and 10.16.0, TypeScript 5.9.3 and 6.0.3 |
| `@ts-house-rules/docs`         | `typescript` `>=5.9.3 <6.1.0`, `typescript-eslint` `^8.69.0`     | TypeScript 5.9.3 and 6.0.3                            |

TypeScript 7 is not supported. Run the bins through a `package.json` script
or the package manager's exec (`pnpm exec house-repo-check`,
`pnpm exec house-docs check`), never `npx <bin>`: the bin names are not
package names. See each package's README for its rules, options and
baseline workflow:

- `packages/eslint-plugin-ts-house-rules/README.md`
- `packages/docs/README.md`
- `packages/installer/README.md`

`CHANGELOG.md` lists every release; `RELEASING.md` is how one is published.

## License

MIT
