# cli.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only; `bin/ts-house-rules.mjs` runs it, and so
does running this file directly, `isMain`). Installs the rules, skills and commit-hygiene hook
into a project's own `.claude/` folder, so they live in the repository and load for everyone who
clones it. It refuses a folder that is not a project root (`projectProblem`).

```sh
npx github:somnath886/ts-house-rules install            # detect stacks, ask on conflicts
npx github:somnath886/ts-house-rules install --dry-run  # list what would change
npx github:somnath886/ts-house-rules install --stacks next,shadcn
npx github:somnath886/ts-house-rules install --keep     # keep every file changed here
npx github:somnath886/ts-house-rules install --overwrite
node ../ts-house-rules/packages/installer/bin/ts-house-rules.mjs install --dir ../my-app
```

## `InstallCli`

The command line. Exit codes: `0` done (or `--help`, or a dry run), `1` an error, unresolved
conflicts without a terminal, or a quit, `2` bad arguments. Nothing is written before every
conflict has a choice.

```ts
class InstallCli {
  static NAME: "ts-house-rules"
  static USAGE: string
  static SOURCE: string
  static VALUES: Map<string, "stacks" | "dir" | "source">
  static SWITCHES: Map<string, "overwrite" | "keep" | "dryRun" | "hookOn" | "hookOff" | "help">
  static LABELS: Record<Action, string>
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
  static report(
    entries: Entry[],
    settings: { changed: boolean; error: string | null },
    log: (line: string) => void,
  ): void
  static gitignored(root: string, entries: Entry[]): Ignored[]
  static reportIgnored(ignored: Ignored[], log: (line: string) => void): void
  static reportTools(advice: string[], log: (line: string) => void): void
  static install(options: Options, io: Io): Promise<0 | 1>
  static terminal(): { ask: Ask | null; close: () => void }
  static run(argv: string[], io?: Partial<Io>): Promise<0 | 1 | 2>
  static projectProblem(root: string): string | null
  static isMain(url: string, entry: string | undefined): boolean
}
```

`Options` is `{ overwrite, keep, dryRun, hookOn, hookOff, help, stacks, dir, source }`. `Io` is
`{ cwd, log, error, ask }`, where `ask` is `null` without a terminal. `Entry` and `Action` are
from [install-plan.md](install-plan.md), `Manifest` from
[install-manifest.md](install-manifest.md), `Stack` from [install-stacks.md](install-stacks.md),
`Ignored` from [install-gitignore.md](install-gitignore.md); see also
[install-tool-ignores.md](install-tool-ignores.md).

- `NAME`: the bin name.
- `USAGE`: the usage line, printed for `--help` and on bad arguments.
- `SOURCE`: the plugin folder in this repository, `plugins/ts-house-rules`.
- `VALUES`: `--stacks`, `--dir` and `--source`, the flags that take a value.
- `SWITCHES`: `--overwrite`, `--keep`, `--dry-run`, `--hook`, `--no-hook`, `--help` and `-h`.
- `LABELS`: the word printed before each path in the report (`refused (symlink)` for a blocked
  entry).
- `parse(argv)`: the options; a leading `install` is optional.
  - `argv`: the arguments after the script.
  - Throws `USAGE` on an unknown flag, a flag without its value, `--overwrite` with `--keep`,
    or `--hook` with `--no-hook`.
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
- `report(entries, settings, log)`: one line per file that is not unchanged, one for the
  settings (`hook` or `hook removed`), and `hook left out` with the reason when it is.
  - `entries`: from `InstallPlan.build`.
  - `settings`: from `settingsPlan`.
  - `log`: prints one line.
- `gitignored(root, entries)`: the files the install leaves in `.claude/` (every entry except
  `remove`, `orphan` and `blocked`, plus `settings.json` and the manifest) that git ignores, from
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
- `install(options, io)`: the whole install: stacks, plan, report, the conflict choices, then
  the writes, the settings merge and the manifest. Without a terminal and without `--overwrite`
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
- `terminal()`: a readline `ask` when standard input is a terminal, else `null`.
- `run(argv, io)`: parses, then installs. Prints the usage and returns `2` on bad arguments;
  prints an error and returns `1`.
  - `argv`: the arguments after the script.
  - `io`: `cwd` defaults to `process.cwd()`, `log` and `error` to the console, `ask` to
    `terminal()`.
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
the hook and the manifest; stacks asked, remembered and changed; a dry run; conflicts refused
without a terminal, kept, kept silently, then overwritten after a new version; quit; a broken
`settings.json`; a missing folder, an unknown stack and a broken manifest; a dry run from the
real plugin folder; the bin run through a symlink; a tampered manifest naming files outside
`.claude/` deletes nothing; gitignored files named with the lines to add (front-v2's
`/.claude/*` layout), and no warning for a committable install; ESLint and Prettier ignores
asked for when missing, files untouched, and nothing said once both are there; `--overwrite`
keeping a backup copy and saying where; the hook registered and recorded on a first install,
removed by `--no-hook` with other settings kept, left out after that and after a hand removal
until `--hook`, a changed timeout kept, and not added when `settings.local.json` has it; the
home folder, the filesystem root and a folder that is not a project refused with nothing
written; `isMain`, and `src/cli.mjs` run directly.
