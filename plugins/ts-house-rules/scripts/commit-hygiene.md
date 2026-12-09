# commit-hygiene.mjs

Layer: `plugins/ts-house-rules/scripts` (node, no dependencies). The
PreToolUse hook the plugin registers for the Bash tool. It refuses blanket
staging and a commit whose files look like secrets or real-data samples,
and lets every other command through.

| Command                                                                                | Result                                                                   |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `git add` / `git stage` with `-A`, `--all`, `-u`, `--update` and no named path         | refused                                                                  |
| `git add .`, `..`, `./`, `:/`, `"$PWD"`, a path that is the working directory or above | refused                                                                  |
| `git add *`, `"*"`, `./*`, `**/*`, only exclusions (`:!dist`)                          | refused                                                                  |
| `git add <named paths>`, `git add "src/*.ts"`, `git add -u src`, `git add -A src`      | allowed                                                                  |
| `git add -n …`, `git add --dry-run …` (unless `--no-dry-run` follows)                  | allowed: nothing is staged                                               |
| `git commit`                                                                           | the staged list is checked                                               |
| `git commit -a`, `git commit <paths>`                                                  | also the tracked changes (all, or under the paths)                       |
| `git add <named paths> … git commit` in one command                                    | the named paths are checked as if staged, or the hook asks for two calls |
| `git commit` after `cd "$DIR"` or `git -C "$DIR"`                                      | refused: the repository is unknown                                       |
| `$G add …`, `$(echo git) commit`, `git $SUB …`, `… \| xargs git`                       | refused: write the git command literally                                 |

`-A` and `-u` with a named path stage only under that path (`git add -A
src` is what `git add src` does; `git add -u src` leaves untracked files
out), so they are treated as the named add they are. The last of `-n`,
`--dry-run` and `--no-dry-run` wins, as in git.

The same holds wherever the command sits: after `&&`, `||`, `;`, `|`, `&`
or a newline, inside a subshell `( … )`, a brace group `{ …; }`, a
function body (`f() { …; }`, `function f { …; }`), a command or process
substitution (`$( … )`, backticks, `<( … )`), also one inside `${…}`,
`$(( … ))` or the body of a heredoc whose delimiter is not quoted, a
`bash -c` / `sh -c` / `zsh -c` / `eval` / `trap` string, after `if`,
`then`, `else`, `do`, `while`, `until` or `!`, and behind `NAME=value`
assignments, `env`, `time`, `sudo`, `doas`, `command`, `exec`, `builtin`,
`nohup`, `nice`, `timeout`, `stdbuf`, `noglob` and `xargs`. The program
name and its flags are read the way the shell reads them, so `g"i"t`,
`g''it`, `g\it`, `$'\x67it'` and `git add $'\x2dA'` are `git` and `-A`.

A shell that reads its script from the command is scanned too: `bash`,
`sh`, `zsh`, `dash` or `ksh` with no script file (or `-s`, or
`/dev/stdin`) fed by a heredoc, a here-string, or one `echo`, `printf` or
`cat <<EOF` through a pipe; `source` / `.` of `/dev/stdin` or of
`<(echo …)`; and a `-c` or `eval` string that is one `$(echo …)`,
`$(printf …)` or `$(cat <<EOF …)`.

## Refusals and what to do instead

| The message starts                                             | Why                                                                                                                                               | Do instead                                                                                                                        |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `Blanket staging refused`                                      | the add names nothing of its own (first three rows above)                                                                                         | `git add <path> …`; `git add -u <path>` for tracked changes only                                                                  |
| `Commit refused` … `look like secrets` / `matching … blocked`  | a staged, tracked or just-added file has a secret's name or matches a data glob                                                                   | unstage it, or leave it out of the add; if the match is wrong, rename the file or change `commitHygiene.blocked` (ask first)      |
| `Commit refused: this command stages and commits in one call`  | the hook cannot list what the add stages; the reason is in brackets (see the next section)                                                        | name files instead of a folder, or run the add, review `git diff --cached --name-only`, and commit in a second call               |
| `Commit refused: the hook cannot tell which repository`        | the commit's directory comes from a variable or a substitution                                                                                    | write the path out (`cd <path>`, `git -C <path>`); `$PWD` and `"$(git rev-parse --show-toplevel)"` are understood                 |
| `Command refused: the hook cannot tell what this command runs` | the program is an expansion and its arguments read like `git add`, `stage` or `commit`; or git's subcommand is an expansion or comes from `xargs` | write `git add …` / `git commit …` literally; if the program is not git (`$PM add some-package`), write its name out the same way |

Ordinary commands that are refused on purpose, because the hook would
have to guess: a folder or a pattern added and committed in one command
after any program outside `INERT` and `READ_ONLY` has run (`pnpm lint &&
git add src && git commit`); a named file that does not exist yet and is
made by anything but `touch`, a redirect, `tee` or `git mv` (`cp a.ts
b.ts && git add b.ts && git commit`); a repository chosen through a
variable (`REPO=…; git -C "$REPO" commit`); `git $FLAGS status`; and
prose that holds `` `git add -A` `` or `$(git add -A)` in a heredoc whose
delimiter is not quoted (the shell would run it: write `<<'EOF'`).

## Staging and committing in one command

The hook runs before the command, so when a `git add` and a `git commit`
share one command the index does not hold the added files yet. The hook
checks what the add names instead, and refuses the chain when it cannot
know what that is:

- a **named file** is checked by its name, whether or not it exists yet (so
  `cp a .env.local && git add .env.local && git commit` is refused);
- a **file the same command makes** with `touch`, a redirect (`>`, `>>`),
  `tee` or `git mv` of a file is a file name too, so `touch src/d.ts && git
add src/d.ts && git commit`, `echo … > notes.md && git add notes.md &&
git commit` and `git mv a.md b.md && git add b.md && git commit` pass,
  and `echo … > .env.test && git add .env.test && git commit` is refused
  by name;
- a **folder or a pattern** in the session's own repository is expanded by
  git, the way the add would see it: the untracked files that are not
  ignored (every untracked file with `-f`) and the tracked changes under
  it; with `-u` or `--update`, the tracked changes only;
- `git mv <file> <new name>` and `git update-index <paths>` are checked
  like an add of the new name and of the paths;
- `"$PWD"`, `${PWD}`, `"$(pwd)"`, `~+` and `"$(git rev-parse
--show-toplevel)"`, alone or followed by a literal `/path`, are resolved
  by the hook in a `cd`, a `git -C` and a path of `git add` or `git
commit`;
- the chain is refused, with a request to stage and commit in two calls
  (the second call checks the real index), when a path comes from any
  other shell expansion (`$FILES`, `$( … )`, `{a,b}`, `~user`), from
  `xargs` or `--pathspec-from-file`, when the add is interactive (`-i`,
  `-p`, `-e`) and names no path, when a folder or pattern is named and
  another program runs earlier in the command (it may write into the
  folder; the message names the program), when a named path does not
  exist yet and another program runs first (it may become a folder), when
  a folder or pattern is in a repository other than the session's own
  (the hook does not read a working tree there), and when the repository
  does not exist yet.

Checking the named paths was chosen over refusing every chain because it
is exact where the hook can be exact (a name needs no file, and git lists
a folder the same way `git add` reads it) and the two-call fallback covers
the rest; refusing every chain would cost one more call on every commit
for no gain in the common case of named files.

## `CommitHygiene`

Reads the hook's stdin JSON, scans the Bash command into simple commands,
follows `cd`, `pushd`, `popd` and `git -C`, and decides. A refusal exits 2
with the reason on stderr; a Node older than `MIN_NODE` exits 1 with a
message (the command still runs); anything else, including malformed
input, another tool, a directory that is not a git repository or an
internal error, exits 0.

```ts
class CommitHygiene {
  static MIN_NODE: number
  static DEFAULT_BLOCKED: string[]
  static CONFIG_FILE: string
  static ENV_EXAMPLES: Set<string>
  static VALUE_FLAGS: Set<string>
  static ATTACHED_FLAGS: Set<string>
  static LONG_VALUE_FLAGS: string[]
  static GIT_SAFETY: string[]
  static GIT_VALUE_OPTIONS: Set<string>
  static KEYWORDS: Set<string>
  static WRAPPERS: Map<string, { values: string[]; operands: number }>
  static SHELLS: Set<string>
  static STDIN_FILES: Set<string>
  static STAGING: Set<string>
  static ANSI_C: Record<string, string>
  static HERE: RegExp
  static INERT: Set<string>
  static READ_ONLY: Set<string>
  static nodeProblem(version: string): string | null
  static scan(command: string): Step[]
  static blank(): RawWord
  static scanCommands(state: ScanState, closer: string | null): void
  static scanRedirect(state: ScanState): "in" | "out" | "dup" | "heredoc" | "tabdoc" | "string"
  static scanNested(state: ScanState, word: RawWord, closer: string, start: number): void
  static scanDouble(state: ScanState, word: RawWord): void
  static scanDollar(state: ScanState, word: RawWord, quoted: boolean): void
  static scanInside(state: ScanState): void
  static scanBraced(state: ScanState): void
  static scanArithmetic(state: ScanState): boolean
  static scanExpansions(text: string, steps: Step[]): void
  static ansiC(body: string): string
  static skipHeredocs(state: ScanState): void
  static finishWord(word: RawWord): Word
  static skipOptions(
    words: Word[],
    from: number,
    spec: { values: string[]; operands: number },
  ): number
  static invocation(words: Word[]): Invocation | null
  static gitInvocation(args: Word[]): { dirs: Word[]; sub: string; args: Word[] } | null
  static isLong(text: string, name: string): boolean
  static broadSpec(text: string): boolean
  static isExclusion(text: string): boolean
  static addRequest(args: Word[], piped?: boolean): AddRequest
  static broadPath(dir: string, paths: Word[]): string | null
  static commitRequest(args: Word[]): { all: boolean; paths: Word[] }
  static runGit(args: string[], cwd: string): string | null
  static nameList(output: string | null): string[]
  static secretReason(file: string, read: (file: string) => string | null): string | null
  static globToRegExp(glob: string): RegExp
  static escapeRegExp(text: string): string
  static blockedGlobs(root: string): string[]
  static realpath(dir: string): string | null
  static toplevel(cwd: string): string | null
  static topOf(dir: string, context: Context): string | null
  static stagedNames(top: string): string[]
  static trackedChanges(dir: string, specs: string[]): string[] | null
  static readWorking(top: string, file: string): string | null
  static anchored(file: string): string
  static pathKind(file: string, word: Word): "file" | "folder" | "pattern" | "missing"
  static addedFiles(
    add: PendingAdd,
    top: string | null,
    own: () => boolean,
  ): { files: string[]; problem: string | null }
  static findings(top: string, sources: Source[]): { secrets: string[]; data: string[] }
  static commitDenial(
    dir: string,
    request: { all: boolean; paths: Word[] },
    context: Context,
  ): Decision | null
  static addMessage(form: string): string
  static chainMessage(problem: string): string
  static directoryMessage(): string
  static literalMessage(problem: string): string
  static commitMessage(findings: { secrets: string[]; data: string[] }): string
  static expand(word: Word, scope: { dir: string; known: boolean }, context: Context): string | null
  static settle(word: Word, scope: { dir: string; known: boolean }, context: Context): Word
  static changeDir(scope: Scope, name: string, args: Word[], context: Context): void
  static shellMode(args: Word[]): ShellMode
  static outputText(step: CommandStep): string | null
  static inputText(step: CommandStep): string | null
  static producedText(word: Word): string | null
  static fileText(step: CommandStep, file: Word): string | null
  static shellText(step: CommandStep, mode: ShellMode): string | null
  static scriptText(
    step: CommandStep,
    name: string,
    args: Word[],
  ): { text: string; own: boolean } | null
  static creations(name: string, args: Word[]): Word[]
  static noteCreated(words: Word[], dir: string, known: boolean, context: Context): void
  static moveTargets(args: Word[], dir: string): string[]
  static pendingAdd(request: AddRequest, dir: string, known: boolean, context: Context): PendingAdd
  static namedAdd(paths: Word[], dir: string, known: boolean, context: Context): PendingAdd
  static gitStep(
    step: CommandStep,
    invocation: Invocation,
    scope: Scope,
    context: Context,
  ): Decision | null
  static runStep(step: CommandStep, scopes: Scope[], context: Context): Decision | null
  static walk(steps: Step[], scopes: Scope[], context: Context): Decision | null
  static check(command: string, startCwd: string, projectDir?: string): Decision
  static mentionsGit(command: string): boolean
  static decide(raw: string, fallbackCwd: string): Decision
  static main(): Promise<void>
  static isEntry(argv1: string | undefined, moduleUrl: string): boolean
}
```

`Word` is `{ text: string; dynamic: boolean; glob: boolean }`: a shell word
with its quotes removed and its `$'…'` escapes decoded, whether the shell
expands part of it (`$NAME`, `$( … )`, backticks, `<( … )`, `{a,b}`,
`~user`; the expansion stays in `text` as written), and whether it holds
an unquoted `*`, `?` or `[`. `RawWord` is a word still being scanned:
`Word & { tilde: boolean; quoted: boolean }`. `CommandStep` is `{ kind:
"command"; words: Word[]; writes: boolean; outputs: Word[]; input: { text:
string } | null; feeder: CommandStep | null }` and `Step` is a
`CommandStep`, `{ kind: "open" }` or `{ kind: "close" }`. `writes` is
`true` when the command redirects its output to anything but `/dev/null`
or a file descriptor, and `outputs` holds those targets; `input` is the
text of its heredoc or here-string; `feeder` is the command whose output
it reads through a pipe. `ScanState` is `{ text, at, steps, heredocs }`.
`Invocation` is `{ name: string; args: Word[]; piped: boolean; dynamic:
boolean }`. `ShellMode` is `{ kind: "command" | "stdin" | "file"; word:
Word | null }`. `Scope` is `{ dir, known, previous, stack }`: the working
directory, whether it is known, the one before the last `cd`, and the
`pushd` stack. `AddRequest` is `{ broad: string | null; dryRun: boolean;
force: boolean; update: boolean; paths: Word[]; unknown: string | null }`;
`PendingAdd` adds `{ dir, known, unstable, created }`. `Context` is
`{ projectDir, tops, pending, created, unstable }`: `created` is the set
of absolute paths the command makes as files, and `unstable` names the
last program that may have written to the working tree, or is `null`.
`Source` is `{ files: string[]; read: (file: string) => string | null;
note: string }`. `Decision` is `{ deny: boolean; reason?: string }`.

- `MIN_NODE`: the oldest Node major the hook supports, `18`.
- `DEFAULT_BLOCKED`: the data globs used when `house.config.mjs` sets no
  `commitHygiene.blocked`: `mocks/**`, `**/*.har`.
- `CONFIG_FILE`: `house.config.mjs`, read from the repository root.
- `ENV_EXAMPLES`: `.env` variants that are committed on purpose
  (`.env.example`, `.env.sample`, `.env.template`, `.env.dist`,
  `.env.defaults`).
- `VALUE_FLAGS`, `ATTACHED_FLAGS`: `git commit` short flags whose value
  follows (`-m`, `-F`, `-C`, `-c`, `-t`) or is attached (`-u`, `-S`), so a
  letter inside a value is never read as `-a`.
- `LONG_VALUE_FLAGS`: `git commit` long options whose value is the next
  word (`--message`, `--author`, …), so the value is never read as a path.
- `GIT_SAFETY`: the options put before every git call: `--no-pager` and
  `-c core.fsmonitor=false`, so a repository's own config cannot make the
  hook run a program.
- `GIT_VALUE_OPTIONS`: git's own options whose value is the next word
  (`-c`, `--git-dir`, `--work-tree`, …), skipped to find the subcommand.
- `KEYWORDS`: shell words a command may follow (`if`, `then`, `else`,
  `do`, `while`, `until`, `!`, `{`, …).
- `WRAPPERS`: commands that run another command (`env`, `time`, `sudo`,
  `command`, `timeout`, `xargs`, …), each with the options that take a
  value and the number of operands before the command.
- `SHELLS`: the shells whose `-c` string or stdin script is scanned as a
  command.
- `STDIN_FILES`: the script paths that mean a shell's own stdin
  (`/dev/stdin`, `/dev/fd/0`, `/proc/self/fd/0`).
- `STAGING`: the subcommands that make a command with an unknown program
  a refusal: `add`, `stage`, `commit`.
- `ANSI_C`: the single-letter escapes of `$'…'`, `echo` and `printf`
  (`\n`, `\t`, …).
- `HERE`: matches the expansions the hook resolves itself: `$PWD`,
  `${PWD}`, `$(pwd)`, `~+` and `$(git rev-parse --show-toplevel)` (or the
  backtick forms), alone or followed by a literal `/path`.
- `INERT`: programs and shell words that write no file (`cd`, `echo`,
  `ls`, `cat`, `test`, `for`, `read`, `diff`, `rg`, `jq`, …). Any other
  program before a `git add` makes the working tree unknown.
- `READ_ONLY`: git subcommands that leave the working tree alone
  (`status`, `diff`, `log`, …).
- `nodeProblem(version)`: the message for a Node older than `MIN_NODE`, or
  `null`.
  - `version`: `process.versions.node`.
- `scan(command)`: the command as steps in the order the shell runs them:
  one per simple command, with `open` and `close` around a subshell, a
  command substitution and a process substitution. Quotes, escapes,
  `$'…'`, line continuations, comments, redirections and heredoc bodies
  are read the way the shell reads them. A substitution inside `${…}`,
  `$(( … ))` or an unquoted heredoc body gives steps too.
  - `command`: the full Bash command.
- `blank()`: an empty word to scan into.
- `scanCommands(state, closer)`: scans commands from `state.at` to
  `closer` or the end, adding steps.
  - `state`: the scan state, advanced in place.
  - `closer`: `)` or a backtick inside a substitution, else `null`.
- `scanRedirect(state)`: reads a redirection operator and says what its
  target word is: a file read (`in`) or written (`out`), a descriptor
  (`dup`), a heredoc delimiter (`heredoc`, or `tabdoc` for `<<-`) or a
  here-string (`string`).
  - `state`: at the operator.
- `scanNested(state, word, closer, start)`: scans a substitution as a
  scope of its own and marks the word dynamic.
  - `state`: just inside the substitution.
  - `word`: the word the substitution is part of.
  - `closer`: `)` or a backtick.
  - `start`: where the substitution began, to keep its source in the word.
- `scanDouble(state, word)`: reads a double-quoted string into the word.
  - `state`: just after the opening quote.
  - `word`: the word being read.
- `scanDollar(state, word, quoted)`: reads `$NAME`, `${…}`, `$( … )`,
  `$(( … ))`, `$'…'` (escapes decoded with `ansiC`) or `$"…"`. A `$((`
  that does not close with `))` is read as `$(` followed by a subshell.
  - `state`: at the `$`.
  - `word`: the word being read.
  - `quoted`: inside double quotes, where `$'` and `$"` are literal.
- `scanInside(state)`: moves one step through text the shell expands but
  does not split: past an escaped character, or through a `$…` or
  backtick expansion, whose commands become steps.
  - `state`: anywhere in such text.
- `scanBraced(state)`: reads the rest of a `${…}`.
  - `state`: just after `${`.
- `scanArithmetic(state)`: reads the rest of a `$(( … ))`; `false` when it
  does not end with `))`.
  - `state`: just after `$((`.
- `scanExpansions(text, steps)`: adds the steps of every substitution in
  an unquoted heredoc body.
  - `text`: the body.
  - `steps`: the list to add to.
- `ansiC(body)`: `body` with backslash escapes decoded (`\n`, `\x67`,
  `\151`, `\u0067`, `\cA`, …).
  - `body`: the text between the quotes of `$'…'`, or what `echo` or
    `printf` prints.
- `skipHeredocs(state)`: moves past the body of every heredoc opened on
  the line just ended, keeps each body as its command's `input`, and
  scans the substitutions of a body whose delimiter is not quoted.
  - `state`: at the start of the next line.
- `finishWord(word)`: the finished word; a leading `~` or `~/` becomes the
  home directory and `~user` is dynamic.
  - `word`: the word as scanned.
- `skipOptions(words, from, spec)`: the index after a wrapper's options
  and operands.
  - `words`: the words of one command.
  - `from`: the index after the wrapper.
  - `spec`: the wrapper's entry in `WRAPPERS`.
- `invocation(words)`: the program a simple command runs, by base name,
  and its arguments, after assignments, `KEYWORDS`, `function <name>` and
  `WRAPPERS`; `piped` when `xargs` supplies more arguments; `dynamic`
  (with an empty `name`) when the base name comes from a shell expansion
  (`$G`, `$(echo git)`; `"$HOME/bin/git"` is `git`); `null` when no
  program is left.
  - `words`: the words of one command.
- `gitInvocation(args)`: the subcommand, its arguments and every `-C`
  directory, after git's own options; `sub` is empty when the subcommand
  comes from a shell expansion; `null` when there is no subcommand.
  - `args`: the words after `git`.
- `isLong(text, name)`: whether `text` is the long option `name` or an
  abbreviation git accepts, with or without `=value`.
  - `text`: an argument.
  - `name`: the full option.
- `broadSpec(text)`: whether a path names no file or folder of its own:
  only `.`, `..`, `*`, `?` and dots after any `:/` or `:(…)` prefix.
  - `text`: a path argument.
- `isExclusion(text)`: whether a path is an exclusion (`:!x`, `:^x`,
  `:(exclude)x`).
  - `text`: a path argument.
- `addRequest(args, piped)`: what a `git add` asks for: the broad form it
  uses (`-A`, `--all`, `-u` or `--update` with no literal path that names
  something, a `broadSpec` path, or nothing but exclusions), whether it is
  a dry run (the last of `-n`, `--dry-run` and `--no-dry-run` wins) or
  forced, whether it takes tracked changes only (`update`), its paths, and
  why its paths are unknown (`xargs`, `--pathspec-from-file`, an
  interactive add that names no path).
  - `args`: the words after `add`.
  - `piped`: from `invocation`.
- `broadPath(dir, paths)`: the first absolute or `..` path that resolves
  to the working directory or a folder above it, or `null`.
  - `dir`: the working directory of the add.
  - `paths`: from `addRequest`.
- `commitRequest(args)`: whether a `git commit` takes every tracked change
  (`-a`, `--all`, a short cluster holding `a` before any value flag) and
  the paths it names.
  - `args`: the words after `commit`.
- `runGit(args, cwd)`: git's stdout, or `null` when git fails or times out
  (10 s). Never throws. Runs `git` with `GIT_SAFETY` first, with
  `GIT_OPTIONAL_LOCKS=0` and `GIT_TERMINAL_PROMPT=0`.
  - `args`: git arguments.
  - `cwd`: the working directory.
- `nameList(output)`: the paths of a `-z` name list; empty for `null`.
  - `output`: git's output.
- `secretReason(file, read)`: why a path looks like a secret, or `null`.
  Matches `.env`, `.envrc` and `.env.*` (examples excepted), `*.pem`,
  `*.key`, `credentials*.json`, `id_rsa*` / `id_dsa*` / `id_ecdsa*` /
  `id_ed25519*` (not `.pub`), and an `.npmrc` whose content sets
  `_authToken`, `_auth` or `_password`.
  - `file`: the repository-relative path.
  - `read`: returns the content of a path, or `null`.
- `globToRegExp(glob)`: a matcher for `*`, `**`, `?` and `{a,b}` over
  repository-relative paths.
  - `glob`: the pattern.
- `escapeRegExp(text)`: `text` with regular-expression characters escaped.
  - `text`: literal text.
- `blockedGlobs(root)`: the string literals of `commitHygiene.blocked` in
  the config file, read as text and never executed; `DEFAULT_BLOCKED` when
  the file, the key or the array is missing.
  - `root`: the repository root.
- `realpath(dir)`: the real path of `dir`, symlinks resolved; `null` when it
  does not exist.
  - `dir`: a path.
- `toplevel(cwd)`: the real path of the repository's top level; `null`
  outside a git repository.
  - `cwd`: a directory inside the repository.
- `topOf(dir, context)`: `toplevel(dir)`, asked once per directory.
  - `dir`: a directory.
  - `context`: holds the answers.
- `stagedNames(top)`: the staged added, copied, modified or renamed paths,
  from `diff-index --cached` against `HEAD` (every index entry before the
  first commit). It compares the index with `HEAD` only and never reads the
  working tree, so no filter or diff driver runs.
  - `top`: the repository's top level.
- `trackedChanges(dir, specs)`: the tracked files changed in the working
  tree, from `git diff --name-only`, limited to `specs` when given; `null`
  when git fails. It reads the working tree, where a repository's filters
  run, so it is called only in the session project's own repository.
  - `dir`: the directory the paths are relative to.
  - `specs`: git paths; empty for every change.
- `readWorking(top, file)`: a working-tree file's text, or `null`.
  - `top`: the repository's top level.
  - `file`: the repository-relative path.
- `anchored(file)`: `file` with the symlinks of its folder resolved, so a
  path typed through a symlinked directory compares equal to the
  repository's real path; unchanged when the folder does not exist.
  - `file`: an absolute path.
- `pathKind(file, word)`: what an added path is: a `file` (a symlink
  included), a `folder`, a `pattern` (a `:` path, or one that does not
  exist and holds `*`, `?` or `[`), or `missing`.
  - `file`: the absolute path.
  - `word`: the argument.
- `addedFiles(add, top, own)`: the repository-relative files a `git add`
  earlier in the command would stage, and the first reason they cannot all
  be known (see "Staging and committing in one command").
  - `add`: the add, with its directory, the program that ran before it
    and the files the command makes. A path that does not exist yet is a
    file name when nothing ran before the add or the command made it.
  - `top`: the repository's top level, `null` when there is none.
  - `own`: says whether that is the session project's repository; asked only when a folder or
    a pattern is named, so a chain of named files costs no extra git call.
- `findings(top, sources)`: the files that look like secrets or match a
  blocked glob, each listed once with its reason and its source's note.
  - `top`: the repository's top level.
  - `sources`: file lists with the reader for their content.
- `commitDenial(dir, request, context)`: the refusal for a `git commit`,
  or `null`. Checks the staged files (content read with `cat-file blob`,
  which applies no filter), the tracked changes for `commit -a` and for
  named paths, and the files of every earlier `git add` in the same
  repository. A file that looks like a secret is reported before a chain
  that cannot be known.
  - `dir`: the directory of the commit.
  - `request`: from `commitRequest`.
  - `context`: the adds seen so far and the session's project. The
    unstaged checks read the working tree, so they run only when the
    repository is the project's own; anywhere else `commit -a` is checked
    for staged files only and named paths by name.
- `addMessage(form)`: the refusal for blanket staging.
  - `form`: the flag or path that was refused.
- `chainMessage(problem)`: the refusal that asks for two calls.
  - `problem`: why the add cannot be known.
- `directoryMessage()`: the refusal for a commit in an unknown directory.
- `literalMessage(problem)`: the refusal that asks for the git command to
  be written literally.
  - `problem`: what the hook could not read.
- `commitMessage(findings)`: the refusal listing every offending file and
  how to unstage it.
  - `findings`: from `findings`.
- `expand(word, scope, context)`: the text of a word: its own when it is
  literal, the resolved path when it matches `HERE` and the directory is
  known, else `null`.
  - `word`: the word.
  - `scope`: the working directory and whether it is known.
  - `context`: asked for the repository's top level.
- `settle(word, scope, context)`: the word made literal when `expand`
  resolves it; the word itself otherwise.
  - `word`: the word.
  - `scope`: as for `expand`.
  - `context`: as for `expand`.
- `changeDir(scope, name, args, context)`: applies `cd`, `pushd` or `popd`
  to the scope. A target built by the shell that `expand` cannot resolve
  makes the directory unknown until an absolute path follows.
  - `scope`: the current scope, changed in place.
  - `name`: `cd`, `pushd` or `popd`.
  - `args`: its arguments.
  - `context`: for `expand`.
- `shellMode(args)`: where a shell takes its script from: the word after
  its options with `-c` (`command`; `--` and `-o <option>` are skipped),
  its stdin with `-s` or no operand (`stdin`), or a script file (`file`).
  - `args`: the words after the shell.
- `outputText(step)`: what a command prints, when the hook can tell:
  `echo` and `printf` with their arguments (escapes decoded, `%s` filled
  in), `cat` of its own heredoc or here-string; `null` otherwise.
  - `step`: the command.
- `inputText(step)`: the text a command reads on stdin: its heredoc or
  here-string, else its feeder's `outputText`; `null` when unknown.
  - `step`: the command.
- `producedText(word)`: the output of a word that is exactly one `$( … )`
  or `<( … )` whose commands all have an `outputText`; `null` otherwise.
  - `word`: the word.
- `fileText(step, file)`: the script behind a script path: the stdin text
  for `STDIN_FILES`, the output of a process substitution, else `null`
  (a real file is not read).
  - `step`: the command.
  - `file`: the path word.
- `shellText(step, mode)`: the script a shell runs, or `null`.
  - `step`: the command.
  - `mode`: from `shellMode`.
- `scriptText(step, name, args)`: the script a command runs and whether
  it runs in the current shell (`own`): a shell's script, the words of
  `eval`, the file of `source` / `.`, the action of `trap`; `null` for
  any other program and for a script the hook cannot read.
  - `step`: the command.
  - `name`: the program.
  - `args`: its arguments.
- `creations(name, args)`: the files `touch` and `tee` are asked to make;
  empty for any other program.
  - `name`: the program.
  - `args`: its arguments.
- `noteCreated(words, dir, known, context)`: records literal paths as
  files the command makes.
  - `words`: the paths.
  - `dir`: the directory they are relative to.
  - `known`: whether that directory is known; a relative path is skipped
    when it is not.
  - `context`: holds `created`.
- `moveTargets(args, dir)`: the absolute new paths of the files a
  `git mv` moves: the target itself, or a path inside it when it is a
  folder or several sources are named. A source that is a folder or does
  not exist gives nothing.
  - `args`: the words after `mv`.
  - `dir`: the directory of the command.
- `pendingAdd(request, dir, known, context)`: an add to check at the next
  commit, with the state of the command when it ran.
  - `request`: from `addRequest`.
  - `dir`: its directory.
  - `known`: whether the directory is known.
  - `context`: the shared state.
- `namedAdd(paths, dir, known, context)`: a `pendingAdd` of plain paths,
  for `git mv` and `git update-index`.
  - `paths`: the paths.
  - `dir`: their directory.
  - `known`: whether the directory is known.
  - `context`: the shared state.
- `gitStep(step, invocation, scope, context)`: decides one git command:
  refuses a subcommand it cannot read and a broad add, remembers a named
  add, the new names of a `git mv` and the paths of a `git update-index`,
  checks a commit, and names the subcommand as the last writer after any
  one outside `READ_ONLY`.
  - `step`: the command.
  - `invocation`: from `invocation`.
  - `scope`: the current scope.
  - `context`: the state shared by the whole command.
- `runStep(step, scopes, context)`: decides one command: records its
  redirect targets, follows a directory change, hands git to `gitStep`,
  refuses an unknown program whose arguments read like a `STAGING`
  subcommand, walks the script of `scriptText`, records what `touch` and
  `tee` make, and names a program outside `INERT` as the last writer.
  - `step`: the command.
  - `scopes`: the scope stack.
  - `context`: the shared state.
- `walk(steps, scopes, context)`: the first refusal among the steps, or
  `null`; `open` and `close` push and pop a copy of the scope, so a `cd`
  inside a subshell ends with it.
  - `steps`: from `scan`.
  - `scopes`: the scope stack.
  - `context`: the shared state.
- `check(command, startCwd, projectDir)`: the first refusal in the
  command, or `{ deny: false }`.
  - `command`: the full Bash command.
  - `startCwd`: the session's working directory.
  - `projectDir`: the session's project directory (default `startCwd`).
- `mentionsGit(command)`: whether the command can spell `git`: the text
  holds it once quotes, backslashes and line continuations are removed,
  or it holds a `$'…'` string with a numeric escape. Any other command is
  let through without being scanned.
  - `command`: the full Bash command.
- `decide(raw, fallbackCwd)`: `check` for a Bash hook payload that
  `mentionsGit`, with `CLAUDE_PROJECT_DIR` as the project directory when
  set; `{ deny: false }` for anything else.
  - `raw`: the stdin text.
  - `fallbackCwd`: used when the payload has no `cwd`.
- `main()`: checks the Node version, reads stdin, decides, exits 2 with
  the reason, 1 on an old Node, or 0.
- `isEntry(argv1, moduleUrl)`: whether this file is the script Node was
  started with, comparing real paths, so the hook still runs when the
  project or `.claude` is reached through a symlink.
  - `argv1`: `process.argv[1]`.
  - `moduleUrl`: `import.meta.url`.

## Limits

The hook reads the command's text; it does not run a shell. It stops
mistakes, not someone set on getting around it. These still pass:

- **git aliases and configured commands**: `git ci`, `git -c alias.x=… x`,
  `git config alias.x …` followed by `git x`.
- **Programs that run git themselves**: a script file (`bash run.sh`,
  `./stage.sh`, also one the same command writes), `make`, a package
  script, `find -exec git add {} +`, a commit wizard or an editor, and a
  wrapper the hook does not know (`flock`, `setsid`, `watch`, `parallel`,
  `su -c`, `script -c`, `env -S`).
- **Interpreters, other shells and remote commands**: `python -c`,
  `node -e`, `perl -e`, `ruby -e`, `fish -c`, `pwsh`, a shell named by a
  variable (`$SHELL -c '…'`), a remote shell (`ssh host '…'`) and a
  command run inside a container.
- **A script the command does not spell out**: a shell fed by a file
  (`bash < run.sh`, `cat run.sh | bash`), by a download (`curl … | sh`),
  by any program other than one `echo`, `printf` or `cat <<EOF`, or by a
  pipeline of several; `source <file>`; and a `-c`, `eval` or stdin
  script that comes from a variable or from another program
  (`bash -c "$CMD"`, `eval "$(tool)"`).
- **Functions and aliases**: a function body is scanned where it is
  defined, as if it ran there, and its calls are not followed; a function
  or an alias defined in an earlier call or a profile (`ga`) is not seen.
- **Variables**: a command that never spells `git` is not scanned, so a
  program held in a variable set outside the command (`$G add -A`)
  passes, and so does a command whose program and subcommand are both
  expansions (`$G $SUB -A`). A flag or a path from an expansion
  (`git add $FLAGS`, `git add "$FILE"`) is allowed in a lone `git add`
  (the next commit checks the index) and refused in a chain.
- **Named folders and patterns**: `git add src` and `git add '.e*'` name
  something, so a lone add is allowed whatever is under them; the commit
  checks what they staged.
- **Other ways to stage or commit**: `git rm --cached`, `git apply
--cached`, `git update-index --cacheinfo` / `--index-info` / `--stdin`,
  `git read-tree`, `git stash pop --index`, `git checkout <tree> --
<path>` or `git restore --staged --source` followed by a commit in the
  same command (a commit in a later call sees their result in the index),
  and the commits other subcommands make themselves (`merge`, `pull`,
  `rebase`, `cherry-pick`, `revert`, `am`, `commit-tree`).
- **Names, not content**: a file is judged by its name, so a secret
  copied to another name (`cp .env.local notes.txt`) or pasted into a
  source file passes, and a file the same command makes is checked by name
  only. An `.npmrc` is read when the hook runs, so one rewritten earlier
  in the same command is read too early.
- **Repository selection**: `--git-dir`, `--work-tree`, `GIT_DIR`,
  `GIT_WORK_TREE`, `GIT_INDEX_FILE` and `env -C` are not followed; the
  repository of the working directory is checked instead. Only `cd`,
  `pushd`, `popd` and `git -C` move the working directory.
- **Control flow**: every branch of an `if`, a loop or a `case` is read
  as if it ran, in the order it is written; a `trap` action is checked
  where it is set.
- **Outside the session's project**: no working tree is read, so
  `commit -a` is checked for staged files only, and a chain that names a
  folder is refused rather than listed.
- **Node**: the hook needs Node `MIN_NODE` or later on the `PATH`. On an
  older Node that can load it, it says so on every Bash command and checks
  nothing; when `node` is missing, Claude Code reports the hook error.

## Security

Never executes project code: `house.config.mjs` is read as text. The hook
runs before the user approves a command, and a command may point it at any
directory (`cd`, `git -C`), including a downloaded repository whose
`.git/config` is hostile. So every git call turns `core.fsmonitor` off, and
outside the session project's own repository it uses only plumbing that
never reads the working tree (`rev-parse`, `diff-index --cached`,
`ls-files`, `cat-file blob`) plus `lstat` on named paths. The checks that
must read the working tree (`commit -a`, a commit's named paths, a folder
or pattern added in the same command) run only in the session project's
own repository. Reads content only for `.npmrc`. Prints file paths, never
file content. Never runs any part of the command and never opens a script
it names: a script is scanned only when the command itself spells it out,
and the one substitution the hook resolves, `$(git rev-parse
--show-toplevel)`, is answered by its own git call with the options above.

## Tests

`commit-hygiene.test.mjs` (`node --test`) runs the script on hook payloads
against throwaway repositories in the OS temp directory: every blanket
`add` and `stage` form refused (`-A`, `--all`, `-u`, `--update`, `.`,
`..`, `:/`, `*`, `"*"`, the repository's own path, `"$PWD"`, `~+`,
exclusions only, `-n` undone by `--no-dry-run`) on its own and inside a
subshell, a brace group, a function body, a substitution (also in `${…}`,
`$(( … ))` and an unquoted heredoc body), `bash -c`, `bash -c --`,
`sh -c`, `eval`, `trap`, `if`, `for`, `while`, after `env`, `time`,
`sudo`, `command`, `exec`, `timeout`, assignments, comments, heredocs and
here-strings, behind a quoted, escaped or `$'…'` program name or flag,
and in a script a shell reads from a heredoc, a here-string, a piped
`echo`, `printf` or `cat <<EOF`, `-s`, `/dev/stdin` and `<( … )`; an
unknown program or subcommand (`$G add`, `git $SUB`, `xargs git`) sent
back for a literal command; named adds, `-u` and `-A` with a named path,
dry runs, quoted text, quoted heredoc text, a script file with a
here-string, `$PM run build` and `"$HOME/bin/pnpm" add` allowed; secrets
and default and configured data globs refused with every file named; the
same commit refused behind each of those prefixes, groups and shells and
allowed when clean; a commit in an unknown directory, and one behind
`$PWD` or `$(git rev-parse --show-toplevel)` checked; tracked paths named
by a commit; an add and a commit in one command refused by name (also for
a file made by `touch`, a redirect, `tee`, a heredoc or `git mv`, and for
`git update-index`), by folder and by pattern, allowed when clean (also
for a new file the command makes), and sent to two calls, with the
program named, when the add cannot be known; `add -u` checked for tracked
changes only; ignored files listed only with `-f`; adds counted for their
own repository only; `.env.example`, public keys and token-free `.npmrc`
allowed; `cd` and `-C` followed; `commit -a` checking tracked changes in
the project's own repository only; heredoc messages; other tools,
malformed input and commands that cannot spell `git` ignored; an old Node
reported with exit 1; a hostile repository whose fsmonitor and
clean-filter programs never run, also for a chained add; the script
reached through a symlinked directory; and the scanner (feeders, inputs,
outputs, nested substitutions, `ansiC`), `invocation`, `gitInvocation`,
`shellMode`, `outputText`, `inputText`, `producedText`, `expand`,
`settle`, `creations`, `moveTargets`, `addRequest`, `broadSpec`,
`broadPath`, `commitRequest`, `globToRegExp`, `mentionsGit` and
`blockedGlobs` directly.
