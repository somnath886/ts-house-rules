# cli.mjs

Layer: `@ts-house-rules/docs-check` `src/` (Node entry point, the `house-docs-check` bin). Parses
the arguments, loads the house config, runs `DocsCheck`, applies the baseline and prints one
line per problem. Runs `DocsCli.run` when executed directly (`isMain`, symlinked bins
included), and does nothing when imported. The check mode of the oi-frontend-toolkit
`scripts/dev/docs/cli.mjs`; the site build is not ported.

```sh
house-docs-check                              # every new problem; exit 1 on any
house-docs-check --all                        # also print the baselined findings
house-docs-check --update-baseline            # shrink the baseline after fixes
house-docs-check --update-baseline --allow-grow   # accept new findings (needs sign-off)
house-docs-check --root packages/docs-check   # check another folder with its own config
house-docs-check --config tools/house.mjs     # read the config from another file
```

## `DocsCli`

The command line. Exit codes: `0` clean (or `--help`), `1` problems or an error, `2` bad
arguments.

```ts
class DocsCli {
  static NAME: "house-docs-check"
  static USAGE: string
  static SWITCHES: Map<string, "all" | "updateBaseline" | "allowGrow" | "help">
  static VALUES: Map<string, "root" | "config">
  static parse(argv: string[]): Options
  static check(
    root: string,
    config: DocsOptions,
    options: Options,
    log: (line: string) => void,
  ): 0 | 1
  static run(argv: string[], { cwd, log, error }?: Io): Promise<0 | 1 | 2>
  static isMain(url: string, entry: string | undefined): boolean
}
```

`Options` is `{ all, updateBaseline, allowGrow, help, root, config }`.

- `NAME`: the bin name, the prefix of the summary lines.
- `USAGE`: the usage line, printed for `--help` and on bad arguments.
- `SWITCHES`: `--all`, `--update-baseline`, `--allow-grow`, `--help` and `-h`.
- `VALUES`: `--root` and `--config`, the flags that take a value.
- `parse(argv)`: the options; `root` is `null` without `--root`, `config` without `--config`.
  - `argv`: the arguments after the script.
  - Throws `USAGE` on an unknown argument, `--root` or `--config` without a value, or
    `--allow-grow` without `--update-baseline`.
- `check(root, config, options, log)`: the whole check. First prints every finding of a rule
  outside `config.baselineRules`: those always fail and are never counted in the baseline. Then,
  for the baselined rules, prints the findings that are new or worse than the baseline (every finding with `all`), a `worse` line for a baselined count
  that grew, a `fixed` line for each baselined count that went down, the summary (findings by
  rule, baselined docs by area), and `house-docs-check: ok` or the problem count. With
  `updateBaseline` it first rewrites the baseline, refusing (exit 1, nothing written, a
  `grow` line per count) when a count would grow and `allowGrow` is off.
  - `root`: the absolute root.
  - `config`: the normalised options; `baseline` is resolved against `root`.
  - `options`: from `parse`.
  - `log`: prints one line.
  - Returns `1` when a rule outside `baselineRules` has a finding, or anything is over the
    baseline or fixed but still baselined (a baseline entry for a rule outside
    `baselineRules` counts as fixed, so `--update-baseline` removes it), else `0`.
  - Throws when the baseline is not valid (`run` prints it and exits 1).
- `run(argv, { cwd, log, error })`: parses, loads the config of the root (`--root`, resolved
  against `cwd`; `--config`, resolved against the root, replaces the config lookup), and runs
  `check`. Prints the usage and returns `2` on bad arguments; prints
  a config, baseline or file-system error and returns `1`.
  - `argv`: the arguments after the script.
  - `cwd`: the working folder; default `process.cwd()`.
  - `log`: default `console.log`.
  - `error`: default `console.error`.
- `isMain(url, entry)`: whether this module is the process entry: the real paths of the module
  and of `process.argv[1]` match.
  - `url`: `import.meta.url`.
  - `entry`: `process.argv[1]`; `undefined` or a missing file gives `false`.

## Tests

`cli.test.mjs`: argument parsing and rejection; the usage exit codes; a clean tree and a stale
heading; every tree problem at once; the baseline ratchet (a new problem fails,
`--update-baseline` refuses to grow, `--allow-grow` writes it, `--all` prints baselined
findings, a fix fails until the baseline shrinks, a regression and a grown count fail again);
`--root` with a `package.json#house` baseline path; a rule outside `baselineRules` failing even
with `--allow-grow` and a stale baseline entry for it; `--config` found and missing; an invalid
baseline and an invalid config;
`isMain` through a symlink; running the file as a script.
