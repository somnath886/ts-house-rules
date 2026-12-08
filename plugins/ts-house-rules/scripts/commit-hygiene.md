# commit-hygiene.mjs

Layer: `plugins/ts-house-rules/scripts` (node, no dependencies). The
PreToolUse hook the plugin registers for the Bash tool. It refuses blanket
staging and a commit whose staged files look like secrets or real-data
samples, and lets every other command through.

## `CommitHygiene`

Reads the hook's stdin JSON, splits the Bash command into simple commands
(on `&&`, `||`, `;`, `|`, `&` and newlines outside quotes, with heredoc
bodies removed), follows `cd`, `pushd` and `git -C`, and decides. A refusal
exits 2 with the reason on stderr; anything else, including malformed
input, another tool, a directory that is not a git repository or an
internal error, exits 0.

```ts
class CommitHygiene {
  static DEFAULT_BLOCKED: string[]
  static CONFIG_FILE: string
  static ENV_EXAMPLES: Set<string>
  static VALUE_FLAGS: Set<string>
  static ATTACHED_FLAGS: Set<string>
  static GIT_SAFETY: string[]
  static stripHeredocs(command: string): string
  static splitSegments(command: string): string[]
  static tokenize(segment: string): string[]
  static gitInvocation(tokens: string[]): { dirs: string[]; sub: string; args: string[] } | null
  static isBlanketAdd(args: string[]): boolean
  static commitsAll(args: string[]): boolean
  static runGit(args: string[], cwd: string): string | null
  static nameList(output: string | null): string[]
  static secretReason(file: string, readStaged: (file: string) => string | null): string | null
  static globToRegExp(glob: string): RegExp
  static escapeRegExp(text: string): string
  static blockedGlobs(root: string): string[]
  static realpath(dir: string): string | null
  static toplevel(cwd: string): string | null
  static stagedNames(top: string): string[]
  static stagedFindings(
    cwd: string,
    includeTracked: boolean,
    projectTop?: string | null,
  ): { secrets: string[]; data: string[] } | null
  static addMessage(): string
  static commitMessage(findings: { secrets: string[]; data: string[] }): string
  static check(
    command: string,
    startCwd: string,
    projectDir?: string,
  ): { deny: boolean; reason?: string }
  static decide(raw: string, fallbackCwd: string): { deny: boolean; reason?: string }
  static main(): Promise<void>
  static isEntry(argv1: string | undefined, moduleUrl: string): boolean
}
```

- `DEFAULT_BLOCKED`: the data globs used when `house.config.mjs` sets no
  `commitHygiene.blocked`: `mocks/**`, `**/*.har`.
- `CONFIG_FILE`: `house.config.mjs`, read from the repository root.
- `ENV_EXAMPLES`: `.env` variants that are committed on purpose
  (`.env.example`, `.env.sample`, `.env.template`, `.env.dist`,
  `.env.defaults`).
- `VALUE_FLAGS`, `ATTACHED_FLAGS`: `git commit` short flags whose value
  follows (`-m`, `-F`, `-C`, `-c`, `-t`) or is attached (`-u`, `-S`), so a
  letter inside a value is never read as `-a`.
- `GIT_SAFETY`: the options put before every git call: `--no-pager` and
  `-c core.fsmonitor=false`, so a repository's own config cannot make the
  hook run a program.
- `stripHeredocs(command)`: the command without heredoc bodies.
  - `command`: the full Bash command.
- `splitSegments(command)`: the simple commands, trimmed, empty ones
  dropped.
  - `command`: the full Bash command.
- `tokenize(segment)`: shell words with quotes removed.
  - `segment`: one simple command.
- `gitInvocation(tokens)`: the subcommand, its arguments and every `-C`
  directory, skipping leading `NAME=value` assignments and git's global
  options; `null` when the command is not git.
  - `tokens`: the words of one simple command.
- `isBlanketAdd(args)`: `true` for `-A`, `--all`, a short cluster holding
  `A`, or a `.`, `./`, `:/` pathspec.
  - `args`: the arguments after `add`.
- `commitsAll(args)`: `true` for `-a`, `--all` or a short cluster holding
  `a` before any value flag.
  - `args`: the arguments after `commit`.
- `runGit(args, cwd)`: git's stdout, or `null` when git fails or times out
  (10 s). Never throws. Runs `git` with `GIT_SAFETY` first, with
  `GIT_OPTIONAL_LOCKS=0` and `GIT_TERMINAL_PROMPT=0`.
  - `args`: git arguments.
  - `cwd`: the working directory.
- `nameList(output)`: the paths of a `-z` name list; empty for `null`.
  - `output`: git's output.
- `secretReason(file, readStaged)`: why a staged path looks like a secret,
  or `null`. Matches `.env`, `.envrc` and `.env.*` (examples excepted),
  `*.pem`, `*.key`, `credentials*.json`, `id_rsa*` / `id_dsa*` /
  `id_ecdsa*` / `id_ed25519*` (not `.pub`), and an `.npmrc` whose staged
  content sets `_authToken`, `_auth` or `_password`.
  - `file`: the repository-relative path.
  - `readStaged`: returns the staged content of a path, or `null`.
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
- `stagedNames(top)`: the staged added, copied, modified or renamed paths,
  from `diff-index --cached` against `HEAD` (every index entry before the
  first commit). It compares the index with `HEAD` only and never reads the
  working tree, so no filter or diff driver runs.
  - `top`: the repository's top level.
- `stagedFindings(cwd, includeTracked, projectTop)`: the staged files (and,
  for `commit -a`, the unstaged tracked changes) that look like secrets or
  match a blocked glob; `null` outside a git repository. Staged content is
  read with `cat-file blob`, which applies no filter.
  - `cwd`: a directory inside the repository.
  - `includeTracked`: also check unstaged tracked changes (`commit -a`).
  - `projectTop`: the session project's own repository top level. The
    unstaged check reads the working tree, where the repository's filters
    run, so it runs only when the repository is that one; in any other
    repository `commit -a` is checked for staged files only.
- `addMessage()`: the refusal for blanket staging.
- `commitMessage(findings)`: the refusal listing every offending file and
  how to unstage it.
  - `findings`: the result of `stagedFindings`.
- `check(command, startCwd, projectDir)`: the first refusal among the
  simple commands, or `{ deny: false }`.
  - `command`: the full Bash command.
  - `startCwd`: the session's working directory.
  - `projectDir`: the session's project directory (default `startCwd`).
- `decide(raw, fallbackCwd)`: `check` for a Bash hook payload, with
  `CLAUDE_PROJECT_DIR` as the project directory when set;
  `{ deny: false }` for anything else.
  - `raw`: the stdin text.
  - `fallbackCwd`: used when the payload has no `cwd`.
- `main()`: reads stdin, decides, exits 2 with the reason or 0.
- `isEntry(argv1, moduleUrl)`: whether this file is the script Node was
  started with, comparing real paths, so the hook still runs when the
  project or `.claude` is reached through a symlink.
  - `argv1`: `process.argv[1]`.
  - `moduleUrl`: `import.meta.url`.

## Security

Never executes project code: `house.config.mjs` is read as text. The hook
runs before the user approves a command, and a command may point it at any
directory (`cd`, `git -C`), including a downloaded repository whose
`.git/config` is hostile. So every git call turns `core.fsmonitor` off, uses
plumbing that never reads the working tree (`diff-index --cached`,
`ls-files`, `cat-file blob`), and the one check that must read the working
tree (`commit -a`) runs only in the session project's own repository.
Reads staged content only for `.npmrc`. Prints file paths, never file
content.

## Tests

`commit-hygiene.test.mjs` (`node --test`) runs the script on hook payloads
against throwaway repositories in the OS temp directory: blanket `add`
forms refused and named adds allowed, secrets and default and configured
data globs refused with every file named, `.env.example`, public keys and
token-free `.npmrc` allowed, `cd` and `-C` followed, `commit -a` checking
tracked changes, heredoc messages, other tools and malformed input
ignored, a hostile repository whose fsmonitor and clean-filter programs
never run, `commit -a` checked in the project's own repository only, and
the script reached through a symlinked directory.
