# commit-cli.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. The `house-commit-check`
command: finds the repository, loads the house config and reports the staged
files `HouseCommitCheck` refuses.

## `HouseCommitCheckCli`

The command behind `bin/house-commit-check.mjs`. Writes nothing.

```ts
class HouseCommitCheckCli {
  static USAGE: string
  static parseArgs(argv: string[]): { all: boolean; config: string | null; help: boolean }
  static check(
    args: { all: boolean; config: string | null },
    cwd: string,
  ): Promise<{ files: string[]; found: { file: string; reason: string }[] }>
  static printable(text: string): string
  static report(found: { file: string; reason: string }[], all: boolean): string
  static main(
    argv: string[],
    io?: { out: (text: string) => void; err: (text: string) => void; cwd: string },
  ): Promise<number>
}
```

- `USAGE`: the help text.
- `parseArgs(argv)`: reads `--all`, `--config <file>`, `--help`/`-h`.
  - `argv`: the arguments after the command.
  - Throws `Error` "--config needs a value" or "unknown argument: <arg>".
- `check(args, cwd)`: the files looked at and the ones refused. The house
  config is the one at the repository root unless `--config` names another.
  - `args`: from `parseArgs`.
  - `cwd`: any folder in the repository; `--config` is relative to it.
  - Rejects on a git or config error.
- `printable(text)`: a file name, quoted and escaped when it holds control
  characters, so that a name cannot rewrite the terminal.
  - `text`: the file name.
- `report(found, all)`: the message for a refusal: each file, why, and what to
  do.
  - `found`: from `check`.
  - `all`: whether the files are tracked ones rather than staged ones.
- `main(argv, io)`: runs the command and returns the exit code: `0` nothing
  to refuse, `1` files refused, `2` a usage, git or config error. Git stops
  the commit on anything but `0`, so an error never lets one through.
  - `argv`: the arguments after the command.
  - `io`: output functions and working directory; default the console and
    `process.cwd()`.

## Tests

`commit-cli.test.mjs`, on real repositories: arguments; staged content against
the disk; a first commit; renames, changes and deletions; `--all`; the config
from a subfolder and by name; git and config failures; programs named by the
repository's git config; and real commits through a pre-commit hook, with
`-a`, named paths, a blanket add from a variable, and a linked worktree.
