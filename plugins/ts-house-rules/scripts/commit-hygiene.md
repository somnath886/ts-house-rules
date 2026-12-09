# commit-hygiene.mjs

**Status: shelved in 0.6.1, not installed.** Reviews found bypasses and a
program-execution path in this hook. The plugin no longer registers it, the
installer no longer copies it (and removes it from older installs), and the
published package no longer contains it. It stays here, with its tests, for
the fix round; everything below describes the script as it is.

Layer: `plugins/ts-house-rules/scripts` (node, no dependencies). The
PreToolUse hook the plugin registered for the Bash tool up to 0.6.0. It refuses blanket
staging, a commit whose files look like secrets or real-data samples, and a
command whose staging it cannot read, and lets every other command through.
It reads the command's text; it never runs the command.

| Command                                                                                | Result                                                                   |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `git add` / `git stage` with `-A`, `--all`, `-u`, `--update` and no named path         | refused                                                                  |
| `git add .`, `..`, `./`, `:/`, `"$PWD"`, a path that is the working directory or above | refused                                                                  |
| `git add *`, `"*"`, `./*`, `**/*`, only exclusions (`:!dist`), `.` with exclusions     | refused                                                                  |
| `git add <named paths>`, `git add "src/*.ts"`, `git add -u src`, `git add -A src`      | allowed                                                                  |
| `git add -n …`, `git add --dry-run …` (unless `--no-dry-run` follows)                  | allowed: nothing is staged                                               |
| `git add .env` alone                                                                   | allowed: the later `git commit` is checked against the index             |
| `git commit`                                                                           | the staged list is checked                                               |
| `git commit -a`, `git commit <paths>`                                                  | also the tracked changes (all, or under the paths)                       |
| `git add <named paths> … git commit` in one command                                    | the named paths are checked as if staged, or the hook asks for two calls |
| `git commit` after `cd "$DIR"` or `git -C "$DIR"`                                      | refused: the repository is unknown                                       |
| `$G add …`, `$(echo git) commit`, `git $SUB …`, `… \| xargs git`                       | refused: write the git command literally                                 |
| a git command held as data, and a program or script the hook cannot read               | refused: write the git command literally                                 |
| a shell, `eval` or `source` given text from `base64 -d`, `xxd -r`, `rev`, …            | refused: the text exists only when the command runs                      |

`-A` and `-u` with a named path stage only under that path (`git add -A
src` is what `git add src` does; `git add -u src` leaves untracked files
out), so they are treated as the named add they are. The last of `-n`,
`--dry-run` and `--no-dry-run` wins, as in git. A lone `git add <named
paths>` is allowed even for a file the commit check would refuse (`git add
.env`): the next `git commit` call is checked against the index. Only
staging and committing in one command needs the hook to know exactly what
was staged.

### What the hook reads

The same checks apply wherever a command sits, because the hook follows
what the shell would run:

- Shell syntax: `&&`, `||`, `;`, `|`, `&`, newlines, subshells, brace groups,
  command and process substitution, backticks, `${…}` and `$(( … ))`,
  here-documents (an unquoted body is expanded), here-strings, simple brace
  words (`src/{a,b}.ts`), and quoted, escaped or `$'…'` program names and
  flags (`g"i"t`, `$'\x67it'`, `git add $'\x2dA'`).
- Flow: `cd`, `pushd` and `popd`; variables set once with a known value;
  positional parameters; arrays (as held text); shell functions (the body is
  replayed at each call with its arguments); loops (the body is walked
  twice); `trap` text (walked at the end); `if`, `then`, `else`, `do`,
  `while`, `until` and `!`.
- Programs that run a command: `bash -c`, `sh -c`, `zsh -c`, `eval`, a shell
  fed by a here-document, a here-string or a pipe, `source`, `xargs`,
  `find -exec`, `parallel` and other carriers (`env`, `sudo`, `nice`,
  `timeout`, `npx`, …), and shell aliases.
- git: aliases (`-c alias.x=…`, `git config alias.x …`, including `!`
  aliases and their arguments), the dashed forms (`git-add`, `git-commit`),
  subcommands that run commands (`rebase --exec`, `bisect run`, `submodule
foreach`, `filter-branch`), hooks the command writes (`.git/hooks/*`,
  `.husky/*`), `core.hooksPath`, `include.path`, `help.autocorrect`, and
  changes to `PATH`, `--exec-path` and `GIT_EXEC_PATH`.
- Inline code: for python, node (and bun, tsx, ts-node, deno), perl, ruby,
  php, lua, awk, Rscript, osascript and a few other runners, the code given
  with `-c`, `-e`, a here-document or stdin, or in a script file. The hook
  tokenises it, finds string and list literals that form a git command
  (`"git add -A"`, `["git","add","-A"]`, joined strings, a list that starts at
  the subcommand with the program in a variable) and checks them as if typed.
  Code is examined only when it can start a program, so `print("git add -A")`
  is not refused. A file the code loads (`do "./s.pl"`, `-r`, `-m module`,
  `import`) is followed when the same command wrote it.
- Files on disk, read safely (regular files only, size-capped, never a FIFO
  or a device): script files the command runs (`sh x.sh`, `./x.sh`,
  `python3 x.py`, a file named by `source`), files the command writes
  earlier in the same command (the hook tracks their text), `.npmrc` and
  `house.config.mjs`.

## Refusals and what to do instead

| The message starts                                             | Why                                                                                                                                                  | Do instead                                                                                                                        |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `Blanket staging refused`                                      | the add names nothing of its own (first three rows above)                                                                                            | `git add <path> …`; `git add -u <path>` for tracked changes only                                                                  |
| `Commit refused` … `look like secrets` / `matching … blocked`  | a staged, tracked or just-added file has a secret's name or matches a data glob                                                                      | unstage it, or leave it out of the add; if the match is wrong, rename the file or change `commitHygiene.blocked` (ask first)      |
| `Commit refused: this command stages and commits in one call`  | the hook cannot list what the add stages; the reason is in brackets (see the next section)                                                           | name files instead of a folder, or run the add, review `git diff --cached --name-only`, and commit in a second call               |
| `Commit refused: the hook cannot tell which repository`        | the commit's directory comes from a variable or a substitution, or a link made earlier in the command may redirect the path                          | write the path out (`cd <path>`, `git -C <path>`); `$PWD` and `"$(git rev-parse --show-toplevel)"` are understood                 |
| `Command refused: the hook cannot tell what this command runs` | the program is an expansion and its arguments read like `git add`, `stage` or `commit`; or git's subcommand is an expansion or comes from `xargs`    | write `git add …` / `git commit …` literally; if the program is not git (`$PM add some-package`), write its name out the same way |
| `Command refused: the hook cannot tell what this command runs` | the held and blind rule (below), a decoded script, a nesting depth over 200, more than 20,000 steps, more than 20 seconds of work, or a hook failure | write the git command literally, as its own call; put the script in a file in an earlier call; split a very long command          |

The held and blind rule: the command holds a `git add`, `git stage` or
`git commit` as data (a variable's value, an argument or the stdin of a
program that is not git, an array, a defined function) and also runs
something the hook cannot read: a program named by an expansion or a glob, a
script file that is missing, dynamic or written with unknown content, a
script that arrives through a pipe from an unknown program, what `find` or
`xargs` hands to an interpreter as the script, inline code that starts
another program without mentioning git, or a shell start-up file (`ENV`,
`BASH_ENV`, `ZDOTDIR`). The data might be what the unreadable part runs, so
the command is refused. Neither half alone is refused.

Decoded scripts: a shell, `eval` or `source` given text from `base64 -d`,
`base32 -d`, `xxd -r`, `uudecode`, `openssl enc -d` or `rev` (through a pipe,
a command substitution, or a file written from one) is refused, because the
text exists only when the command runs.

Fail-closed limits: nesting deeper than 200, more than 50,000 `$`
expansions in one scan, more than 20,000 scanned steps, function calls
nested more than 4 deep or more than 20 seconds of work refuse the command. An unexpected exception
refuses the command when its text mentions git, and allows it otherwise.

Refused on purpose even though they can be harmless, because the hook would
have to guess. In every case, stage named paths in one call and commit in
the next:

- paths that come from `xargs`, `find -exec` or a loop variable, followed by
  a commit in the same command (`find . -name '*.ts' | xargs git add && git
commit`);
- an add of a path that does not exist yet, after a program that may create
  it as a folder, followed by a commit (`pnpm build && git add dist && git
commit`); a folder or pattern added and committed after any program outside
  `INERT` and `READ_ONLY` has run (`pnpm lint && git add src && git commit`);
  a named file made by anything but `touch`, a redirect, `tee` or `git mv`
  (`cp a.ts b.ts && git add b.ts && git commit`);
- exclusion pathspecs combined with `.` (`git add . ':!x'` is still blanket);
- staging and committing in a directory that is not a repository yet;
- a code helper whose git subcommand is computed (`def git(*args):
run(["git", *args])`) when the code also contains add or commit literals;
- a repository chosen through a variable (`REPO=…; git -C "$REPO" commit`),
  `git $FLAGS status`, and prose that holds `` `git add -A` `` or `$(git add
-A)` in a heredoc whose delimiter is not quoted (the shell would run it:
  write `<<'EOF'`).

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
- a **simple brace word** (`src/{a,b}.ts`) is expanded into its names first;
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
  other shell expansion (`$FILES`, `$( … )`, a brace word that is not
  simple, `~user`), from `xargs`, `find -exec`, a loop variable or
  `--pathspec-from-file`, when the add is interactive (`-i`, `-p`, `-e`)
  and names no path, when a folder or pattern is named and another program
  runs earlier in the command (it may write into the folder; the message
  names the program), when a named path does not exist yet and another
  program runs first (it may become a folder), when a folder or pattern is
  in a repository other than the session's own (the hook does not read a
  working tree there), and when the repository does not exist yet.

Checking the named paths was chosen over refusing every chain because it
is exact where the hook can be exact (a name needs no file, and git lists
a folder the same way `git add` reads it) and the two-call fallback covers
the rest; refusing every chain would cost one more call on every commit
for no gain in the common case of named files.

## `CommitHygiene`

Reads the hook's stdin JSON, scans the Bash command into simple commands,
follows the flow the shell would (directories, variables, functions, loops,
scripts, aliases), and decides. A refusal exits 2 with the reason on stderr;
a Node older than `MIN_NODE` exits 1 with a message (the command still
runs); malformed input, another tool or a directory that is not a git
repository exits 0. An unexpected error exits 2 when the command mentions
git (`failure`) and 0 otherwise. All state of one check is in a `Context`;
the class holds only constants and `started`, the start time of the
current check.

```ts
class CommitHygiene {
  static started: number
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
  static SCRIPT_MAX: number
  static REMOTE: Set<string>
  static CARRIER_FLAGS: Map<string, string[]>
  static JOINERS: Set<string>
  static FILE_TOOLS: Set<string>
  static PROSE_FILES: RegExp
  static OTHER_RUNNERS: Set<string>
  static EXTENSIONS: Map<string, string>
  static SUPPLIERS: Set<string>
  static INTERPRETERS: Interpreter[]
  static CONFIG_ENV: RegExp
  static COMMAND_ENV: RegExp
  static STARTUP_ENV: RegExp
  static HOOK_FILE: RegExp
  static STAGING_TEXT: RegExp
  static DECODES: RegExp
  static RUNS_FILES: RegExp
  static TOO_DEEP: string
  static OVERLOAD: string
  static SLOW: string
  static MAX_DEPTH: number
  static MAX_STEPS: number
  static MAX_SCANS: number
  static MAX_CALLS: number
  static scanned: number
  static MAX_MS: number
  static LOADS: RegExp
  static EXEC_SUBS: Set<string>
  static ALIASABLE: Set<string>
  static CONFIG_FILE_PATH: RegExp
  static PROBES: Set<string>
  static DECLARERS: Set<string>
  static OPENERS: Set<string>
  static CLOSERS: Set<string>
  static STDIN_FILES: Set<string>
  static STAGING: Set<string>
  static ANSI_C: Record<string, string>
  static HERE: RegExp
  static INERT: Set<string>
  static READ_ONLY: Set<string>
  static GIT_COMMANDS: Set<string>
  static nodeProblem(version: string): string | null
  static scan(command: string): Step[]
  static blank(): RawWord
  static scanCommands(state: ScanState, closer: string | null): void
  static scanRedirect(
    state: ScanState,
  ): "in" | "out" | "append" | "dup" | "heredoc" | "tabdoc" | "string"
  static scanNested(state: ScanState, word: RawWord, closer: string, start: number): void
  static scanBackticks(state: ScanState, word: RawWord): void
  static scanArray(state: ScanState, word: RawWord): void
  static opensArithmetic(words: Word[]): boolean
  static scanDouble(state: ScanState, word: RawWord): void
  static scanDollar(state: ScanState, word: RawWord, quoted: boolean): void
  static scanInside(state: ScanState, quoted?: boolean): void
  static scanBraced(state: ScanState, quoted?: boolean): void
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
  static globMatches(glob: string, name: string): boolean
  static braces(word: Word): Word[]
  static splitCommandLine(value: string): string[]
  static splitStrings(options: Word[]): string[]
  static gitInvocation(args: Word[]): GitInvocation | null
  static isLong(text: string, name: string): boolean
  static broadSpec(text: string): boolean
  static isExclusion(text: string): boolean
  static addRequest(args: Word[], piped?: boolean | string): AddRequest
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
  static directoryMessage(linked?: boolean): string
  static literalMessage(problem: string): string
  static commitMessage(findings: { secrets: string[]; data: string[] }): string
  static variable(name: string, scope: Scope, context: Context): string | null
  static resolved(word: Word, scope: Scope, context: Context): Word[]
  static assign(word: Word, certain: boolean, scope: Scope, context: Context): boolean
  static noteName(name: string, value: string, context: Context): void
  static forget(names: string[], scope: Scope, context: Context): void
  static forgetAll(scope: Scope, context: Context): void
  static noteVariables(
    step: CommandStep,
    name: string,
    args: Word[],
    scope: Scope,
    context: Context,
  ): void
  static expand(word: Word, scope: { dir: string; known: boolean }, context: Context): string | null
  static settle(word: Word, scope: { dir: string; known: boolean }, context: Context): Word
  static changeDir(scope: Scope, name: string, args: Word[], context: Context): void
  static shellMode(args: Word[]): ShellMode
  static outputText(
    step: CommandStep,
    scope?: Scope | null,
    context?: Context | null,
  ): string | null
  static inputText(step: CommandStep, scope?: Scope | null, context?: Context | null): string | null
  static producedText(word: Word, scope?: Scope | null, context?: Context | null): string | null
  static fileText(
    step: CommandStep,
    file: Word,
    scope?: Scope | null,
    context?: Context | null,
  ): string | null
  static stdinText(step: CommandStep, scope?: Scope | null, context?: Context | null): string | null
  static shellText(
    step: CommandStep,
    mode: ShellMode,
    scope?: Scope | null,
    context?: Context | null,
  ): string | null
  static diskText(file: string): string | null
  static isFile(file: string): boolean
  static committed(file: string, text: string): boolean
  static place(word: Word, scope: Scope): string | null
  static scriptFile(word: Word, scope: Scope, context: Context): string | null
  static noteWritten(
    step: CommandStep,
    name: string,
    args: Word[],
    scope: Scope,
    context: Context,
  ): void
  static scriptText(
    step: CommandStep,
    name: string,
    args: Word[],
    scope?: Scope | null,
    context?: Context | null,
  ): { text: string; own: boolean } | null
  static creations(name: string, args: Word[]): Word[]
  static noteCreated(words: Word[], dir: string, known: boolean, context: Context): void
  static moveTargets(args: Word[], dir: string): string[]
  static pendingAdd(request: AddRequest, dir: string, known: boolean, context: Context): PendingAdd
  static namedAdd(paths: Word[], dir: string, known: boolean, context: Context): PendingAdd
  static quoted(text: string): string
  static aliasValue(
    git: GitInvocation,
    dir: string,
    known: boolean,
    context: Context,
  ): string | null | undefined
  static noteAlias(
    args: Word[],
    dir: string,
    known: boolean,
    scopes: Scope[],
    context: Context,
  ): Decision | null
  static configDenial(
    config: Word & { env: boolean },
    dir: string,
    known: boolean,
    scopes: Scope[],
    context: Context,
  ): Decision | null
  static autocorrects(git: GitInvocation, dir: string, context: Context): boolean
  static onPath(sub: string): boolean
  static externalDenial(git: GitInvocation, scopes: Scope[], context: Context): Decision | null
  static execDenial(
    step: CommandStep,
    args: Word[],
    scopes: Scope[],
    context: Context,
  ): Decision | null
  static hookDenial(scopes: Scope[], context: Context): Decision | null
  static physical(base: string, text: string): string
  static aliasStep(
    step: CommandStep,
    invocation: Invocation,
    git: GitInvocation,
    value: string,
    place: { dir: string; known: boolean },
    scopes: Scope[],
    context: Context,
    depth: number,
  ): Decision | null
  static gitStep(
    step: CommandStep,
    invocation: Invocation,
    scopes: Scope[],
    context: Context,
    depth?: number,
  ): Decision | null
  static interpreter(name: string): Interpreter | null
  static inlineCode(spec: Interpreter, args: Word[]): InlineCode
  static codeTokens(code: string, spec: Interpreter | string): CodeToken[]
  static joiner(token: CodeToken | undefined): boolean
  static codeArguments(tokens: CodeToken[], from: number): { words: string[]; end: number }
  static codeCommands(code: string, spec: Interpreter | string): string[]
  static walkCode(
    codes: string[],
    spec: Interpreter | string,
    scopes: Scope[],
    context: Context,
    gated?: boolean,
    staged?: boolean,
  ): Decision | null
  static namedDenial(
    code: string,
    active: boolean,
    scopes: Scope[],
    context: Context,
  ): Decision | null
  static fileDenial(text: string, file: string, scopes: Scope[], context: Context): Decision | null
  static supplied(name: string, args: Word[], appends: boolean): boolean
  static take(context: Context): string | null
  static blind(context: Context, unread: string | null | undefined): Decision | null
  static holds(text: string): boolean
  static noteHeld(step: CommandStep, name: string, context: Context): void
  static noteShellAlias(args: Word[], context: Context): void
  static define(steps: Step[], at: number, context: Context): number
  static callFunction(
    name: string,
    args: Word[],
    scopes: Scope[],
    context: Context,
  ): Decision | null
  static codeDenial(
    step: CommandStep,
    spec: Interpreter,
    args: Word[],
    scopes: Scope[],
    context: Context,
  ): Decision | null
  static programDenial(invocation: Invocation, scopes: Scope[], context: Context): Decision | null
  static shebang(text: string): string | null
  static carried(
    step: CommandStep,
    name: string,
    args: Word[],
    scopes: Scope[],
    context: Context,
  ): Decision | null
  static walkText(
    text: string,
    scopes: Scope[],
    context: Context,
    own?: boolean,
    args?: Word[],
  ): Decision | null
  static fromFile(denial: Decision | null, context: Context): Decision | null
  static leading(words: Word[]): Word[]
  static runStep(raw: CommandStep, scopes: Scope[], context: Context): Decision | null
  static walk(steps: Step[], scopes: Scope[], context: Context): Decision | null
  static check(command: string, startCwd: string, projectDir?: string): Decision
  static mentionsGit(command: string): boolean
  static decide(raw: string, fallbackCwd: string): Decision
  static failure(raw: string): Decision
  static main(): Promise<void>
  static isEntry(argv1: string | undefined, moduleUrl: string): boolean
}
```

`Word` is `{ text: string; dynamic: boolean; glob: boolean; refs?: Ref[];
append?: true }`: a shell word with its quotes removed and its `$'…'`
escapes decoded, whether the shell expands part of it (`$NAME`, `$( … )`,
backticks, `<( … )`, `{a,b}`, `~user`; the expansion stays in `text` as
written), and whether it holds an unquoted `*`, `?` or `[`. `refs` is set
when every expansion in the word is a plain `$NAME` or `${NAME}`: one
`Ref` `{ at, raw, name, quoted }` each (where it starts in `text`, as
written, the variable, and whether it sits in double quotes), so that
`resolved` can fill it in. `append` marks a `>>` target. `RawWord` is a
word still being scanned: `Word & { tilde: boolean; quoted: boolean; refs:
Ref[]; opaque: boolean }`, `opaque` once it holds an expansion that is not
a plain variable. `CommandStep` is `{ kind: "command"; words: Word[];
writes: boolean; outputs: Word[]; input: { text: string } | null; feeder:
CommandStep | null; source?: Word; lead?: "&&" | "||" | "|" | "&" }` and
`Step` is a `CommandStep`, `{ kind: "open"; captures?: true }` (`captures`
when a command substitution or backticks open it), `{ kind: "close" }`,
`{ kind: "arithmetic" }` (a `(( … ))` command), `{ kind: "data"; text;
names }` (an array assignment: its words as text), `{ kind: "forget"; names }`
(variables a `${…:=…}` may set) or `{ kind: "ambiguous" }` (a single quote
inside a quoted `${…}`, which shells read differently). A `CommandStep` also
has `pipes?: true` when its output feeds another command. `writes` is `true` when
the command redirects its output to anything but `/dev/null` or a file
descriptor, and `outputs` holds those targets; `input` is the text of its
heredoc or here-string; `source` is the file it reads with `<`; `feeder`
is the command whose output it reads through a pipe; `lead` is the
operator it follows, absent after `;`, a newline or at the start.
`ScanState` is `{ text, at, steps, heredocs }`. `Invocation` is `{ name:
string; args: Word[]; piped: boolean; dynamic: boolean; head: Word |
null; assigns: Word[]; scripts?: string[]; word?: Word | null; supplier?:
string }`: `head` is the program word, `assigns` the `NAME=value` words in
front of it, `scripts` the strings `env -S` splits into a command, `word`
the program word when it is a path, and `supplier` the program that
supplies a carried `git add` its paths. `GitInvocation` is `{ dirs: Word[]; configs: (Word &
{ env: boolean })[]; at: number; sub: string; args: Word[] }`: the `-C`
directories, the `-c` and `--config-env` values, and where the subcommand
sits among git's words. `ShellMode` is `{ kind: "command" | "stdin" |
"file" | "none"; word: Word | null; rest: Word[] | null; startup: boolean }`:
where the script comes from (`none` for `-n`, which only parses), the
script word, the positional parameters after it, and whether `--rcfile` or
`--init-file` names a start-up file. `Interpreter` is `{ pattern: RegExp; inline:
RegExp; attached: RegExp | null; values: string[]; stop: string[]; preload:
string[]; verb: string | null; positional: boolean; comment: string;
quotes: boolean; runs: RegExp }`: the program names, the flags whose next
word is program text, the form with the text attached to the flag, the
flags that take another value, the flags that name a module to run (the
rest are its arguments), the flags that load a file, a subcommand that takes
the text (`deno eval`), whether the first operand is the text (`awk`), the
line-comment marker, whether the language has `q()`, `%w[]` and
here-document literals, and the pattern that shows the code can start a
program (`system`, `exec`, a pipe, …). `InlineCode` is `{ codes: string[];
files: Word[]; stdin: boolean; module: string | null; loaded: string[] }`. `CodeToken` is `{ kind: "string" | "mark" | "other";
text: string }`. `Scope` is `{ dir, known, previous, stack, vars, args?, captured? }`: the
working directory, whether it is known, the one before the last `cd`, the
`pushd` stack, the variables the command has assigned (`null` for one
whose value is not known), the positional parameters of the script or
function being walked, and whether the scope is a command substitution. `AddRequest` is `{ broad: string | null;
dryRun: boolean; force: boolean; update: boolean; paths: Word[]; unknown:
string | null }`; `PendingAdd` adds `{ dir, known, unstable, created }`.
`Context` is `{ projectDir, tops, pending, created, unstable, aliases,
shellAliases, functions, lookups, written, poisoned, hookDirs, deferred,
reconfigured, hooked, startup, held, unread, opened, walking, encoded,
decoded, autocorrect, linked, ifs, live, risky, prose, nest, depth, steps,
loops, calls }`: `created` is the set of absolute paths the command makes as
files; `unstable` names the last program that may have written to the
working tree, or is `null`; `aliases` holds the git aliases the command
defines, `lookups` the ones read from git's config, `shellAliases` the
shell aliases and `functions` the shell functions (their steps); `written`
maps a file the command writes to `{ text, from, unknown? }` (the text
written, after the content of `from` on disk, and whether part of it is not
known); `hookDirs` and `hooked` record `core.hooksPath` (the folders it
names, and a value that is not literal); `deferred` holds `trap` text,
walked at the end; `startup` names a start-up variable (`ENV`,
`BASH_ENV`, `ZDOTDIR`); `held` says what holds a git add or commit as data;
`unread` says what the command runs that the hook could not read;
`walking` is the files being walked (so a file that loads itself ends);
`encoded` and `decoded` track text from a decoder; `autocorrect` is the
`help.autocorrect` value; `linked` is set by `ln`; `ifs` by a change to
`IFS`; `risky` is whether the command can spell `git` and `add`, `stage` or
`commit`; `steps`, `loops` and `calls` count the work done (`MAX_STEPS`),
the loop bodies replayed (at most 2) and the function calls open (at most 4: `calls` is the list of function names being replayed); `poisoned` is the set
of variables that are no longer trusted; `reconfigured` names what in the
command changes git's configuration; `opened` is the script file last
read; `live` is whether the text being walked can spell `git`; `prose`
is set while strings taken from program text are walked; `nest` counts
the open `if`, loop, `case`, brace and function blocks; `depth` counts
nested scripts.
`Source` is `{ files: string[]; read: (file: string) => string | null;
note: string }`. `Decision` is `{ deny: boolean; reason?: string }`.

- `started`: when the current check began (`Date.now()`), reset by `check`;
  `runGit` and `runStep` compare it with `MAX_MS`.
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
- `SHELLS`: the shells whose `-c` string, stdin script or script file is
  scanned as a command.
- `SCRIPT_MAX`: the largest script file the hook reads, in bytes
  (131072).
- `REMOTE`: programs that run their command somewhere else (`ssh`,
  `docker`, `kubectl`, …); what they carry is not read.
- `CARRIER_FLAGS`: programs that take a shell command as the value of a
  flag (`su -c`, `script -c`, `flock -c`, `nix-shell --run`, `fish -c`,
  `pwsh -Command`, …), each with those flags.
- `JOINERS`: programs whose quoted operands are shell commands (`watch`,
  `parallel`, `sem`, `hyperfine`).
- `FILE_TOOLS`: programs that only change or read the files they are given
  (`chmod`, `cp`, `mv`, `rm`, `sed`, `prettier`, `eslint`, `open`, …); a
  script the command wrote is not run as program text when one of these
  names it (`carried`).
- `PROSE_FILES`: matches the names of data and document files (`.md`, `.txt`,
  `.json`, `.html`, `.log`, `.patch`, …), which `carried` never reads as scripts.
- `OTHER_RUNNERS`: script runners the hook reads a file or stdin for:
  `tclsh`, `wish`, `expect`, `julia`, `groovy`, `elixir`, `swift`.
- `EXTENSIONS`: file extension to interpreter name (`py` to `python3`,
  `js`, `mjs`, `cjs`, `ts`, `tsx` to `node`, `rb`, `pl`, `php`, `lua`, `awk`,
  `r`), used when a file has no `#!` line.
- `SUPPLIERS`: programs that supply the paths of a `git add` they carry
  (`find`, `fd`, `parallel`).
- `INTERPRETERS`: the programs whose inline text or script file is read
  for git commands: python, node, bun, deno, perl, ruby, php, lua,
  Rscript, osascript and awk.
- `CONFIG_ENV`: the environment variables that change where git reads its
  configuration or finds its programs (`GIT_CONFIG_*`, `GIT_EXEC_PATH`,
  `HOME`, `XDG_CONFIG_HOME`, `PATH`).
- `COMMAND_ENV`: the variables whose value git or a tool runs as a command
  (`GIT_EXTERNAL_DIFF`, `GIT_EDITOR`, `GIT_SEQUENCE_EDITOR`, `GIT_PAGER`,
  `GIT_SSH_COMMAND`, `GIT_ASKPASS`, `EDITOR`, `VISUAL`, `PAGER`); a value
  that mentions git is walked.
- `STARTUP_ENV`: the variables that name a shell start-up file (`ENV`,
  `BASH_ENV`, `ZDOTDIR`).
- `HOOK_FILE`: matches a git hook path (`.git/hooks/<name>`, `.husky/<name>`).
- `STAGING_TEXT`: matches text that holds a git `add`, `stage` or `commit`.
- `DECODES`: matches a decoder (`base64 -d`, `base32 -d`, `xxd -r`,
  `uudecode`, `openssl enc -d`, `rev`).
- `RUNS_FILES`: matches text that runs another file (`source x`, `. x`,
  `sh x`, `bash x`, …); a script file without `git` is still read when it
  matches.
- `TOO_DEEP`, `OVERLOAD`, `SLOW`: the messages of the three limits (nesting,
  steps, time) that make `check` refuse.
- `MAX_DEPTH`: the deepest nesting of expansions the scanner follows, `200`.
- `MAX_STEPS`: the most simple commands one check walks, `20000`.
- `MAX_SCANS`: the most `$` expansions one scan reads before refusing the
  command as too long, `50000`; it stops text whose nesting makes the
  scanner redo work.
- `MAX_CALLS`: the most function calls open at once, `4`.
- `scanned`: the count of `$` expansions read by the current scan; `scan`
  resets it and `scanDollar` counts into it.
- `MAX_MS`: the most time one check may take, `20000` ms.
- `LOADS`: matches the words that load a file in the interpreters (`do`,
  `require`, `load`, `source`, `import`, `include`, `exec`, `eval`, …).
- `EXEC_SUBS`: git subcommands that run another command (`rebase`, `bisect`,
  `submodule`, `difftool`, `mergetool`, `filter-branch`, `for-each-repo`).
- `ALIASABLE`: subcommands in `GIT_COMMANDS` that are separate programs
  (`gui`, `citool`, `send-email`, `subtree`, …); an alias is looked up for
  them too.
- `CONFIG_FILE_PATH`: matches a git configuration file (`.gitconfig`,
  `.git/config`, `git/config`).
- `PROBES`: arguments that only ask a program about itself (`-v`,
  `--version`, `--help`, …).
- `DECLARERS`: the builtins that assign variables (`export`, `declare`,
  `local`, `typeset`, `readonly`).
- `OPENERS`, `CLOSERS`: the words that open and close a block whose
  commands may not run (`if` … `fi`, a loop … `done`, `case` … `esac`,
  `{` … `}`, `function`).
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
- `GIT_COMMANDS`: git's own subcommands. Any other subcommand is looked
  up as an alias.
- `nodeProblem(version)`: the message for a Node older than `MIN_NODE`, or
  `null`.
  - `version`: `process.versions.node`.
- `scan(command)`: the command as steps in the order the shell runs them:
  one per simple command, with `open` and `close` around a subshell, a
  command substitution and a process substitution. Quotes, escapes,
  `$'…'`, line continuations, comments, redirections and heredoc bodies
  are read the way the shell reads them. A `((` command form is tried as
  arithmetic only when a `))` closes it later in the text. A substitution inside `${…}`,
  `$(( … ))` or an unquoted heredoc body gives steps too.
  - `command`: the full Bash command.
- `blank()`: an empty word to scan into.
- `scanCommands(state, closer)`: scans commands from `state.at` to
  `closer` or the end, adding steps.
  - `state`: the scan state, advanced in place.
  - `closer`: `)` or a backtick inside a substitution, else `null`.
- `scanRedirect(state)`: reads a redirection operator and says what its
  target word is: a file read (`in`), written (`out`) or appended to
  (`append`), a descriptor
  (`dup`), a heredoc delimiter (`heredoc`, or `tabdoc` for `<<-`) or a
  here-string (`string`).
  - `state`: at the operator.
- `scanNested(state, word, closer, start)`: scans a substitution as a
  scope of its own and marks the word dynamic.
  - `state`: just inside the substitution.
  - `word`: the word the substitution is part of.
  - `closer`: `)` or a backtick.
  - `start`: where the substitution began, to keep its source in the word.
- `scanBackticks(state, word)`: reads a backtick substitution into the word:
  unescapes its body, scans it as a scope of its own (`open` with
  `captures`, its commands, `close`) and marks the word dynamic and opaque.
  Throws `TOO_DEEP` past `MAX_DEPTH` levels.
  - `state`: at the opening backtick.
  - `word`: the word the substitution is part of.
- `scanArray(state, word)`: reads an array assignment `NAME=( … )`: the
  words inside become one `data` step (the text the array holds, for the
  held rule) and the word is marked dynamic and opaque.
  - `state`: at the `(`.
  - `word`: the assignment word, `NAME=` or `NAME+=`.
- `opensArithmetic(words)`: whether a `(( … ))` is a command: `true` when
  every word before it is a `KEYWORDS` word or `for`, `while`, `until`,
  `if`, `elif`, `time`.
  - `words`: the words before the `((`.
- `scanDouble(state, word)`: reads a double-quoted string into the word.
  - `state`: just after the opening quote.
  - `word`: the word being read.
- `scanDollar(state, word, quoted)`: reads `$NAME`, `${…}`, `$( … )`,
  `$(( … ))`, `$'…'` (escapes decoded with `ansiC`) or `$"…"`. A `$((`
  is tried as arithmetic only when a closing `))` exists later in the text;
  otherwise it is read as `$(` followed by a subshell. Counts into
  `scanned` and throws `OVERLOAD` past `MAX_SCANS`.
  - `state`: at the `$`.
  - `word`: the word being read.
  - `quoted`: inside double quotes, where `$'` and `$"` are literal.
- `scanInside(state, quoted)`: moves one step through text the shell expands but
  does not split: past an escaped character, or through a `$…` or
  backtick expansion, whose commands become steps.
  - `state`: anywhere in such text.
  - `quoted`: whether the text sits in double quotes (default `true`).
- `scanBraced(state, quoted)`: reads the rest of a `${…}`. A single quote
  inside it is skipped to its pair when unquoted; when quoted it adds an
  `ambiguous` step, because shells read it differently.
  - `state`: just after `${`.
  - `quoted`: whether the `${…}` sits in double quotes (default `true`).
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
  program is left. `word` is the program word when it holds a `/`, and
  `scripts` the commands `env -S` splits (alone, they make an invocation
  named `env`).
  - `words`: the words of one command.
- `globMatches(glob, name)`: whether a shell glob (`*`, `?`, `[…]`, `[!…]`)
  matches a name; `false` for a pattern that is not a valid expression. Used
  to read a program written as a glob (`/usr/bin/g*t`) as `git`.
  - `glob`: the pattern.
  - `name`: the text to match.
- `braces(word)`: the words of a simple brace word (`src/{a,b}.ts` gives
  `src/a.ts` and `src/b.ts`); the word itself when it is not dynamic, has
  variable references, or holds nested braces, `$` or backticks.
  - `word`: a word.
- `splitCommandLine(value)`: the words of a command line the way a shell
  splits it (single and double quotes, backslashes, whitespace), without
  expanding anything.
  - `value`: the text.
- `splitStrings(options)`: the values of `-S` and `--split-string` among
  the options of `env`.
  - `options`: the words between `env` and its program.
- `gitInvocation(args)`: the subcommand (`sub`, at index `at`), its
  arguments, every `-C` directory and every `-c` or `--config-env` value
  (`configs`), after git's own options; `sub` is empty when the
  subcommand comes from a shell expansion; `null` when there is no
  subcommand.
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
  interactive add that names no path). Long options are matched through
  `isLong`, so any abbreviation git accepts counts (`--patc`, `--edi`,
  `--no-ignore-rem`, `--inc`).
  - `args`: the words after `add`.
  - `piped`: `true` when `xargs` supplies the paths, or the name of the
    program that does (`find`).
- `broadPath(dir, paths)`: the first absolute or `..` path that resolves
  to the working directory or a folder above it, or `null`.
  - `dir`: the working directory of the add.
  - `paths`: from `addRequest`.
- `commitRequest(args)`: whether a `git commit` takes every tracked change
  (`-a`, `--all`, a short cluster holding `a` before any value flag) and
  the paths it names. Long options are matched through `isLong`, so
  abbreviations such as `--al`, `--patc` and `--inter` count.
  - `args`: the words after `commit`.
- `runGit(args, cwd)`: git's stdout, or `null` when git fails or times out
  (10 s). Never throws. Runs `git` with `GIT_SAFETY` first, with
  `GIT_OPTIONAL_LOCKS=0` and `GIT_TERMINAL_PROMPT=0`.
  - `args`: git arguments.
  - `cwd`: the working directory.
- `nameList(output)`: the paths of a `-z` name list; empty for `null`.
  - `output`: git's output.
- `secretReason(file, read)`: why a path looks like a secret, or `null`.
  Matches `.env`, `.envrc` and `.env.*` (templates, `.d.ts` files and `.env.<name>.md` / `.mdx` documentation excepted), `*.pem`,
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
- `directoryMessage(linked)`: the refusal for a commit in an unknown directory.
  - `linked`: whether the command made a link (`ln`) first, so the reason says
    the path may pass through it.
- `literalMessage(problem)`: the refusal that asks for the git command to
  be written literally.
  - `problem`: what the hook could not read.
- `commitMessage(findings)`: the refusal listing every offending file and
  how to unstage it.
  - `findings`: from `findings`.
- `variable(name, scope, context)`: the value of a shell variable at
  this point of the command, or `null` when it is not known: one the
  command assigned (unless `poisoned`), `PWD` (the scope's directory when
  known) or `HOME`.
  - `name`: the variable.
  - `scope`: the current scope.
  - `context`: the shared state.
- `resolved(word, scope, context)`: the word with its variables filled
  in, as the list of words the shell makes of it: one literal word, the
  parts of an unquoted variable that holds spaces (when it is the whole
  word), none for an empty unquoted variable, or the word unchanged when
  a variable is not known or the word holds any other expansion.
  - `word`: a word with `refs`.
  - `scope`: the current scope.
  - `context`: the shared state.
- `assign(word, certain, scope, context)`: records `NAME=value`, and
  returns whether the word is an assignment. The value is kept only when
  it is literal, the assignment is certain to run, and the name is
  assigned for the first time; otherwise the name is `poisoned`. A
  `CONFIG_ENV` name sets `reconfigured`.
  - `word`: the assignment word.
  - `certain`: whether the command runs unconditionally: it follows `;`
    or a newline, outside every block.
  - `scope`: the current scope.
  - `context`: the shared state.
- `forget(names, scope, context)`: marks variables as unknown for the
  rest of the command.
  - `names`: the variables.
  - `scope`: the current scope.
  - `context`: the shared state.
- `forgetAll(scope, context)`: `forget` for every variable assigned so
  far, `HOME` and `PWD`: after `let`, `(( … ))` and a `source` whose file
  is not read.
  - `scope`: the current scope.
  - `context`: the shared state.
- `noteName(name, value, context)`: applies what an assignment of `name` means
  beyond its value: a `CONFIG_ENV` name sets `reconfigured`, a `STARTUP_ENV`
  name sets `startup`, and a value that holds a git add or commit sets
  `held`.
  - `name`: the variable.
  - `value`: its text.
  - `context`: the shared state.
- `noteVariables(step, name, args, scope, context)`: applies what a
  builtin does to variables: `DECLARERS` assign; `read`, `unset`, `for`,
  `select`, `getopts`, `mapfile`, `readarray` and `printf -v` make their
  names unknown; `let` makes all of them unknown.
  - `step`: the command.
  - `name`: the program.
  - `args`: its arguments.
  - `scope`: the current scope.
  - `context`: the shared state.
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
- `outputText(step, scope, context)`: what a command prints, when the hook
  can tell: `echo` and `printf` with their arguments (escapes decoded, `%s`
  filled in), `cat` of its own heredoc, here-string or one file, `tee` of its
  input, or the file a command with no program reads with `<`; `null`
  otherwise.
  - `step`: the command.
  - `scope`: the current scope, or `null` to read no file.
  - `context`: the shared state, or `null`.
- `inputText(step, scope, context)`: the text a command reads on stdin: its
  heredoc or here-string, else the file after `<`, else its feeder's
  `outputText`; `null` when unknown.
  - `step`: the command.
  - `scope`: the current scope, or `null` to read no file.
  - `context`: the shared state, or `null`.
- `producedText(word, scope, context)`: the output of a word that is exactly
  one `$( … )` or `<( … )` whose commands all have an `outputText`; `null`
  otherwise.
  - `word`: the word.
  - `scope`: the current scope, or `null` to read no file.
  - `context`: the shared state, or `null`.
- `fileText(step, file, scope, context)`: the script behind a script
  path: the stdin text for `STDIN_FILES`, the output of a process
  substitution, else what `scriptFile` reads (`null` without a scope).
  - `step`: the command.
  - `file`: the path word.
  - `scope`: the current scope, or `null` to read no file.
  - `context`: the shared state, or `null`.
- `stdinText(step, scope, context)`: the script a program reads on its
  stdin: `inputText`, else the file after `<`, else the one file a
  feeding `cat` names.
  - `step`: the command.
  - `scope`: the current scope, or `null` to read no file.
  - `context`: the shared state, or `null`.
- `shellText(step, mode, scope, context)`: the script a shell runs, or
  `null`.
  - `step`: the command.
  - `mode`: from `shellMode`.
  - `scope`: the current scope, or `null` to read no file.
  - `context`: the shared state, or `null`.
- `diskText(file)`: the text of a regular file of at most `SCRIPT_MAX`
  bytes with no NUL byte; `null` for anything else (a folder, a FIFO, a
  device, a missing or unreadable file).
  - `file`: an absolute path.
- `isFile(file)`: whether a path is a regular file.
  - `file`: an absolute path.
- `committed(file, text)`: whether `text` is exactly the file's content
  at `HEAD`.
  - `file`: an absolute path.
  - `text`: the content on disk.
- `place(word, scope)`: the absolute path a literal path word names, or
  `null` when the word is expanded by the shell or the directory is not
  known.
  - `word`: a path word.
  - `scope`: the current scope.
- `scriptFile(word, scope, context)`: the text of a script file that can
  spell `git`, or `null`: what the command itself wrote there (`written`),
  else the file on disk unless it is `committed`. Sets `opened`.
  - `word`: the path word.
  - `scope`: the current scope.
  - `context`: the shared state.
- `noteWritten(step, name, args, scope, context)`: records in `written`
  what the command puts in a file: a redirect (`outputText`, `null` when
  the program's output is not known; `>>` appends), `tee` (its input),
  and `cp`, `mv`, `ln` and `install` of one file to another. A write to a
  `CONFIG_FILE_PATH` sets `reconfigured`.
  - `step`: the command.
  - `name`: the program.
  - `args`: its arguments.
  - `scope`: the current scope.
  - `context`: the shared state.
- `scriptText(step, name, args, scope, context)`: the script a command
  runs and whether it runs in the current shell (`own`): a shell's
  script, the words of `eval`, the file of `source` / `.`, the action of
  `trap`; `null` for any other program and for a script the hook cannot
  read.
  - `step`: the command.
  - `name`: the program.
  - `args`: its arguments.
  - `scope`: the current scope, or `null` to read no file.
  - `context`: the shared state, or `null`.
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
- `quoted(text)`: the text as one single-quoted shell word.
  - `text`: any text.
- `aliasValue(git, dir, known, context)`: what a subcommand outside
  `GIT_COMMANDS` stands for: the value of the alias (from a `-c
alias.<name>=…` of the same call, else from a `git config` earlier in
  the command, else from `git config --get` in the command's directory),
  `null` when the command defines it in a way the hook cannot read (an
  expansion, `--config-env`, an `include.path`), or `undefined` when it
  is no alias.
  - `git`: from `gitInvocation`.
  - `dir`: the directory the git command runs in.
  - `known`: whether that directory is known.
  - `context`: the shared state.
- `noteAlias(args, dir, known, scopes, context)`: reads a `git config` call:
  skips value flags and `set`, records the alias a `alias.<name> <value>`
  defines (`null` for a value from an expansion), sets `reconfigured` for a
  key from an expansion, and hands any other `key value` to `configDenial`.
  Returns that refusal or `null`.
  - `args`: the words after `config`.
  - `dir`: the directory the git command runs in.
  - `known`: whether that directory is known.
  - `scopes`: the scope stack.
  - `context`: the shared state.
- `configDenial(config, dir, known, scopes, context)`: applies one git
  configuration value (from `-c key=value` or `git config`): an
  `include.path` sets `reconfigured`; `help.autocorrect` records its value;
  `core.hooksPath` records the folder (or sets `hooked` when it is not
  literal); an `alias.*` is recorded in `aliases`; any other value that
  holds a git add or commit is walked as a command (without a leading
  `!`). Returns a refusal or `null`; a `--config-env` value is skipped.
  - `config`: the `key=value` word with an `env` flag.
  - `dir`: the directory the git command runs in.
  - `known`: whether that directory is known.
  - `scopes`: the scope stack.
  - `context`: the shared state.
- `autocorrects(git, dir, context)`: whether git would run a different
  command for an unknown subcommand: `true` when `help.autocorrect` (from
  the command, else `git config --get`) is not off, `show`, `prompt` or
  empty, and no `git-<sub>` is on the `PATH`.
  - `git`: from `gitInvocation`.
  - `dir`: the directory the git command runs in.
  - `context`: holds the value of `autocorrect`.
- `onPath(sub)`: whether a `git-<sub>` file exists in a folder of `PATH`.
  - `sub`: the git subcommand.
- `externalDenial(git, scopes, context)`: the refusal for a git subcommand
  that is a `git-<sub>` file the command wrote: its text is walked (as code
  or a shell script, by `fileDenial`); a file with unknown content sets
  `unread`. `null` when the command wrote no such file.
  - `git`: from `gitInvocation`.
  - `scopes`: the scope stack.
  - `context`: the shared state.
- `execDenial(step, args, scopes, context)`: the refusal for a git
  subcommand in `EXEC_SUBS`: each argument (or `--opt=value` value) with
  whitespace that holds git is walked as a command, then the arguments are
  read as carried by git (`carried`).
  - `step`: the command.
  - `args`: the subcommand's arguments.
  - `scopes`: the scope stack.
  - `context`: the shared state.
- `hookDenial(scopes, context)`: the refusal for git hooks, checked at each
  commit: a `core.hooksPath` that is not literal, a hook file the command
  wrote (`HOOK_FILE`, or in a `hookDirs` folder) with unknown text, or one
  whose text holds a refusal (`fileDenial`). `null` otherwise.
  - `scopes`: the scope stack.
  - `context`: the shared state.
- `physical(base, text)`: the folder a path names after the way the file
  system resolves it: `..` is taken from the real path of the folder before
  it, so a symlink cannot hide where `cd a/..` ends.
  - `base`: the folder a relative path starts from.
  - `text`: the path.
- `aliasStep(step, invocation, git, value, place, scopes, context,
depth)`: decides an aliased git command: a `!` alias is walked as a shell
  script in the repository's top folder, with the arguments after it;
  any other alias is put in place of the subcommand and read again by
  `gitStep`. An alias that leads back to itself is refused.
  - `step`: the command.
  - `invocation`: from `invocation`.
  - `git`: from `gitInvocation`.
  - `value`: the alias.
  - `place`: the directory the command runs in and whether it is known.
  - `scopes`: the scope stack.
  - `context`: the shared state.
  - `depth`: how many aliases led here.
- `gitStep(step, invocation, scopes, context, depth)`: decides one git
  command: refuses a subcommand it cannot read and a broad add, follows
  an alias (`aliasValue`, `aliasStep`), refuses an unknown subcommand
  when the command changes git's configuration, records a `git config`
  alias, remembers a named add, the new names of a `git mv` and the paths
  of a `git update-index`, checks a commit, and names the subcommand as
  the last writer after any one outside `READ_ONLY`.
  - `step`: the command.
  - `invocation`: from `invocation`.
  - `scopes`: the scope stack.
  - `context`: the state shared by the whole command.
  - `depth`: how many aliases led here (default 0).
- `interpreter(name)`: the `INTERPRETERS` entry for a program, or `null`.
  - `name`: the program's base name.
- `inlineCode(spec, args)`: what an interpreter is given: the program text on
  its command line (`codes`, from `-c`, `-e`, an attached form or the verb),
  its script files (`files`, including `-f` and preloaded or `-r` files),
  whether it reads its program on stdin (`stdin`), the module it runs
  (`module`, from `-m`) and the module names it loads (`loaded`).
  - `spec`: from `interpreter`.
  - `args`: the interpreter's arguments.
- `codeTokens(code, spec)`: program text as string literals (single,
  double, backtick and triple quotes, with escapes read; `q()`, `qw()` and
  `%w[]` forms and here-document bodies for the languages that have them;
  Lua `[[…]]`), the marks `[ ] ( ) { } , ; +` and newlines, and everything
  else as `other`. A line comment is skipped. String literals joined by
  `+`, `.`, `..`, `&` or side by side become one.
  - `code`: the program text.
  - `spec`: the interpreter, or only its line-comment marker as a string.
- `joiner(token)`: whether a token joins two strings: the mark `+`, or an
  `other` token that is `&` or ends in a dot (`.`, `..`).
  - `token`: a token or `undefined`.
- `codeArguments(tokens, from)`: the words after a `"git"` literal in an
  argument list: each string literal quoted, `$X` for any other
  expression, to the end of the list.
  - `tokens`: from `codeTokens`.
  - `from`: the index after the literal.
- `codeCommands(code, spec)`: the shell commands program text holds:
  every string literal that can spell `git` (joined with the literals
  concatenated to it; `$X` where an expression is concatenated or a
  placeholder such as `{x}` or `%s` stands), every argument list that
  starts with a `"git"` literal, a list that starts at `add`, `stage` or
  `commit` (the program in a variable), and a literal that starts with a
  placeholder followed by one of those. `git $X` stands for a git whose
  subcommand is computed.
  - `code`: the program text.
  - `spec`: the interpreter, or its comment marker as a string.
- `walkCode(codes, spec, scopes, context, gated, staged)`: the first refusal
  among the `codeCommands` of each text, each walked as a script with
  `prose` set. A text is first checked for files the command wrote that it
  names or imports (`namedDenial`). With `gated`, a text that cannot start a
  program (the interpreter's `runs` pattern) is skipped. `git $X` (a
  computed subcommand) counts only when the text has an `"add"`, `"stage"`
  or `"commit"` literal, or `staged`.
  - `codes`: the program texts.
  - `spec`: the interpreter, or its comment marker as a string.
  - `scopes`: the scope stack.
  - `context`: the shared state.
  - `gated`: whether code that cannot start a program is skipped (default
    `true`; `false` for a command substitution or a pipe, whose output is
    used).
  - `staged`: whether the interpreter's own arguments hold `add`, `stage` or
    `commit` (default `false`).
- `namedDenial(code, active, scopes, context)`: the refusal for files the
  command wrote that program text names (or, for a `.py` file, imports):
  the file is walked once (`fileDenial`) when the text can run it (`active`,
  or a `LOADS` word). A named file's content is marked unknown, since the
  program may change it. `null` when no such file.
  - `code`: the program text.
  - `active`: whether the code can start a program.
  - `scopes`: the scope stack.
  - `context`: the shared state.
- `fileDenial(text, file, scopes, context)`: walks a file's text: as program
  text when its `#!` line or extension names an interpreter, else as a
  shell script.
  - `text`: the file's text.
  - `file`: its path.
  - `scopes`: the scope stack.
  - `context`: the shared state.
- `supplied(name, args, appends)`: whether a program takes its script or
  code from `{}` or from the paths `xargs` appends: an interpreter with `{}`
  in its code or file (or code on stdin), a shell with `{}` in its `-c`
  string or file, any other program with `{}` in its first operand; with
  `appends` also a program that reads stdin.
  - `name`: the program.
  - `args`: its arguments.
  - `appends`: whether `xargs` appends the paths.
- `take(context)`: the value of `unread`, which it clears.
  - `context`: the shared state.
- `blind(context, unread)`: the held and blind refusal: a refusal naming
  `unread` when `held` is set (or `encoded` is set, for a decoded script),
  else `null`.
  - `context`: the shared state.
  - `unread`: what the hook could not read, or `null`.
- `holds(text)`: whether text holds a git `add`, `stage` or `commit`
  (`STAGING_TEXT`, with `\n`, `\t` and `\r` escapes read as spaces).
  - `text`: any text.
- `noteHeld(step, name, context)`: sets `held` when a command's words or
  input hold a git add or commit and the command is not git.
  - `step`: the command.
  - `name`: the program.
  - `context`: the shared state.
- `noteShellAlias(args, context)`: records each `name=value` argument of
  the shell `alias` builtin in `shellAliases`.
  - `args`: the words after `alias`.
  - `context`: the shared state.
- `define(steps, at, context)`: reads a function definition (`f() { … }`,
  `function f { … }`) at a step: stores its steps in `functions`, sets
  `held`, and returns the index of the step that ends the body, or `-1` when
  the step is not a definition.
  - `steps`: the steps being walked.
  - `at`: the index of the step.
  - `context`: the shared state.
- `callFunction(name, args, scopes, context)`: replays a defined function
  body with `args` as its positional parameters, recording `name` in
  `Context.calls` while it runs. When `MAX_CALLS` calls are already open, a
  call to a function that is already being replayed (recursion) is skipped
  (`null`), and any other call throws the `TOO_DEEP` refusal.
  - `name`: the function.
  - `args`: the call's arguments.
  - `scopes`: the scope stack.
  - `context`: the shared state.
- `codeDenial(step, spec, args, scopes, context)`: `walkCode` for what
  `inlineCode` finds: the inline text, the script file (`scriptFile`) or
  the stdin text (`stdinText`).
  - `step`: the command.
  - `spec`: from `interpreter`.
  - `args`: the interpreter's arguments.
  - `scopes`: the scope stack.
  - `context`: the shared state.
- `programDenial(invocation, scopes, context)`: decides a program named
  by a path (`./run.sh`): its `scriptFile` text is walked as a shell
  script, or as program text when its `shebang` names an interpreter.
  - `invocation`: from `invocation`.
  - `scopes`: the scope stack.
  - `context`: the shared state.
- `shebang(text)`: the base name of the program a `#!` line names (the
  one after `env` and its options), or `null` without a `#!` line.
  - `text`: the file's text.
- `carried(step, name, args, scopes, context)`: decides what another
  program carries: the shell commands in the values of its
  `CARRIER_FLAGS` and in the operands of `JOINERS`, then (unless `prose`)
  a `git` word among its arguments followed by a `STAGING` subcommand or
  an alias, read by `gitStep` (the paths come from the program for
  `SUPPLIERS` and `{}`), or a shell, a carrier or an interpreter among
  them, read by `runStep`. Nothing is read for `INERT` and `REMOTE`.
  - `step`: the command.
  - `name`: the program.
  - `args`: its arguments.
  - `scopes`: the scope stack.
  - `context`: the shared state.
- `walkText(text, scopes, context, own, args)`: scans a script and walks it,
  in a scope of its own unless `own`. Beyond six nested scripts it refuses
  when the text can spell git, else returns `null`.
  - `text`: the script.
  - `scopes`: the scope stack.
  - `context`: the shared state.
  - `own`: whether it runs in the current shell (default `false`).
  - `args`: the positional parameters for the script (a shell's operands
    after the script), or `undefined` to keep the current ones.
- `fromFile(denial, context)`: the refusal with the script file it came
  from (`opened`) named on a last line; clears `opened`.
  - `denial`: a refusal or `null`.
  - `context`: the shared state.
- `leading(words)`: the `NAME=value` words before the program, past any
  `KEYWORDS`.
  - `words`: the words of one command.
- `runStep(raw, scopes, context)`: decides one command: fills in its
  variables (`resolved`), counts blocks, records its redirect targets,
  its assignments and what it writes, walks what `env -S` splits, follows
  a directory change, hands git to `gitStep`, refuses an unknown program
  whose arguments read like a `STAGING` subcommand, walks the script of
  `scriptText`, reads an interpreter's text (`codeDenial`) or a path
  program (`programDenial`), reads what the program carries (`carried`),
  records what `touch` and `tee` make, and names a program outside
  `INERT` as the last writer unless all its arguments are `PROBES`.
  - `raw`: the command as scanned.
  - `scopes`: the scope stack.
  - `context`: the shared state.
- `walk(steps, scopes, context)`: the first refusal among the steps, or
  `null`; `open` and `close` push and pop a copy of the scope, so a `cd`
  or an assignment inside a subshell ends with it; `arithmetic` makes
  every variable unknown.
  - `steps`: from `scan`.
  - `scopes`: the scope stack.
  - `context`: the shared state.
- `check(command, startCwd, projectDir)`: the first refusal in the
  command, or `{ deny: false }`.
  - `command`: the full Bash command.
  - `startCwd`: the session's working directory.
  - `projectDir`: the session's project directory (default `startCwd`).
- `mentionsGit(command)`: whether a text can spell `git`: it holds it
  once quotes, backslashes and line continuations are removed, or it
  holds a `$'…'` string with a numeric escape. A command that cannot is
  still walked (it may run a script that can), but an unknown program in
  it is never taken for git.
  - `command`: a command or a script.
- `decide(raw, fallbackCwd)`: `check` for a Bash hook payload, with
  `CLAUDE_PROJECT_DIR` as the project directory when set; `{ deny: false
}` for anything else.
  - `raw`: the stdin text.
  - `fallbackCwd`: used when the payload has no `cwd`.
- `failure(raw)`: the decision when `decide` threw: a refusal when the
  command in the payload mentions git (it says the hook failed and nothing
  was checked), else `{ deny: false }`.
  - `raw`: the stdin text.
- `main()`: checks the Node version, reads stdin, decides (`failure` when
  `decide` throws), exits 2 with the reason, 1 on an old Node, or 0.
- `isEntry(argv1, moduleUrl)`: whether this file is the script Node was
  started with, comparing real paths, so the hook still runs when the
  project or `.claude` is reached through a symlink.
  - `argv1`: `process.argv[1]`.
  - `moduleUrl`: `import.meta.url`.

## Limits

The hook reads the command's text; it does not run a shell. The threat
model is an agent taking shortcuts around the staging rules, not a
determined adversary. These still pass:

- **Text decoded or computed inside inline code**: base64 inside python or
  node, character codes, and any string building other than simple
  concatenation. The same text decoded by a shell is refused (see "Decoded
  scripts"), but code the hook cannot tokenise into a literal is not read.
- **Tools with their own language or config**: the hook reads a command
  given inline to `fish -c`, `expect -c`, `tmux send-keys` / `run-shell`,
  `screen -X stuff` and similar carrier flags, but not script files written
  for such tools (an `expect` script file, a `tmux` config), `socat`,
  `make` targets, package scripts, editor macros or a commit wizard.
- **Script and hook files already on disk**: they are read, but only
  literal git commands and literal string or list forms are recognised. A
  script that builds its git command at run time passes.
- **Other ways to stage or commit**: `git rm --cached`, `git apply
--cached`, `git update-index --cacheinfo` / `--index-info` / `--stdin`,
  `git read-tree`, `git stash pop --index`, `git checkout <tree> --
<path>` or `git restore --staged --source` followed by a commit in the
  same command (a commit in a later call sees their result in the index),
  and the commits other subcommands make themselves (`merge`, `pull`,
  `rebase`, `cherry-pick`, `revert`, `am`, `commit-tree`). `git stash` is
  not treated as a commit.
- **Names, not content**: a file is judged by its name, so a secret
  copied to another name (`cp .env.local notes.txt`) or pasted into a
  source file passes, and a file the same command makes is checked by name
  only. `.npmrc` is the one file whose content is read.
- **Repository selection**: `--git-dir`, `--work-tree`, `GIT_DIR`,
  `GIT_WORK_TREE`, `GIT_INDEX_FILE` and `env -C` are not followed; the
  repository of the working directory is checked instead. Only `cd`,
  `pushd`, `popd` and `git -C` move the working directory.
- **Outside the session's project**: no working tree is read, so
  `commit -a` is checked for staged files only, and a chain that names a
  folder is refused rather than listed.
- **Later commands**: each Bash call is checked on its own. A function,
  alias, variable or script from an earlier call or a profile is not seen;
  the commit check against the index is the backstop.
- **Remote and containers**: `ssh host '…'` and a command run inside a
  container are not read.
- **Node**: the hook needs Node `MIN_NODE` or later on the `PATH`. On an
  older Node that can load it, it says so on every Bash command and checks
  nothing; when `node` is missing, Claude Code reports the hook error.

## Security

The hook reads the command's text and never runs it. It does read some files
from disk, and only safely: regular files up to `SCRIPT_MAX` bytes with no NUL
byte, never a FIFO or a device (`diskText`). Those files are the scripts the
command runs, the files the command writes earlier in the same command,
`.npmrc` and `house.config.mjs`, which is read as text and never executed. A
script that matches the committed version at `HEAD` is not scanned again.

The hook runs before the user approves a command, and a command may point it
at any directory (`cd`, `git -C`), including a downloaded repository whose
`.git/config` is hostile. So every git call turns `core.fsmonitor` off, runs
with a ten-second limit, and uses only read-only plumbing: `rev-parse`,
`diff-index --cached`, `ls-files`, `cat-file blob`, `config --get` and
`diff-files` (not `git diff`, so a repository's filter and textconv programs
never run). Outside the session project's own repository none of it reads the
working tree. The checks that must read the working tree (`commit -a`, a
commit's named paths, a folder or pattern added in the same command) run only
in the session project's own repository. Prints file paths, never file
content. The one substitution the hook resolves, `$(git rev-parse
--show-toplevel)`, is answered by its own git call with the options above.

The hook fails closed on depth, size, scan budget, function-call depth and
time (`MAX_DEPTH`, `MAX_STEPS`, `MAX_SCANS`, `MAX_CALLS`, `MAX_MS`) and on an unexpected error in a command that mentions git
(`failure`).

## Tests

`commit-hygiene.test.mjs` (node:test, run by `pnpm test:plugin`) runs the
script on hook payloads against throwaway repositories in the OS temp
directory, with invented data (`TOKEN=placeholder`, `*.example`). It covers
every blanket `add` and `stage` form, in every place a command can sit and
behind every quoting and program prefix; named adds, dry runs and quoted
text that must pass; secret and data globs; staging and committing in one
command; commits in unknown directories; variables, functions, loops, traps,
git aliases and config, hooks and carrier programs; inline code in each
interpreter; the held and blind rule and decoded scripts; the depth, step
and time limits; a hostile repository whose fsmonitor and clean-filter
programs never run; and the scanner and helper methods directly.

The hook was also replayed against about 4,500 red-team commands, run for
real in sandbox repositories under zsh and bash, to compare what the hook
decided with what the shell staged.
