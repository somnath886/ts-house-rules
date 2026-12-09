# cli.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. The `house-repo-check`
command: loads the house config, runs the repo check with the presets the
config names, and compares the result with the baseline.

## `HouseRepoCheckCli`

The command behind `bin/house-repo-check.mjs`: argument parsing, the
check itself and the exit codes. Writes the baseline only with
`--update-baseline`.

```ts
class HouseRepoCheckCli {
  static USAGE: string
  static FLAGS: Set<string>
  static VALUES: Set<string>
  static parseArgs(argv: string[]): {
    root: string
    config: string | null
    baseline: string | null
    update: boolean
    grow: boolean
    help: boolean
  }
  static check(
    args: object,
    cwd: string,
  ): Promise<{ root: string; files: string[]; actual: string[]; baselineFile: string }>
  static report(lines: string[], label: string, values: string[]): void
  static main(
    argv: string[],
    io?: { out: (text: string) => void; err: (text: string) => void; cwd: string },
  ): Promise<number>
}
```

- `USAGE`: the help text.
- `FLAGS`, `VALUES`: the switches and the options that take a value.
- `parseArgs(argv)`: reads `--root <dir>`, `--config <file>`,
  `--baseline <file>`, `--update-baseline`, `--allow-grow`, `--help`/`-h`.
  - `argv`: the arguments after the command.
  - Throws `Error` "<flag> needs a value", "unknown argument: <arg>" or
    "--allow-grow needs --update-baseline".
- `check(args, cwd)`: the root, the files, the current violations and the
  baseline path (`--baseline`, else the config's `baseline`, else
  `house-baseline.json`).
  - `args`: from `parseArgs`.
  - `cwd`: the directory `--root` is relative to.
  - Rejects on a config or preset error.
- `report(lines, label, values)`: appends a labelled, indented list to
  `lines` when `values` is not empty.
  - `lines`: the output lines, appended to.
  - `label`: the heading, written with a trailing `:`.
  - `values`: the entries, each on its own indented line.
- `main(argv, io)`: runs the command and returns the exit code: `0` clean,
  `1` new violations or stale baseline entries, `2` a usage, config or
  baseline error. `--update-baseline` writes the baseline minus fixed
  entries and still exits `1` while new violations remain; with
  `--allow-grow` it writes every current violation and exits `0`. Comments
  are compared and written as a count per file (`HouseBaseline`), so a
  comment that only moved changes nothing, and a baseline that still lists
  comments by line is read as counts and rewritten by the next update.
  - `argv`: the arguments after the command.
  - `io`: output functions and working directory; default the console and
    `process.cwd()`.

## Tests

`cli.test.mjs`: argument parsing and errors, help, failing, shrinking,
growing and passing runs, a moved comment and a line-keyed baseline
migrated, comment roots with a tracked `coverage` folder, a stale baseline,
a baseline named in
`package.json#house`, a shared config with the docs and commit hook keys,
and config and baseline errors.
