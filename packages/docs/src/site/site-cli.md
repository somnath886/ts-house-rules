# site-cli.mjs

Layer: `@ts-house-rules/docs` `src/site` (Node only). The `build` subcommand of the
`house-docs` bin (`house-docs.mjs` loads it on demand, so `check` never imports the site's
renderers). It is not a bin of its own.

```sh
house-docs build                                  # the configured docs.site.out, docs-site by default
house-docs build --out site --source-base https://host.example/repo/blob/main
house-docs build --root packages/web --config tools/house.mjs
```

## `SiteCli`

Parses the flags, loads the house config, builds the site and prints what it found.

```ts
class SiteCli {
  static NAME: "house-docs"
  static USAGE: string
  static VALUES: Map<string, "out" | "sourceBase" | "root" | "config">
  static parse(argv: string[]): Options
  static findings(findings: Finding[], log: (line: string) => void): void
  static summary(totals: Totals): string
  static run(argv: string[], { cwd, log, error }?: Io): Promise<0 | 1 | 2>
}
```

`Options` is `{ out, sourceBase, root, config }`, each `null` when not given.

- `NAME`: the command name.
- `USAGE`: the usage line of `house-docs build`.
- `VALUES`: the flags, each taking a value.
- `parse(argv)`: the options.
  - `argv`: the arguments after `build`: `--out <dir>` (default `docs.site.out`),
    `--source-base <url>` (default `docs.site.sourceBase`), `--root <dir>`, `--config <file>`.
  - Throws `USAGE` on anything else or a missing value.
- `findings(findings, log)`: one line: how many findings the check makes, by rule, before its
  baseline, or that it makes none. The build never fails on findings; `house-docs check` is
  the gate, and the report page lists every one.
  - `findings`: what `SiteBuild.build` returned (the same list as `DocsFindings.run`).
  - `log`: where the line goes.
- `summary(totals)`: the totals line; it starts with the package count only by package.
  - `totals`: what `SiteBuild.build` returned.
- `run(argv, { cwd, log, error })`: loads the config from `--root` (default `cwd`) and
  `--config`, builds, prints `findings`, `summary` and where to open the site. Returns `0`,
  `1` with the reason when the config or the build throws (a refused output folder, a
  `docs.site.packages` entry that finds nothing), and `2` with the usage on bad arguments.
  - `argv`: the arguments after the command.
  - `cwd`: the folder `--root` is resolved from.
  - `log`: where output goes.
  - `error`: where errors go.

## Tests

`site-cli.test.mjs`: argument parsing and rejection; the usage exit code; a build by package
into `--out` with its counts and totals lines; a build as one tree from another config file; a
refused output folder and a bad config; the counts line with and without findings and both
totals lines.
