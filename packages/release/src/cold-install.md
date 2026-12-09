# cold-install.mjs

Layer: `@ts-house-rules/release` `src/` (Node entry point; runs `npm pack` and `pnpm`, and
downloads from the npm registry). Proves that the two check packages work when installed from
their tarballs, the way a project gets them from npm, and not only inside this workspace.

```sh
node packages/release/src/cold-install.mjs                     # a temporary folder, removed afterwards
node packages/release/src/cold-install.mjs --out <new or empty folder outside the repository>
node packages/release/src/cold-install.mjs --out <folder> --cell eslint9-ts5
```

For each cell it writes a project (`package.json`, `house.config.mjs`, `eslint.config.mjs` and
a source with its doc and test), installs it with a pnpm store that starts empty, checks the
installed ESLint and TypeScript versions, and expects `eslint .`, `house-repo-check` and
`house-docs check` to pass. Then it adds one planted file and expects all three to fail with the
right findings, so a check that silently loads nothing cannot pass. Last it runs
`house-docs build`, which needs the site's renderers to have installed with the package, expects
`docs-site/index.html`, and runs `house-docs check` again: the output must not change, since the
check never walks the site it built. Runs `ColdInstall.run` when
executed directly and does nothing when imported.

## `ColdInstall`

The cold-install check. Exit codes: `0` every cell passed, `1` a cell failed, `2` bad arguments
or an unusable `--out`.

```ts
class ColdInstall {
  static NAME: "cold-install"
  static USAGE: string
  static PNPM: string
  static PLUGIN: "eslint-plugin-ts-house-rules"
  static DOCS: "@ts-house-rules/docs"
  static CELLS: Cell[]
  static PLANTED_RULES: string[]
  static parse(argv: string[]): Options
  static cells(name: string | null): Cell[]
  static outside(out: string, root?: string): boolean
  static files(cell: Cell, tarballs: Tarballs): Map<string, string>
  static planted(): Map<string, string>
  static write(dir: string, files: Map<string, string>): void
  static exec(command: string, args: string[], cwd: string): ExecResult
  static warnings(output: string): string[]
  static ruleIds(output: string): string[]
  static check(cell: Cell, dir: string, tarballs: Tarballs, { exec, log }?: Io): CellResult
  static run(argv: string[], { log, error, exec }?: Io): 0 | 1 | 2
  static runIn(out: string, cells: Cell[], { log, error, exec }: Io): 0 | 1 | 2
  static isMain(url: string, entry: string | undefined): boolean
}
```

`Cell` is `{ name, eslint, typescript, typescriptEslint }` with exact versions; `Tarballs` is
`{ plugin, docs }`, two absolute paths; `ExecResult` is `{ code, output }`; `CellResult` is
`{ cell, problems, warnings }`; `Options` is `{ out, cell }`.

- `NAME`: the prefix of the summary lines.
- `USAGE`: the usage line, printed on bad arguments.
- `PNPM`: the pnpm version the sample projects name in `packageManager`.
- `PLUGIN`, `DOCS`: the names of the two packages under test.
- `CELLS`: the version sets: the newest supported pair (ESLint 10, TypeScript 6) and the oldest
  (ESLint 9.39, TypeScript 5.9, with the lowest `typescript-eslint` the docs check accepts). The
  test ties the oldest cell to the published peer ranges.
- `PLANTED_RULES`: the `house/*` rules the planted file must trigger.
- `parse(argv)`: the options; `out` is `null` without `--out`, `cell` without `--cell`.
  - `argv`: the arguments after the script.
  - Throws `USAGE` on an unknown flag or on a flag without a value.
- `cells(name)`: the cells to run: all of them for `null`, else the one named.
  - `name`: a cell name or `null`.
  - Throws for an unknown name, listing the known ones.
- `outside(out, root)`: whether a folder is outside the repository. Inside it, pnpm would find
  the workspace and the test would not be cold.
  - `out`: the folder.
  - `root`: the repository root; default `ReleasePackages.ROOT`.
- `files(cell, tarballs)`: the sample project by path: a manifest with both packages as
  `file:` tarballs and the cell's exact versions, a house config, an ESLint config that spreads
  `HousePlugin.configure(house)` after the typescript-eslint recommended configs, and
  `src/price-format.ts` with its `.md` and `.test.ts`.
  - `cell`: the version set.
  - `tarballs`: where the packed packages are.
- `planted()`: one extra file, `src/BadName.ts`, with a comment and no test or doc.
- `write(dir, files)`: writes the files, creating folders.
  - `dir`: the project folder.
  - `files`: text by relative path.
- `exec(command, args, cwd)`: runs a command and returns its exit code with stdout and stderr
  joined; a command that cannot start is exit code `1` with the error message.
  - `command`: the program.
  - `args`: its arguments.
  - `cwd`: the folder to run in.
- `warnings(output)`: the `WARN` lines of a pnpm install, and the whole block that follows a
  line about peer dependencies, trimmed.
  - `output`: what pnpm printed.
- `ruleIds(output)`: the sorted rule ids of an ESLint JSON report; empty when it is not JSON.
  - `output`: what `eslint --format json` printed.
- `check(cell, dir, tarballs, { exec, log })`: one cell from writing the project to the planted
  run and the site build after it. The store is `<dir>-store`, beside the project. Returns what failed (empty when the cell
  passed) and the install warnings; a failed install ends the cell.
  - `cell`: the version set.
  - `dir`: the project folder to create.
  - `tarballs`: where the packed packages are.
  - `exec`: how to run a command; default `exec`.
  - `log`: receives each command, its exit code and its output; default `console.log`.
- `run(argv, { log, error, exec })`: parses the arguments and runs the cells in `--out`, which
  is kept for inspection, or without it in a new folder under the system's temporary folder,
  which is removed afterwards whatever the result.
  - `argv`: the arguments after the script.
  - `log`: receives the output; default `console.log`.
  - `error`: receives the problems; default `console.error`.
  - `exec`: how to run a command; default `exec`.
- `runIn(out, cells, { log, error, exec })`: packs both packages into `<out>/tarballs`, runs
  each cell in `<out>/<cell name>`, prints the install warnings of each and returns the exit
  code. Refuses a folder inside the repository or one that already holds files, so nothing of
  yours is overwritten.
  - `out`: the absolute folder to work in.
  - `cells`: the cells to run.
  - `log`: receives the output.
  - `error`: receives the problems.
  - `exec`: how to run a command.
- `isMain(url, entry)`: whether this module is the script Node was started with.
  - `url`: `import.meta.url`.
  - `entry`: `process.argv[1]`.

## Tests

`cold-install.test.mjs`: argument parsing; the two cells and their tie to the published peer
ranges; the outside check; the sample files and the planted file; `write` and `exec` on real
folders and processes; warning and rule id extraction; `check` with a scripted `exec` (the
command order, a failed install, a wrong version, a clean run that fails, a planted run that
passes and a site build that fails); `run` for bad arguments, a refused `--out`, and a real pack with scripted
commands; and the temporary folder removed when `--out` is not given. The test downloads nothing; the real run is the `cold-install` CI job and
`pnpm test:cold`.
