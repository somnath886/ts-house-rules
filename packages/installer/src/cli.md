# cli.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only; `bin/ts-house-rules.mjs` runs it, and so
does running this file directly, `isMain`). Installs the rules and skills into a
project's own `.agents/` folder, which most coding agents read, with links to them in `.claude/`
for Claude Code, so they live in the repository and load for everyone who clones it, and
uninstalls them again. It refuses a folder that is not a project root
(`projectProblem`) and a Node older than `InstallNode.MIN`.

```sh
npx github:somnath886/ts-house-rules install            # detect stacks, ask on conflicts
npx github:somnath886/ts-house-rules install --dry-run  # list what would change
npx github:somnath886/ts-house-rules install --stacks next,shadcn
npx github:somnath886/ts-house-rules install --keep     # keep every file changed here
npx github:somnath886/ts-house-rules install --overwrite
npx github:somnath886/ts-house-rules install --skip a11y-audit,house-shadcn
npx github:somnath886/ts-house-rules install --restore a11y-audit
npx github:somnath886/ts-house-rules install --apply-ignores
npx github:somnath886/ts-house-rules uninstall --dry-run
node ../ts-house-rules/packages/installer/bin/ts-house-rules.mjs install --dir ../my-app
```

## Leaving files out

- `--skip <names>` leaves out skills (by folder name) and stack rule layers (`house-next`,
  `house-vite`, `house-shadcn`, `house-library`), comma-separated. The names are added to the
  list the manifest remembers, so later installs leave them out too; every run prints the list
  as `skipped: …`. A skipped file an earlier install wrote is removed when it is unchanged and
  left when the project changed it. `house-core` and `house-security` cannot be skipped.
- A shipped file the project **deleted** after an install is taken as declined: the install does
  not write it again, records it in the manifest's `declined`, and reports it once (`declined
(deleted here)` per file, then a line naming what was left out). Later installs say nothing; a
  dry run lists the names as `declined: …`. The mandatory rules are always written again.
- `--restore <names>` brings names back: it takes them off the skip list and writes their
  declined files again. `--restore all` does it for everything.

## Upgrading an install from before 1.0.0

Older versions installed into `.claude/`. When that folder has a manifest and `.agents/` has none,
an install first moves the recorded files, and whatever the project added to a recorded skill's
folder, to `.agents/` ([install-migrate.md](install-migrate.md)); then it plans as for any update,
so an edited file is a conflict and an untouched one is updated. What is no longer shipped (the
agent definitions, `house-agents.md`, the old hook) is deleted from `.claude/` when unchanged and
left when the project changed it. The skip list, the declined files, the stacks and the kits carry
over, and the old manifest is deleted last. A dry run, a quit or a conflict without a terminal
moves nothing. `uninstall` also works on such an install, without upgrading it.

## Instruction files

The installer never writes `AGENTS.md`, `CLAUDE.md` or another agent's instruction file. Claude
Code loads the rules through the links; other agents need to be told to read them, so an install
prints a line to add until one of `INSTRUCTIONS` mentions `.agents/rules`.

## The shelved commit-hygiene hook

Up to 0.6.0 the installer copied `.claude/hooks/commit-hygiene.mjs` and registered it in
`settings.json`. The hook is shelved, so an install now copies and registers nothing, and over an
older install it takes the hook out:

- the script goes the way of any file no longer shipped (`InstallPlan.build`): deleted when its
  hash matches the manifest (`remove`, with `.claude/hooks/` when that leaves it empty), left and
  reported when the project changed it (`left (yours, no longer shipped)`); either way the
  manifest forgets it, also from `kept` and `declined`. A script the manifest does not list as
  installed (kept as the project's own, or never recorded) is left and reported as
  `left (yours)`;
- `settingsPlan` removes the installer's own entry (exactly the command it registered,
  `InstallSettings.remove`) and keeps every other hook and setting, with the file's indent and
  line endings; a `settings.json` the installer created that held only the hook is deleted. The
  settings file is written before any file of the plan is touched, so a write that fails changes
  nothing;
- this happens only while upgrading (`migrating`: a manifest with a version whose `hook` is not
  `false`). After the upgrade the manifest says `hook: false`, so a hook the project registers
  again, or its own copy of the script, is never touched, and a first install touches neither;
- a command that only mentions the script, `settings.local.json`, a symlinked `settings.json`
  and an unparsable one that names the script are reported (`by hand`, `refused (symlink)`,
  `not changed`), never edited;
- when the script or the entry was removed, one line says the hook was removed and why
  (`InstallSettings.SHELVED`); when something was only reported, `InstallSettings.SHELVED_LEFT`
  says to remove it by hand. A dry run prints the same lines;
- the manifest records `hook: false`; `--no-hook` is accepted and ignored; `--hook` prints a warning and the install goes on without it.

## Uninstall

`ts-house-rules uninstall` deletes every file the manifest lists whose hash still matches,
leaves and reports the ones the project changed (`left (changed here)`) and the project's own
files at shipped paths (`left (yours)`), removes an older install's hook from `settings.json`, deletes
`settings.json` only when the manifest says the installer created it and nothing else is in it,
deletes the manifest, removes the links in `.claude/`, and removes `.agents/` and `.claude/` when
they end up empty. It restores nothing from
`.agents/ts-house-rules-backup/` and says that the folder is there. Kit files stay: the
project's code imports them. `--dry-run` lists all of it and removes nothing. It takes only
`--dry-run`, `--dir` and `--help`.

## Ignores

After a real install that leaves installed files gitignored, or `.agents/` open to ESLint or
Prettier, the last line of output is a one-line `warning:` that repeats it. `--apply-ignores`
makes the changes the advice lists: the negation lines in the project's `.gitignore` (replacing
a rule of that file that excludes the whole folder with `/.agents/*` or `/.claude/*`) and the `.agents/` line
in `.prettierignore`. It never edits an ESLint config or an ignore file outside the project
root; those stay printed advice. It runs after every conflict has an answer, so a stopped
install changes no ignore file, and running it again changes nothing.

## `InstallCli`

The command line. Exit codes: `0` done (or `--help`, or a dry run), `1` an error, unresolved
conflicts without a terminal, or a quit, `2` bad arguments. Nothing is written before every
conflict has a choice.

```ts
class InstallCli {
  static NAME: "ts-house-rules"
  static USAGE: string
  static COMMANDS: string[]
  static UNINSTALL_FLAGS: string[]
  static RETIRED: ["--no-hook"]
  static HOOK_SHELVED: string
  static SOURCE: string
  static KITS_SOURCE: string
  static INSTRUCTIONS: string[]
  static POINTER: string[]
  static VALUES: Map<string, string>
  static SWITCHES: Map<string, string>
  static LABELS: Record<Action, string>
  static DIFF: string[]
  static SKIPPED_LABEL: string
  static parse(argv: string[]): Options
  static version(source: string): string
  static diff(agentsDir: string, entry: Entry, log: (line: string) => void): void
  static chooseStacks(options: Options, manifest: Manifest, root: string, io: Io): Promise<Stack[]>
  static migrating(previous: Manifest): boolean
  static settingsPlan(claudeDir: string, previous: Manifest): SettingsPlan
  static hookLeft(claudeDir: string, entries: Entry[], previous: Manifest): boolean
  static hookNotice(entries: Entry[], settings: SettingsPlan, strayHook: boolean): string | null
  static reportHook(
    entries: Entry[],
    settings: SettingsPlan,
    log: (line: string) => void,
    strayHook: boolean,
  ): void
  static display(entry: Entry): string
  static kitPlan(root: string, options: Options, previous: Manifest, sourceDir: string): KitPlan
  static reportKits(plan: KitPlan, log: (line: string) => void): void
  static applyKits(
    root: string,
    agentsDir: string,
    plan: KitPlan,
    choices: Map<string, "overwrite" | "skip">,
    manifest: Manifest,
  ): Done
  static skipPlan(
    options: Options,
    previous: Manifest,
    source: string,
  ): { skip: string[]; restored: string[] }
  static label(entry: Entry, skip?: string[]): string
  static isQuiet(entry: Entry): boolean
  static report(entries: Entry[], log: (line: string) => void, skip?: string[]): void
  static reportLinks(plan: LinkEntry[], log: (line: string) => void): void
  static pointer(root: string): string[]
  static gitignored(root: string, entries: Entry[], links: LinkEntry[]): Ignored[]
  static reportIgnored(ignored: Ignored[], log: (line: string) => void): void
  static reportTools(advice: string[], log: (line: string) => void): void
  static reportIgnorePlan(
    root: string,
    ignored: Ignored[],
    tools: ToolFindings,
    dryRun: boolean,
    log: (line: string) => void,
  ): void
  static ignoreEdits(
    root: string,
    ignored: Ignored[],
    tools: ToolFindings,
  ): { gitignore: boolean; prettier: boolean }
  static applyIgnores(
    root: string,
    ignored: Ignored[],
    edits: { gitignore: boolean; prettier: boolean },
  ): string[]
  static ignoreWarning(ignored: Ignored[], tools: ToolFindings, applied: boolean): string | null
  static install(options: Options, io: Io): Promise<0 | 1>
  static uninstall(options: Options, io: Io): 0
  static terminal(): Promise<{ ask: Ask | null; close: () => void }>
  static run(argv: string[], io?: Partial<Io>): Promise<0 | 1 | 2>
  static commitList(claude: boolean, kits: boolean): string
  static projectRoot(cwd: string, dir: string | null): string
  static projectProblem(root: string): string | null
  static isMain(url: string, entry: string | undefined): boolean
}
```

`Options` is `{ command, overwrite, keep, dryRun, applyIgnores, help, stacks, dir, source, with,
kitsDir, kitsSource, skip, restore }`, where `command` is `"install"` or `"uninstall"`.
`SettingsPlan` is `{ file, text, changed, remove, local, linked, leftover, error }`: the
`settings.json` path, its text with the hook's entry taken out, whether that differs, whether to
delete the file instead, whether `settings.local.json` names the hook, whether `settings.json` is
a symlink that names it (left alone), whether the text still names the script after the removal,
and why the file cannot be changed (`null` when it can, or when an unparsable file does not name
the hook). `ToolFindings` is `{ eslint: string | null; prettier: string | null }`, from
`InstallToolIgnores.findings`. `KitPlan` is `{ kits, kitsDir, layout, entries, manifest, options,
ignored, missing }`, from `kitPlan`. `Done` is from [install-plan.md](install-plan.md). `Io` is
`{ cwd, log, error, ask }`, where `ask` is `null` without a terminal. `Entry` and `Action` are
from [install-plan.md](install-plan.md), `LinkEntry` from [install-claude.md](install-claude.md),
`Manifest` from
[install-manifest.md](install-manifest.md), `Stack` from [install-stacks.md](install-stacks.md),
`Ignored` from [install-gitignore.md](install-gitignore.md); see also
[install-tool-ignores.md](install-tool-ignores.md), [install-skip.md](install-skip.md),
[install-uninstall.md](install-uninstall.md) and [install-node.md](install-node.md).

- `NAME`: the bin name.
- `USAGE`: the usage lines, one per command, printed for `--help` and on bad arguments.
- `COMMANDS`: `install` (the default) and `uninstall`.
- `UNINSTALL_FLAGS`: the only flags `uninstall` accepts.
- `RETIRED`: install flags that are still accepted and do nothing (`--no-hook`).
- `HOOK_SHELVED`: the warning `--hook` prints: the flag is ignored, because the hook is shelved and no longer installed.
- `SOURCE`: the plugin folder in this repository, `plugins/ts-house-rules`.
- `KITS_SOURCE`: the kits folder in this repository, `packages/kits/src`.
- `INSTRUCTIONS`: the instruction files checked for a mention of the rules: `AGENTS.md`,
  `CLAUDE.md` and `GEMINI.md`.
- `POINTER`: the lines printed when none of them has one.
- `VALUES`: the flags that take a value (`--stacks`, `--dir`, `--source`, `--with`,
  `--kits-dir`, `--kits-source`, `--skip`, `--restore`), each with its option key.
- `SWITCHES`: `--overwrite`, `--keep`, `--dry-run`, `--apply-ignores`, `--help` and `-h`, each
  with its option key.
- `LABELS`: the word printed before each path in the report (`refused (symlink)` for a blocked
  entry, `declined (deleted here)` for a declined one).
- `DIFF`: the git arguments `diff` runs with, external diff and text conversion programs off.
- `SKIPPED_LABEL`: the label of a file the project changed whose name is now skipped.
- `parse(argv)`: the options; a leading `install` is optional, and `uninstall` selects the
  other command.
  - `argv`: the arguments after the script.
  - Throws `USAGE` on an unknown flag, a flag without its value, `--overwrite` with `--keep`, or
    a flag `uninstall` does not accept. `--hook` sets `hookFlag`, which makes `install` print
    `HOOK_SHELVED` and go on.
- `version(source)`: the plugin version from `.claude-plugin/plugin.json`.
  - `source`: the plugin folder.
- `diff(agentsDir, entry, log)`: shows `git diff --no-index` between the project's file and the
  shipped one.
  - `agentsDir`: the project's `.agents` folder; an entry's own `base` wins.
  - `entry`: a conflict.
  - `log`: prints the note when git is missing.
- `chooseStacks(options, manifest, root, io)`: `--stacks` if given, else the stacks of the last
  install, else the detected stacks, confirmed in a terminal.
  - `options`: from `parse`.
  - `manifest`: the previous install's manifest.
  - `root`: the project root.
  - `io`: its `ask` confirms the detected stacks.
- `migrating(previous)`: whether this install upgrades one that registered the hook: the manifest
  has a version and its `hook` is not `false`.
  - `previous`: the previous install's manifest.
- `settingsPlan(claudeDir, previous)`: the `SettingsPlan` that takes an older install's hook out
  of `settings.json` (`InstallSettings.remove`); `remove` is set when the manifest says the
  installer created the file and nothing else is left in it. Plans nothing unless `migrating`,
  and never writes through a symlinked `settings.json`.
  - `claudeDir`: the project's `.claude` folder.
  - `previous`: the previous install's manifest.
- `hookLeft(claudeDir, entries, previous)`: while `migrating`, whether
  `.claude/hooks/commit-hygiene.mjs` exists, has no plan entry (the manifest does not list it as
  installed) and is reachable without a symlink; such a script is reported and left.
  - `claudeDir`: the project's `.claude` folder.
  - `entries`: from `InstallPlan.build`.
  - `previous`: the previous install's manifest.
- `hookNotice(entries, settings, strayHook)`: `InstallSettings.SHELVED` when the plan removes
  the script or changes `settings.json`; else `InstallSettings.SHELVED_LEFT` when something that
  names the hook is left (a changed or symlinked script, a stray one, `settings.local.json`, a
  leftover, symlinked or unparsable `settings.json`); else `null`.
  - `entries`: from `InstallPlan.build`.
  - `settings`: from `settingsPlan`.
  - `strayHook`: from `hookLeft`.
- `reportHook(entries, settings, log, strayHook)`: the hook lines of the report: `left (yours)`
  for a stray script; `remove` or `hook removed` for `settings.json`; `by hand` for a leftover
  mention; `refused (symlink)`; `not changed` for an unparsable file that names the hook;
  `by hand` for `settings.local.json`; then `hookNotice`.
  - `entries`: from `InstallPlan.build`.
  - `settings`: from `settingsPlan`.
  - `log`: prints one line.
  - `strayHook`: from `hookLeft`.
- `display(entry)`: how a plan entry is printed: its own `display` (a kit file's path from the
  project root, a leftover's in `.claude/`) or `.agents/<path>`.
  - `entry`: a plan entry.
- `kitPlan(root, options, previous, sourceDir)`: the kits to copy and where. The kits are
  `--with` (`InstallKits.parse`, `none` to drop them all) or the ones the manifest records; the
  folder is `--kits-dir` or the recorded one; the layout is `InstallKits.layout`. Recorded kit
  files that are not a path the kits can go to are listed in `ignored` and never touched. The
  entries are `InstallPlan.build` over the project root with only those paths allowed,
  `removes: false`, `InstallKits.normalize` for comparisons and `backupUpdates: true`. Nothing is planned when no kit is chosen or recorded.
  - `root`: the project root.
  - `options`: from `parse`.
  - `previous`: the previous install's manifest.
  - `sourceDir`: the kits source (`KITS_SOURCE`, or `--kits-source`).
  - Throws when a kit is unknown, the folder is outside the project or missing, a workspace has
    no `--kits-dir`, or this copy has no kits.
- `reportKits(plan, log)`: the ignored kit entries, the kits and their layout, one line per kit
  file that changes, and the dependencies the project lacks (zod).
  - `plan`: from `kitPlan`.
  - `log`: the printer.
- `applyKits(root, agentsDir, plan, choices, manifest)`: applies the kit entries with backups
  under `.agents/ts-house-rules-backup/kits/`, and records `kits`, `kitsDir`, `kitFiles` and
  `kitKept` in `manifest`; returns what was done.
  - `root`: the project root.
  - `agentsDir`: the project's `.agents` folder, for the backups.
  - `plan`: from `kitPlan`.
  - `choices`: from `InstallPrompt.resolve`, shared with the `.agents/` files.
  - `manifest`: the manifest about to be written; changed in place.
- `skipPlan(options, previous, source)`: the skip list to apply and remember (the manifest's
  list with `--skip` added and `--restore` taken off, `InstallSkip.merge`) and the restored
  names.
  - `options`: from `parse`.
  - `previous`: the previous install's manifest.
  - `source`: the plugin folder, for the names it ships.
  - Throws on a mandatory or unknown name, or a name given to both flags. A remembered name
    that is no longer shipped can still be restored.
- `label(entry, skip)`: the word printed before an entry: `LABELS`, or `SKIPPED_LABEL` for an
  orphan whose name is skipped.
  - `entry`: a plan entry.
  - `skip`: the skip list.
- `isQuiet(entry)`: whether an entry is not printed: an unchanged file, or a declined one that
  was already reported.
  - `entry`: a plan entry.
- `report(entries, log, skip)`: one line per entry that is not quiet.
  - `entries`: from `InstallPlan.build` and `InstallMigrate.leftovers`.
  - `log`: prints one line.
  - `skip`: the skip list, for `label`.
- `reportLinks(plan, log)`: one line per link in `.claude/` that is made, removed or not possible.
  - `plan`: from `InstallClaude.plan`.
  - `log`: prints one line.
- `pointer(root)`: `POINTER`, or nothing when a file of `INSTRUCTIONS` mentions `.agents/rules`.
  - `root`: the project root.
- `gitignored(root, entries, links)`: the files the install leaves in `.agents/` (every entry except
  `remove`, `orphan`, `blocked` and `declined`, plus the manifest) and the links that git ignores, from
  `InstallGitignore.check`; empty outside a git repository.
  - `root`: the project root.
  - `entries`: from `InstallPlan.build`.
  - `links`: from `InstallClaude.plan`.
- `reportIgnored(ignored, log)`: prints each ignored file with the rule that ignores it, then
  `InstallGitignore.advice`; nothing when the list is empty.
  - `ignored`: from `gitignored`.
  - `log`: the printer.
- `reportTools(advice, log)`: prints the ESLint and Prettier ignores to add, from
  `InstallToolIgnores.advice`; nothing when the list is empty.
  - `advice`: the lines to print.
  - `log`: the printer.
- `reportIgnorePlan(root, ignored, tools, dryRun, log)`: what `--apply-ignores` changes
  (`.gitignore` replacements and negations from `InstallGitignore.plan`, the `.prettierignore`
  line), then what it leaves to the user (the ESLint ignore, a rule in another ignore file).
  - `root`: the project root.
  - `ignored`: from `gitignored`.
  - `tools`: from `InstallToolIgnores.findings`.
  - `dryRun`: words the heading as "would make".
  - `log`: the printer.
- `ignoreEdits(root, ignored, tools)`: which ignore files `--apply-ignores` has to change, decided
  before the install writes anything, so a refusal never comes after a partial install.
  - `root`: the project root.
  - `ignored`: from `gitignored`.
  - `tools`: from `InstallToolIgnores.findings`.
  - Throws when one that needs a change is a symlink.
- `applyIgnores(root, ignored, edits)`: `InstallGitignore.apply` and
  `InstallToolIgnores.applyPrettier`, each only when `edits` asks for it; returns the ignore files it changed, which the closing
  `Next:` line then lists among the files to commit.
  - `root`: the project root.
  - `ignored`: from `gitignored`.
  - `edits`: from `ignoreEdits`.
- `ignoreWarning(ignored, tools, applied)`: the one-line `warning:` that ends a real install
  while files are still gitignored or a tool would still process `.agents/`; `null` when
  neither holds. It names `--apply-ignores` only when that flag could fix something.
  - `ignored`: the files still ignored.
  - `tools`: the tool findings still open.
  - `applied`: whether `--apply-ignores` already ran.
- `uninstall(options, io)`: the whole uninstall (see "Uninstall"): the plan from
  `InstallUninstall`, one line per file, the settings and manifest lines, the kit files and the
  backup folder it leaves, then the removal unless it is a dry run.
  - `options`: from `parse`.
  - `io`: the working folder and the printers.
  - Throws as `projectRoot` does, and on a folder with no manifest, a broken manifest, or a
    symlinked folder or manifest.
- `install(options, io)`: the whole install: stacks, the skip list, plan, report, the conflict
  choices, then the writes, the old hook's removal from `settings.json`, the manifest and the
  ignores. Without a terminal and without `--overwrite`
  or `--keep`, any conflict stops it before anything is written.
  - `options`: from `parse`.
  - `io`: the working folder, the printers and `ask`.
  - Throws on a missing folder, an unknown stack or a broken manifest (`run` prints it), on a
    symlinked `.agents` or `.claude` folder or manifest (a `.claude` that is a link to `.agents`
    is fine), and, with `--apply-ignores`, on a symlinked
    `.gitignore` or `.prettierignore` it would have to change. All before anything is written.
  - Lists each manifest entry it ignored (a path the installer never ships) before the plan.
  - Reports gitignored files after the plan, in a dry run too, and then tells the user to fix
    `.gitignore` before committing. It never edits `.gitignore` itself.
  - Reports the ESLint and Prettier ignores of `.agents/` the project lacks, in a dry run too,
    and never edits those files either.
  - After an install that overwrote files, says they were copied to
    `.agents/ts-house-rules-backup/`.
  - Records in the manifest `hook: false`, whether an earlier install created the
    `settings.json` that is still there (`settingsCreated`), the skip list and the declined
    files.
  - Ends a real install with the `ignoreWarning` line when there is one.
- `terminal()`: a readline `ask` when standard input is a terminal, else `null`.
  `node:readline/promises` is imported here, on use, so the Node check in `run` is reached on a
  Node that lacks it.
- `run(argv, io)`: checks the Node version, parses, then installs or uninstalls. Prints the
  usage and returns `2` on bad arguments; prints an error and returns `1`, also for a Node older
  than `InstallNode.MIN`, before anything is read.
  - `argv`: the arguments after the script.
  - `io`: `cwd` defaults to `process.cwd()`, `log` and `error` to the console, `ask` to
    `terminal()`, and `node` to `process.versions.node`.
- `commitList(claude, kits)`: the folders the closing `Next:` line says to commit.
  - `claude`: whether anything changed in `.claude/`.
  - `kits`: whether kits are installed.
- `projectRoot(cwd, dir)`: the absolute folder to work in.
  - `cwd`: the working folder.
  - `dir`: the `--dir` value, or `null` for `cwd` itself.
  - Throws when the folder is missing, and when it lies below `cwd` and the way there passes a
    symlink: the repository chose where that leads, so the message names the real path for the
    user to pass instead. A path outside `cwd` is the user's own choice and is taken as given.
- `projectProblem(root)`: why `root` is not a folder to install into, or `null`. Refused: the
  home folder (its `.agents` and `.claude` hold the user's own settings, rules and skills for every project),
  the filesystem root, and a folder with neither a
  `package.json` nor a `.git` (for example a project's `src/`). `install` checks it first, so
  even a dry run writes nothing.
  - `root`: the resolved target folder, which exists.
- `isMain(url, entry)`: whether this file is the script Node was started with, comparing real
  paths, so `node .../src/cli.mjs` and a symlinked copy run the installer and an import does
  not.
  - `url`: `import.meta.url`.
  - `entry`: `process.argv[1]`.

## Security

The installer runs inside repositories that may be hostile. It writes nothing through a symlink
(`InstallLink`, `InstallPlan.linkFree`, `projectRoot`). `diff` runs git in its own temporary
folder, with discovery stopped there, because git runs programs named in the config of the
repository it finds (`diff.external`, `core.pager`), and a repository can carry such a config in
an ordinary subfolder.

## Tests

`cli.test.mjs`: parsing and rejection; the usage; a first install of the detected stacks with
the manifest; links made, left out where the project has its own skill, removed with the skill, and
removed by `uninstall`; no instruction file written; an upgrade from `.claude/` with edits, extra
files, a declined rule and retired files, with a dry run and a stopped install moving nothing;
a 0.7.0 install uninstalled; `.claude` linked to `.agents`, or its `skills/` out of the project;
stacks asked, remembered and changed; a dry run; conflicts refused
without a terminal, kept, kept silently, then overwritten after a new version; quit; a broken
`settings.json` left alone without a word; a missing folder, an unknown stack and a broken manifest; a dry run from the
real plugin folder; the bin run through a symlink; a tampered manifest naming files outside
`.agents/` deletes nothing; kits copied, updated, conflicted with a backup, never deleted, with
the axios transport only for axios projects, `--kits-dir` in a workspace, a tampered kit entry
ignored, and a kit file the project only reformatted treated as unchanged; gitignored files
named with the lines to add (a `/.claude/*` layout) and the warning as the last line, and no
warning for a committable install; ESLint and Prettier ignores asked for when missing, files
untouched, and nothing said once both are there; `--apply-ignores` adding the negations and the
Prettier line, replacing a whole-folder rule, changing nothing on a rerun or when a conflict
stops the install, and never touching the ESLint config; `--skip` leaving out a skill and a rule
layer, remembered, shown in dry runs, removing an installed skill and leaving a changed file;
`--restore` by name and `all`; the mandatory rules and unknown names refused; a deleted file
declined, reported once, shown in dry runs and restored, with the mandatory rules written again;
`uninstall` removing what was installed, leaving changed and own files, other settings, kit
files and the backup folder, refusing other flags, a symlinked folder and a tampered manifest;
an older Node stopped with a message, from `run` and from the bin; `--overwrite` keeping a backup
copy and saying where; the home folder, the filesystem root and a folder that is not a project refused with nothing
written; a symlinked `.agents` folder, manifest, `.gitignore` or `.prettierignore` refused by an install,
a dry run and (the folder) `uninstall` with the target unchanged, and an ignore link that needs
no change accepted; a `--dir` through a symlink refused and a real one accepted; a planted
`diff.external` that never runs; `isMain`, and `src/cli.mjs` run directly.

`cli.hook-shelved.test.mjs`: a fresh install with no hook script, no `settings.json` and
`hook: false`; `--hook` warned about and ignored, `--no-hook` a no-op; an upgrade from a 0.6.0 install (dry
run, then for real) removing the script, its `.claude/hooks/` folder, the hook's entry and the
manifest entry while every other hook and setting stays, and saying why once, then nothing on a
rerun; a `settings.json` the installer created deleted, one the project made emptied; a script
changed here left and reported once; a hook the project registers again after the upgrade, and
its own hook on a first install, left alone and unmentioned; compound commands, an already
empty group and other events kept, with the leftover mention reported; a symlinked
`settings.json` refused and its target unchanged; a `settings.json` that cannot be written
leaving every file as it was; a script kept as the project's own left; a declined script
forgotten; `settings.local.json` and an unparsable `settings.json` that name the hook reported
and untouched; `uninstall` of a 0.6.0 install removing the script, the entry and a
`settings.json` only the hook was in.
