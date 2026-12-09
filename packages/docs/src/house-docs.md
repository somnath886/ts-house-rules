# house-docs.mjs

Layer: `@ts-house-rules/docs` `src/` (Node only, the `house-docs` bin, the package's only
bin). One command with two subcommands:

```sh
house-docs check [--all] [--update-baseline [--allow-grow]] [--root <dir>] [--config <file>]
house-docs build [--out <dir>] [--source-base <url>] [--root <dir>] [--config <file>]
```

`check` is `DocsCli` (`cli.mjs`). `build` is `SiteCli` (`site/site-cli.mjs`), imported only
when asked for, so `check` never loads the site's renderers (they are regular dependencies of
the package, installed either way).

## `HouseDocs`

Dispatches a subcommand.

```ts
class HouseDocs {
  static NAME: "house-docs"
  static USAGE: string
  static site(): Promise<{ SiteCli: typeof SiteCli }>
  static run(argv: string[], io?: Io): Promise<number>
}
type Io = {
  cwd?: string
  log?: (line: string) => void
  error?: (line: string) => void
  loadSite?: () => Promise<{ SiteCli: typeof SiteCli }>
}
```

- `NAME`: the command name.
- `USAGE`: both usage lines.
- `site()`: the site CLI module.
- `run(argv, io)`: runs `check` or `build` with the rest of the arguments and returns its exit
  code; `--help` prints `USAGE` and returns 0; anything else prints it as an error and
  returns 2. A `build` that cannot load returns 1 with the reason.
  - `argv`: the arguments after the command name.
  - `io`: where to read the working folder from and write to; `loadSite` replaces `site`.

## Tests

`house-docs.test.mjs`: `check` giving the same lines and exit code as `DocsCli.run`; `build`
writing a site; a failed load reported with exit 1; the manifest's single bin and the site's
renderers as regular dependencies; the usage and exit 2.
