# cli.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only; `bin/ts-house-rules.mjs` runs it, and so
does running this file directly, `isMain`). Installs the rules, skills and commit-hygiene hook
into a project's own `.claude/` folder, so they live in the repository and load for everyone who
clones it, and uninstalls them again. It refuses a folder that is not a project root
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
  dry run lists the names as `declined: …`. The mandatory rules are always written again, and so
  is the hook script while the hook is registered.
- `--restore <names>` brings names back: it takes them off the skip list and writes their
  declined files again. `--restore all` does it for everything; `commit-hygiene` names the hook
  script.

## Uninstall

`ts-house-rules uninstall` deletes every file the manifest lists whose hash still matches,
leaves and reports the ones the project changed (`left (changed here)`) and the project's own
files at shipped paths (`left (yours)`), removes the hook from `settings.json`, deletes
`settings.json` only when the manifest says the installer created it and nothing else is in it,
deletes the manifest, and removes `.claude/` when it ends up empty. It restores nothing from
`.claude/ts-house-rules-backup/` and says that the folder is there. Kit files stay: the
project's code imports them. `--dry-run` lists all of it and removes nothing. It takes only
`--dry-run`, `--dir` and `--help`.

## Ignores

After a real install that leaves installed files gitignored, or `.claude/` open to ESLint or
Prettier, the last line of output is a one-line `warning:` that repeats it. `--apply-ignores`
makes the changes the advice lists: the negation lines in the project's `.gitignore` (replacing
a rule of that file that excludes the whole folder with `/.claude/*`) and the `.claude/` line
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
  static SOURCE: string
  static KITS_SOURCE: string
  static VALUES: Map<string, string>
  static SWITCHES: Map<string, string>
  static LABELS: Record<Action, string>
  static SKIPPED_LABEL: string
  static parse(argv: string[]): Options
  static version(source: string): string
  static diff(claudeDir: string, entry: Entry, log: (line: string) => void): void
  static chooseStacks(options: Options, manifest: Manifest, root: string, io: Io): Promise<Stack[]>
  static settingsPlan(
    claudeDir: string,
    options: Options,
    previous: Manifest,
  ): {
    file: string
    text: string | null
    changed: boolean
    error: string | null
    want: "add" | "remove" | "none"
    record: boolean | null
    note: string | null
  }
  static display(entry: Entry): string
  static kitPlan(root: string, options: Options, previous: Manifest, sourceDir: string): KitPlan
  static reportKits(plan: KitPlan, log: (line: string) => void): void
  static applyKits(
    root: string,
    claudeDir: string,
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
  static report(
    entries: Entry[],
    settings: { changed: boolean; error: string | null },
    log: (line: string) => void,
    skip?: string[],
  ): void
  static gitignored(root: string, entries: Entry[]): Ignored[]
  static reportIgnored(ignored: Ignored[], log: (line: string) => void): void
  static reportTools(advice: string[], log: (line: string) => void): void
  static reportIgnorePlan(
    root: string,
    ignored: Ignored[],
    tools: ToolFindings,
    dryRun: boolean,
    log: (line: string) => void,
  ): void
  static applyIgnores(root: string, ignored: Ignored[]): string[]
  static ignoreWarning(ignored: Ignored[], tools: ToolFindings, applied: boolean): string | null
  static install(options: Options, io: Io): Promise<0 | 1>
  static uninstall(options: Options, io: Io): 0
  static terminal(): Promise<{ ask: Ask | null; close: () => void }>
  static run(argv: string[], io?: Partial<Io>): Promise<0 | 1 | 2>
  static projectProblem(root: string): string | null
  static isMain(url: string, entry: string | undefined): boolean
}
```

`Options` is `{ command, overwrite, keep, dryRun, hookOn, hookOff, applyIgnores, help, stacks,
dir, source, with, kitsDir, kitsSource, skip, restore }`, where `command` is `"install"` or
`"uninstall"`. `ToolFindings` is `{ eslint: string | null; prettier: string | null }`, from
`InstallToolIgnores.findings`. `KitPlan` is `{ kits, kitsDir, layout, entries, manifest, options,
ignored, missing }`, from `kitPlan`. `Done` is from [install-plan.md](install-plan.md). `Io` is
`{ cwd, log, error, ask }`, where `ask` is `null` without a terminal. `Entry` and `Action` are
from [install-plan.md](install-plan.md), `Manifest` from
[install-manifest.md](install-manifest.md), `Stack` from [install-stacks.md](install-stacks.md),
`Ignored` from [install-gitignore.md](install-gitignore.md); see also
[install-tool-ignores.md](install-tool-ignores.md), [install-skip.md](install-skip.md),
[install-uninstall.md](install-uninstall.md) and [install-node.md](install-node.md).

- `NAME`: the bin name.
- `USAGE`: the usage lines, one per command, printed for `--help` and on bad arguments.
- `COMMANDS`: `install` (the default) and `uninstall`.
- `UNINSTALL_FLAGS`: the only flags `uninstall` accepts.
- `SOURCE`: the plugin folder in this repository, `plugins/ts-house-rules`.
- `KITS_SOURCE`: the kits folder in this repository, `packages/kits/src`.
- `VALUES`: the flags that take a value (`--stacks`, `--dir`, `--source`, `--with`,
  `--kits-dir`, `--kits-source`, `--skip`, `--restore`), each with its option key.
- `SWITCHES`: `--overwrite`, `--keep`, `--dry-run`, `--hook`, `--no-hook`, `--apply-ignores`,
  `--help` and `-h`, each with its option key.
- `LABELS`: the word printed before each path in the report (`refused (symlink)` for a blocked
  entry, `declined (deleted here)` for a declined one).
- `SKIPPED_LABEL`: the label of a file the project changed whose name is now skipped.
- `parse(argv)`: the options; a leading `install` is optional, and `uninstall` selects the
  other command.
  - `argv`: the arguments after the script.
  - Throws `USAGE` on an unknown flag, a flag without its value, `--overwrite` with `--keep`,
    `--hook` with `--no-hook`, or a flag `uninstall` does not accept.
- `version(source)`: the plugin version from `.claude-plugin/plugin.json`.
  - `source`: the plugin folder.
- `diff(claudeDir, entry, log)`: shows `git diff --no-index` between the project's file and the
  shipped one.
  - `claudeDir`: the project's `.claude` folder.
  - `entry`: a conflict.
  - `log`: prints the note when git is missing.
- `chooseStacks(options, manifest, root, io)`: `--stacks` if given, else the stacks of the last
  install, else the detected stacks, confirmed in a terminal.
  - `options`: from `parse`.
  - `manifest`: the previous install's manifest.
  - `root`: the project root.
  - `io`: its `ask` confirms the detected stacks.
- `settingsPlan(claudeDir, options, previous)`: the new `settings.json` after
  `InstallSettings.decide` (hook added, removed or left out), what to record as the manifest's
  `hook`, and a note when it is left out; or the reason the file cannot be changed.
  - `claudeDir`: the project's `.claude` folder.
  - `options`: from `parse`, for `--hook` and `--no-hook`.
  - `previous`: the previous install's manifest.
- `display(entry)`: how a plan entry is printed: its own `display` (a kit file's path from the
  project root) or `.claude/<path>`.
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
- `applyKits(root, claudeDir, plan, choices, manifest)`: applies the kit entries with backups
  under `.claude/ts-house-rules-backup/kits/`, and records `kits`, `kitsDir`, `kitFiles` and
  `kitKept` in `manifest`; returns what was done.
  - `root`: the project root.
  - `claudeDir`: the project's `.claude` folder, for the backups.
  - `plan`: from `kitPlan`.
  - `choices`: from `InstallPrompt.resolve`, shared with the `.claude/` files.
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
- `report(entries, settings, log, skip)`: one line per entry that is not quiet, one for the
  settings (`hook` or `hook removed`), and `hook left out` with the reason when it is.
  - `entries`: from `InstallPlan.build`.
  - `settings`: from `settingsPlan`.
  - `log`: prints one line.
  - `skip`: the skip list, for `label`.
- `gitignored(root, entries)`: the files the install leaves in `.claude/` (every entry except
  `remove`, `orphan`, `blocked` and `declined`, plus `settings.json` and the manifest) that git
  ignores, from
  `InstallGitignore.check`; empty outside a git repository.
  - `root`: the project root.
  - `entries`: from `InstallPlan.build`.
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
- `applyIgnores(root, ignored)`: `InstallGitignore.apply` when files are ignored, then
  `InstallToolIgnores.applyPrettier`; returns the ignore files it changed, which the closing
  `Next:` line then lists among the files to commit.
  - `root`: the project root.
  - `ignored`: from `gitignored`.
- `ignoreWarning(ignored, tools, applied)`: the one-line `warning:` that ends a real install
  while files are still gitignored or a tool would still process `.claude/`; `null` when
  neither holds. It names `--apply-ignores` only when that flag could fix something.
  - `ignored`: the files still ignored.
  - `tools`: the tool findings still open.
  - `applied`: whether `--apply-ignores` already ran.
- `uninstall(options, io)`: the whole uninstall (see "Uninstall"): the plan from
  `InstallUninstall`, one line per file, the settings and manifest lines, the kit files and the
  backup folder it leaves, then the removal unless it is a dry run.
  - `options`: from `parse`.
  - `io`: the working folder and the printers.
  - Throws on a missing folder, a folder with no manifest, or a broken manifest.
- `install(options, io)`: the whole install: stacks, the skip list, plan, report, the conflict
  choices, then the writes, the settings merge, the manifest and the ignores. Without a terminal and without `--overwrite`
  or `--keep`, any conflict stops it before anything is written.
  - `options`: from `parse`.
  - `io`: the working folder, the printers and `ask`.
  - Throws on a missing folder, an unknown stack or a broken manifest (`run` prints it).
  - Lists each manifest entry it ignored (a path the installer never ships) before the plan.
  - Reports gitignored files after the plan, in a dry run too, and then tells the user to fix
    `.gitignore` before committing. It never edits `.gitignore` itself.
  - Reports the ESLint and Prettier ignores of `.claude/` the project lacks, in a dry run too,
    and never edits those files either.
  - After an install that overwrote files, says they were copied to
    `.claude/ts-house-rules-backup/`.
  - Records in the manifest whether it created `settings.json` (`settingsCreated`), the skip
    list and the declined files.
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
- `projectProblem(root)`: why `root` is not a folder to install into, or `null`. Refused: the
  home folder (its `.claude` holds the user's own settings, and a hook registered there would
  point at a script other projects lack), the filesystem root, and a folder with neither a
  `package.json` nor a `.git` (for example a project's `src/`). `install` checks it first, so
  even a dry run writes nothing.
  - `root`: the resolved target folder, which exists.
- `isMain(url, entry)`: whether this file is the script Node was started with, comparing real
  paths, so `node .../src/cli.mjs` and a symlinked copy run the installer and an import does
  not.
  - `url`: `import.meta.url`.
  - `entry`: `process.argv[1]`.

## Tests

`cli.test.mjs`: parsing and rejection; the usage; a first install of the detected stacks with
the hook and the manifest; agents installed, skipped by name with `house-agents`, and restored; stacks asked, remembered and changed; a dry run; conflicts refused
without a terminal, kept, kept silently, then overwritten after a new version; quit; a broken
`settings.json`; a missing folder, an unknown stack and a broken manifest; a dry run from the
real plugin folder; the bin run through a symlink; a tampered manifest naming files outside
`.claude/` deletes nothing; kits copied, updated, conflicted with a backup, never deleted, with
the axios transport only for axios projects, `--kits-dir` in a workspace, a tampered kit entry
ignored, and a kit file the project only reformatted treated as unchanged; gitignored files
named with the lines to add (a `/.claude/*` layout) and the warning as the last line, and no
warning for a committable install; ESLint and Prettier ignores asked for when missing, files
untouched, and nothing said once both are there; `--apply-ignores` adding the negations and the
Prettier line, replacing a whole-folder rule, changing nothing on a rerun or when a conflict
stops the install, and never touching the ESLint config; `--skip` leaving out a skill and a rule
layer, remembered, shown in dry runs, removing an installed skill and leaving a changed file;
`--restore` by name and `all`; the mandatory rules and unknown names refused; a deleted file
declined, reported once, shown in dry runs and restored, with the mandatory rules and a
registered hook's script written again; `uninstall` removing what was installed with the
settings file it made, leaving changed and own files, other settings, kit files and the backup
folder, refusing other flags, a symlinked folder and a tampered manifest; an older Node stopped
with a message, from `run` and from the bin; `--overwrite`
keeping a backup copy and saying where; the hook registered and recorded on a first install,
removed by `--no-hook` with other settings kept, left out after that and after a hand removal
until `--hook`, a changed timeout kept, and not added when `settings.local.json` has it; the
home folder, the filesystem root and a folder that is not a project refused with nothing
written; `isMain`, and `src/cli.mjs` run directly.
