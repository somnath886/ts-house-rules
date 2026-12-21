# Changelog

Every part of this repository shares one version: the installer and the plugin
(`ts-house-rules`), `eslint-plugin-ts-house-rules` and `@ts-house-rules/docs`.
Each entry lists the changes a project sees, changed defaults first.

## 1.0.0

The rules and skills now work with any coding agent, not only Claude Code, and the package no longer
says how to run your agents. A new commit check replaces the withdrawn commit-hygiene hook.

### Changed defaults and behaviour (read before updating)

- **Everything is installed into `.agents/` instead of `.claude/`.** Codex, GitHub Copilot and
  Gemini CLI read skills there. Claude Code does not, so the installer puts a relative link
  to each skill and rule in `.claude/` (a copy where the system refuses links).
- **Updating moves an existing install.** The same `install` command moves the installed files from
  `.claude/` to `.agents/`, keeps your edits, and carries over the stacks, the skip list, the
  declined files and the kits. Your own files in `.claude/` stay. Run it with `--dry-run` first,
  then commit both folders.
- **The ignore lines change with it.** ESLint and Prettier need to ignore `.agents/`; the installer
  prints the lines, and `--apply-ignores` writes them. The `.claude/` lines can stay.
- **Nothing writes to `CLAUDE.md` or `AGENTS.md`.** The installer never did; the `setup` and
  `project-docs` skills had the agent add a line and now give you the line instead. Agents other
  than Claude Code need one to load the rules: "Before changing code, read every file in
  .agents/rules/ and follow it."
- **`commitHygiene` in the house config is read again**, by the new `house-commit-check` only. An
  unknown key or a value that is not a list of globs is an error there.
- **The shelved commit-hygiene hook is deleted from the repository.** It read shell commands before
  Claude Code ran them, and reviews kept finding commands it misread. Installing over 0.3 to 0.6.0
  still removes it from a project.

### Added

- **`house-commit-check`** in `eslint-plugin-ts-house-rules`: refuses a commit whose staged files
  look like secrets or match `commitHygiene.blocked`. A project runs it from its own git pre-commit
  hook, so it works with any coding agent, and with `--all` in CI. It reads what git is about to
  commit, not the command that staged it. When it cannot check, it fails and the commit stops.
  Nothing installs it by default; the `setup` skill offers it.
- **`commitHygiene.allowed`**: globs of files the check should let through.
- The names it refuses now include `*.p12`, `*.pfx`, `.netrc` and `.git-credentials`.
- **`setup` handles a project on TypeScript 7**, which `typescript-eslint` 8 and `house-docs` do not
  run on. It offers to install 6.0 beside it, so `tsc` stays on 7 and the checks run, to move to 6.0,
  or to take the rules and skills without the checks.

### Rules

- `house-core.md` section 7: never commit with `--no-verify`, and ask before adding to
  `commitHygiene.allowed`.

### Removed

- **The `haiku-lookup`, `sonnet-writer` and `engineer` agents, and the `house-agents.md` rule** that
  fixed which model does which work and how to delegate. Projects and workflows change, so that is
  yours to define. An update deletes the copies you have not changed and leaves the ones you have;
  to keep an unchanged one, copy it to another name first. `--skip` no longer accepts these names.

## 0.7.0

A skill that keeps a project's context in the repository, so an assistant's plans, handoffs and
memory can be deleted without losing it, and a security fix in the installer: update before
running it in a repository you do not trust. The check packages change only their version.

### Security

- **The installer wrote through symlinks a repository could commit.** With
  `.claude/ts-house-rules.json` as a symlink, an install replaced the file it pointed to with the
  manifest. With `.claude` itself as one, every file was installed where it pointed, the user's own
  `~/.claude` included, and `uninstall` removed files there. With `--apply-ignores`, a symlinked
  `.gitignore` or `.prettierignore` had its target edited. All are now refused before anything is
  written, in dry runs too.
- **`--dir` followed a symlink in the repository.** `--dir apps/web` installed into (or uninstalled
  from) whatever folder a committed `apps/web` link pointed to. Refused now; the message gives the
  real path.
- **Showing a diff at a conflict could run a program from the repository.** Git read the config of
  a repository planted in an ordinary subfolder. The diff now runs outside the project, with
  external diff programs off.

### Changed defaults and behaviour (read before updating)

- **A project whose `.claude` folder or manifest is a symlink on purpose** now gets an error from
  `install` and `uninstall`. Run the installer in the project the folder belongs to
  (`--dir <project>`), or replace the link. The same goes for a `--dir` below the working folder
  that passes a symlink: pass the real path.
- The diff at a conflict no longer uses an external diff program from your own git config.

### Added

- **The `project-docs` skill.** It writes and updates `docs/project/` (overview, architecture,
  development, status, milestones, decisions, releases, lessons) from the code, git history,
  existing docs and the working files under `.claude` and `~/.claude`, and checks each claim
  against the code. It ends with a table of working files that are safe to delete, to trim, to
  keep or to ask about, and touches only the entries the user picks. `project-docs check` audits the docs
  and writes nothing. Rerunning the installer adds it; `--skip project-docs` leaves it out.

## 0.6.2

One engineer agent instead of two. Routing critical-path work to Fable by default cost too much
for everyday use, so Opus now does all real code work and Fable is the user's call. The check
packages change only their version.

### Changed defaults and behaviour (read before updating)

- **`opus-engineer` and `fable-engineer` are replaced by `engineer`** (`model: opus`). It covers
  both scopes: features, fixes, refactors, gates and reviews, and the critical paths (security,
  crypto, auth, access control, payments, sync, production migrations, adversarial reviews).
- **Fable only when the user asks.** `house-agents.md` now says the main agent starts
  `engineer` with `model: "fable"` only when the user asks for it in the session, for that task
  alone, and never picks Fable on its own. A critical-path diff still gets an independent
  review, by a fresh `engineer` that did not build it; past two failed Opus attempts the agent
  asks the user whether to use Fable.
- **Upgrading removes the old agents.** Rerunning the installer deletes
  `.claude/agents/opus-engineer.md` and `.claude/agents/fable-engineer.md` when they are
  unchanged since the install, and installs `engineer.md`. A copy changed in the project is left
  in place and reported (`left (yours, no longer shipped)`). A `--skip opus-engineer` or
  `--skip fable-engineer` remembered in the manifest no longer matches anything; skip `engineer`
  to leave the new agent out.

### Fixed

- The `setup` skill said `--hook` is refused; since 0.6.1 it is ignored with a warning.

## 0.6.1

The commit-hygiene hook is shelved: three reviews found commands that commit a blocked file
without being refused, git failures and timeouts that let a commit through, and a way for a
repository to make the hook run a program. Fixing it is postponed, so this release stops
shipping it. The check packages change only their version.

### Changed defaults and behaviour (read before updating)

- **The installer no longer installs the hook.** A fresh install copies no
  `.claude/hooks/commit-hygiene.mjs`, writes nothing to `.claude/settings.json` and records
  `hook: false` in the manifest.
- **Upgrading removes it.** Rerunning the installer over a 0.3–0.6 install deletes
  `.claude/hooks/commit-hygiene.mjs` when it is unchanged since the install (with `.claude/hooks/`
  when that leaves it empty), drops it from the manifest, and removes the hook entry from
  `.claude/settings.json`: only a `PreToolUse` command hook whose command is exactly the one the
  installer registered (`node "$CLAUDE_PROJECT_DIR/.claude/hooks/commit-hygiene.mjs"`), plus a
  group, `PreToolUse` list or `hooks` object that this removal empties. Every other hook and
  setting is kept, as are the file's indent and line endings. A `settings.json` the installer
  created and that held only the hook is deleted. This runs once, on the upgrade: the manifest
  then says `hook: false`, so a hook the project registers again later, or its own copy of the
  script on a first install, is never touched. A hook script changed in the project is left in
  place and reported (`left (yours, no longer shipped)`), as is one the project kept as its own.
  A command that only mentions the script, a hook in `settings.local.json`, and a `settings.json`
  that does not parse or is a symlink are named, never edited. The output says in one line that
  the hook was removed and why. `uninstall` still removes the hook file and entry of an older
  install, and leaves `settings.json` alone for a 0.6.1 one.
- **`--hook` prints a warning and is ignored**, and **`--no-hook` is accepted and does nothing**,
  so scripts that pass either keep working and still remove an old hook. `--restore commit-hygiene` is now an unknown name.
- **The plugin no longer registers the hook**: `hooks/hooks.json` is gone, so plugin users stop
  running it after they update the plugin.
- **The hook script is no longer published** in the `ts-house-rules` package. It stays in the
  repository (`plugins/ts-house-rules/scripts/`) with its doc and tests for later work.
- **Rules and skills:** `house-core.md` section 7 keeps its commit rules (stage by name, review
  the staged diff) but no longer says a hook enforces them. The `setup` skill no longer offers the
  hook or writes `commitHygiene` into a new `house.config.mjs`, and says the hook is shelved;
  `typed-env` no longer cites it. The house config's `commitHygiene.blocked` key is still
  accepted, and is unused until the hook returns.

## 0.6.0

Two additive options; no default changes and nothing a project must do. The installer, the
plugin and the kits change only their version.

- **`eslint-plugin-ts-house-rules`: `suppressionPrefix` takes a list.** It still takes one string
  (default `"house/"`, unchanged); it now also takes a list of prefixes, so a project can put
  its own rule namespace under the same suppression lock as `house/*`
  (`suppressionPrefix: ["house/", "extra/"]`). A rule is locked when its name starts with any of
  them; `suppressible` names rules from any of the prefixes, as before by full name. `[]` locks
  nothing (and a bare `eslint-disable` outside the comment roots is then not reported); `""`,
  alone or in a list, locks every rule, as a lone `""` did. A list given in the house config or
  in rule options replaces the one before it, like a string. Anything but a string or a list of
  strings is now refused by `defineHouseConfig`, the rule options and the rules' option schema
  (it used to be accepted unchecked). The `locked` and `bare` messages of `house/no-comments`
  name every matching namespace (`house/*, extra/*`); their message data key is now
  `namespaces` (was `prefix`), the text is unchanged for a single prefix.
- **`@ts-house-rules/docs`: `docs.orphanDirs`.** A list of root-relative folders (default `[]`)
  where the `headings` format reports `orphan` too: a `.md`, at any depth below one of them,
  whose base name matches no source beside it. Same rule id, message and baseline entry as in
  the `house` format; guides and the `standalone` names are never reported, and a doc beside
  only a test is an orphan, as in the `house` format. With the default, the `headings` format
  reports no orphans, as before; the `house` format ignores the key.

## 0.5.0

The first release on npm. Before it, the two check packages were at 0.2.0 and were installed as
git dependencies; there is no 0.3 or 0.4 of either.

### Changed defaults and behaviour (read before updating)

- **`eslint-plugin-ts-house-rules`: `skipDirs` replaces.** A `skipDirs` list in the house config
  or in a rule's options now replaces the built-in names (`node_modules`, `dist`, `build`,
  `coverage`, `__snapshots__`, plus `.next` and `out` with the `next` preset) instead of being
  added to them. A config that sets `skipDirs` must restate the defaults it still wants.
- **`eslint-plugin-ts-house-rules`: `house/no-raw-html` can be suppressed.** A
  `house/no-raw-html` directive listed under `## Suppressions` in the sibling doc is honoured by
  default (`suppressible: ["house/no-raw-html"]`). Set `suppressible: []` to lock every
  `house/*` rule as before.
- **`eslint-plugin-ts-house-rules`: comments are baselined as a count per file**
  (`comment <path> x<count>`), so moving a comment is no longer one new and one fixed entry.
  A line-keyed baseline is still read, and the next `house-repo-check --update-baseline`
  rewrites it.
- **`eslint-plugin-ts-house-rules`: peer range** `eslint: ^9.39.0 || ^10.0.0` (was `^10.0.0`).
- **`@ts-house-rules/docs-check` is now `@ts-house-rules/docs`, and its bin `house-docs-check`
  is now `house-docs check`.** The package holds the docs check and the docs site, under one bin
  with two subcommands (`house-docs check`, `house-docs build`). There is no alias: replace
  `house-docs-check` with `house-docs check` in scripts, hooks and CI, and the dependency
  `@ts-house-rules/docs-check` with `@ts-house-rules/docs`. The `docs` key of `house.config.mjs`
  is unchanged and the baseline file is read as before. The exported `DocsCheck` class is now
  `DocsFindings`; `DocsCli` is no longer a bin of its own.
- **`@ts-house-rules/docs`: peer ranges narrowed to what is tested**: `typescript`
  `>=5.9.3 <6.1.0` (was `>=5.0.0`, which also allowed TypeScript 7) and `typescript-eslint`
  `^8.69.0` (was `^8.0.0`).
- **Installer: a shipped file you delete stays deleted.** It is recorded as declined and not
  written again (it used to come back on the next install). `house-core.md` and
  `house-security.md` are always written, and so is the hook script while the hook is
  registered. `--restore <names>` brings a declined file back.
- **Installer: backups are never overwritten.** A second, different copy of an overwritten file
  goes to `.claude/ts-house-rules-backup/<path>.1` (then `.2`, …); no copy is made when the file
  already equals the shipped text.
- **Installer: Node 18 or later** (`engines.node` was `>=20.10`). On an older Node it says so
  and stops before reading or writing anything.
- **Commit-hygiene hook: more is refused, and two forms are now allowed.**
  - `git stage` is treated as `git add`.
  - `-u` and `--update` without a named path are refused, like `-A` and `--all`.
  - `..`, a bare glob (`*`, `"*"`, `./*`, `'**/*'`), `"$PWD"`, `~+` and any path that resolves
    to the working directory or above it are refused, like `.`.
  - Commands are found inside `( … )`, `{ …; }`, a function body (`f() { …; }`,
    `function f { …; }`), `bash -c` (also `bash -c -- …`), `sh -c`, `zsh -c`, `eval` and
    `trap '…'`, after `env`, `time`, `sudo`, `command` and assignments, inside `if`, `for` and
    `while`, and in a command substitution wherever it sits (`$( … )`, backticks, `<( … )`,
    inside `${…}`, `$(( … ))` and the body of a heredoc whose delimiter is not quoted).
  - A script a shell reads from the command is scanned: `bash`, `sh`, `zsh`, `dash` or `ksh`
    fed by a heredoc, a here-string or a piped `echo`, `printf` or `cat <<EOF` (also with `-s`
    or `/dev/stdin`), `source /dev/stdin`, `. <(echo …)`, and a `-c` or `eval` string that is
    one `$(echo …)` or `$(printf …)`.
  - The program name and its flags are read with their quotes and escapes removed: `g"i"t`,
    `g''it`, `g\it`, `$'\x67it'` and `git add $'\x2dA'` are `git` and `-A`.
  - New refusal, "write the git command literally": a program that comes from a shell
    expansion with arguments that read like `git add`, `git stage` or `git commit` (`$G add
-A`, `$(echo git) commit`; also `$PM add some-package` in a command that mentions git), a git
    subcommand that comes from an expansion (`git $SUB`, `git "$@"`, `git $FLAGS status`), and
    `… | xargs git` with no subcommand.
  - `git add <paths> && git commit` in one command: named files are checked by name (a file
    the same command makes with `touch`, a redirect, `tee` or `git mv` included), folders
    and patterns are listed by git, and the command is refused with "stage and commit in two
    calls" when the hook cannot know what the add stages (a path from a shell expansion,
    `xargs`, `--pathspec-from-file`, an interactive add with no path, a folder after another
    program has run, a new file made by any other program, another repository).
  - `git mv <file> <new name> && git commit` and `git update-index <paths> && git commit`
    check the new name and the paths like an add.
  - `git commit <paths>` checks the tracked changes under those paths.
  - `cd "$DIR" && git commit` and `git -C "$DIR" commit` are refused: the repository must be a
    literal path (`$PWD` and `"$(git rev-parse --show-toplevel)"` are resolved by the hook).
  - Now allowed: a dry run (`git add -n -A`, `git add --dry-run .`), which stages nothing;
    0.4.0 refused it. The last of `-n`, `--dry-run` and `--no-dry-run` wins, so
    `git add -n --no-dry-run -A` is refused.
  - Now allowed: `-A` and `--all` with a named path (`git add -A src`), which stage what
    `git add src` stages; 0.4.0 refused them. `-u <path>` and `--update <path>` stay allowed
    (0.4.0 did not look at `-u`), and in a chain with a commit they are checked for the
    tracked changes under the path.
  - The hook needs Node 18 or later; on an older Node it says so and checks nothing.
- **Commit-hygiene hook: hardened after a red-team replay of about 4,500 commands.** It now
  closes the bypass classes found: scripts written and run in one command, shell-syntax gaps,
  variable, function, loop and `trap` flow, git `config`, alias and hook tricks
  (`core.hooksPath`, `.git/hooks/*`, `help.autocorrect`, `PATH`), carrier programs (`xargs`,
  `find -exec`, `parallel`, `env`, `sudo`, `npx`, …) and git commands inside inline code
  (python, node, perl, ruby, php, lua, awk and others). It also refuses a command that holds a
  git add or commit as data while running something it cannot read, and a script decoded from
  `base64 -d`, `xxd -r`, `rev` and the like.
  - It fails closed: nesting deeper than 200, more than 20,000 steps, more than 20 seconds of
    work, and an unexpected error in a command that mentions git all refuse the command.
  - Fewer false refusals: template env files (`.env.example`, `.env.d.ts`), an `.npmrc` with
    an empty or `${VAR}` token, prose strings in inline code (`print("git add -A")`), and
    `xargs git add -u`.
  - It reads script files and `.npmrc` from disk (regular, size-capped files only) and runs only
    read-only git plumbing (`diff-files`, not `git diff`). The documented limits in
    `commit-hygiene.md` list what it still does not catch.
- **Package versions follow the repository's.** Both check packages go from 0.2.0 to 0.5.0, and
  `housePlugin.meta.version` says the same.
- **`pnpm check` in this repository now runs the typecheck.**

### Installing

- `eslint-plugin-ts-house-rules` and `@ts-house-rules/docs` are published on npm:
  `pnpm add -D --save-exact eslint-plugin-ts-house-rules @ts-house-rules/docs`. The
  git-dependency form (`github:…&path:/packages/…`) is no longer needed.
- The installer is published as `ts-house-rules`: `npx ts-house-rules@0.5.0 install`.
  `npx github:somnath886/ts-house-rules install` still works and unpacks the same files.
- Both tarballs of the check packages hold sources, their `.md` docs, the README and the
  licence; no tests and no configs.

### `eslint-plugin-ts-house-rules`

- ESLint 9.39 is supported beside ESLint 10, and TypeScript 6.0 beside 5.9 (the plugin never
  imports `typescript`; typescript-eslint 8.75 parses TypeScript 6).
- `commentRoots`: a separate scope for `house/no-comments` and the repo check's comment scan;
  default `roots`.
- `orphanTests`: `"free"` (default, as before), `"listed"` (only `naming.qualifiers` are
  stripped from a test's name) or `"exact"` (a test needs a source with its exact base name).
- Rule options are checked like the house config: an unknown `orphanTests` value or an unknown
  name in `naming.replace` in a rule's options is an ESLint configuration error.
- The `house/*` suppression lock holds in every root, also where `commentRoots` is narrower.
  Only plain comments follow `commentRoots`: a directive that would silence a house rule
  outside it (a locked name, no rule name at all, or `house/no-raw-html` without its
  `## Suppressions` entry) is reported by `house/no-comments` and by the repo check.
- The repo check lists the comment lines of a file in line order. A count-keyed comment
  baseline cannot see one comment removed and another added in the same file; that is
  documented as the accepted cost of counting.
- `naming.replace` names the naming lists (`reserved`, `dirPatterns`, `qualifiers`,
  `generated`) a config replaces instead of extends. A `naming.reserved` entry takes `at`
  (files directly in those folders; `"."` is the root), and `under` and `at` accept a list.
- `HousePresets.NEXT_FILES` and `NEXT_DIRS` are exported beside `NEXT_STEMS`, and
  `HouseBaseline` is exported from the package entry.
- With `suppressible: []`, the `house/no-raw-html` message points at a per-file ESLint config
  override instead of a suppression that `house/no-comments` would refuse.

### `@ts-house-rules/docs`

- TypeScript 6.0 is supported. The house format's checks and the baseline format are unchanged.
- `house-docs build` renders the docs as a static site (one page per doc, a page per folder, a
  home page and a report page) for an app (one tree) or a monorepo (`docs.site.packages`). The
  renderers (`react`, `react-dom`, `react-markdown`, `remark-gfm`, `shiki`) are regular
  dependencies. The site is exported from `@ts-house-rules/docs/site`.
- The report page lists the same findings as `house-docs check --all`: both come from one engine
  (`DocsFindings.run`).
- `docs.format` selects the doc format: `"house"` (default) or `"headings"`, which checks only
  that every source has a doc, every export a ``## `Name` `` heading, every public method a
  backticked mention, and that no heading is stale (no format rules, no orphan or
  duplicate-name findings).
- `docs.site` configures the site (`name`, `out`, `sourceBase`, `packages`, `linkRoots`,
  `requiredDirs`, `coverageNote`, `checkCommand`, `tones`); every key is validated and an error
  names the key.
- The check and the site skip the site's output folder (`docs.site.out`, and any folder holding
  the `.docs-site` marker the build writes), so a built site is never checked or rendered.
- `docs.next.pageExtensions` (with `docs.routes.under`) turns on the Next guard: a `next.config`
  whose `pageExtensions` serve Markdown makes a doc in a route folder a page. The guard reports a
  missing or unreadable `next.config` as a finding, never baselined, and `house-docs check`
  prints whether the guard is on and what it read.

### Installer

- `--skip <names>` leaves out skills (by folder name) and stack rule layers (`house-next`,
  `house-vite`, `house-shadcn`, `house-library`); the list is remembered and printed on every
  run. `--restore <names>` (or `--restore all`) undoes it.
- `--apply-ignores` adds the `.gitignore` negation lines for the installed files (replacing a
  rule of that file that excludes the whole `.claude` folder with `/.claude/*`) and the
  `.claude/` line in `.prettierignore`. It never edits an ESLint config.
- `uninstall` (with `--dry-run`) deletes the files the manifest lists that you have not changed,
  removes the hook entry, and deletes the manifest. Changed files, kit files, backups and the
  ignore lines stay, and it says so.
- After a real install, when installed files are gitignored or ESLint or Prettier would process
  `.claude/`, the last line of output is a one-line `warning:`.
- The manifest gains `settingsCreated`, `skip` and `declined`.
- Installs the agent definitions into `.claude/agents/` and the `house-agents.md` rule; both
  can be left out with `--skip` (by agent name, or `house-agents`).

### Skills and rules

- New rule `house-agents.md` and four agents (`haiku-lookup`, `sonnet-writer`,
  `opus-engineer`, `fable-engineer`), each pinned to its model. The rule routes work by risk
  (Haiku for lookups; Sonnet for boilerplate, docs and tests; Opus for planning and building;
  Fable for security, crypto, sync and critical reviews), and covers escalation, briefs,
  parallel work, verification and handoffs. The plugin ships the agents too.
- `setup` is rewritten: it maps the project's own conventions into `house.config.mjs`, installs
  the packages from npm at exact versions after checking their source and peers, wires ESLint
  with `HousePlugin.configure(house)`, dry-runs every check and decides rule by rule before
  enabling anything, leaves the project's own docs checker in place, and reruns every gate that
  passed before it started.
- `typed-env`, `docs-convention`, `new-api-endpoint` and `house-security-review` start from what
  the project already has (its env modules, docs format, route wrapper and response envelope)
  and use the house layout only by default.
- `house-next.md`: `server-only` is conditional, and an existing route shape and env module
  come first. `house-shadcn.md`: the token-only colour rule applies to new and touched lines.
  `house-core.md`: the checks apply where the project has installed them, the gates are the
  project's own scripts, the commit rule lists every refused form, and `house/*` rules are
  suppressed only where the config lists them as `suppressible`.
- Corrected claims that no package enforced: a `jsx-a11y` preset (`a11y-audit`), a package
  boundaries table (`house-library.md`, `lint-conventions`) and styling rules
  (`house-core.md`).

### This repository

- `.github/workflows/ci.yml`: `pnpm check` on Node 22 and 24, the plugin and docs suites
  on ESLint 9.39.5 and 10 with TypeScript 5.9.3 and 6.0.3, and a cold install of the packed
  tarballs.
- `packages/release` (private): the version, pack and cold-install checks. `RELEASING.md` has
  the publish steps.
- The root package is no longer `private`: it is the published installer, limited by its
  `files` list.

## 0.4.0

- Opt-in source kits (`result`, `api-client`), copied by `install --with <kits>`.

Earlier versions are in the git history.
