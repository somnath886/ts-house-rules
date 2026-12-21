# commit-check.mjs

Layer: `eslint-plugin-ts-house-rules`, Node only. Decides which files of a
commit should not be in it: names that look like secrets, an `.npmrc` that
holds a token, and the project's own list of data samples. It reads git's
index and never a shell command, so it does not matter which program, agent
or person staged the files.

## `HouseCommitCheck`

The git reads and the decision. `HouseCommitCheckCli` runs it.

```ts
class HouseCommitCheck {
  static KEYS: string[]
  static DEFAULTS: { blocked: string[]; allowed: string[] }
  static GIT_SAFETY: string[]
  static HOOK_ENV: string[]
  static settings(value?: object): { blocked: string[]; allowed: string[] }
  static git(args: string[], cwd: string, env?: NodeJS.ProcessEnv): string
  static top(cwd: string, env?: NodeJS.ProcessEnv): string
  static hasHead(top: string): boolean
  static files(top: string, all?: boolean): string[]
  static staged(top: string, file: string): string
  static secretReason(file: string, read: (file: string) => string): string | null
  static hasToken(text: string): boolean
  static escape(text: string): string
  static pattern(glob: string): RegExp
  static findings(
    files: string[],
    settings: { blocked: string[]; allowed: string[] },
    read: (file: string) => string,
  ): { file: string; reason: string }[]
}
```

- `KEYS`: the keys `commitHygiene` may hold.
- `DEFAULTS`: the lists used where the config gives none.
- `GIT_SAFETY`: options before every git subcommand, so that no pager and no
  file system monitor from the repository's config runs. The subcommands are
  plumbing ones that run no diff, textconv or filter program.
- `HOOK_ENV`: the variables git sets for a hook that would hide the real
  top folder.
- `settings(value)`: the lists, each replacing its default.
  - `value`: `commitHygiene` from the house config.
  - Throws `TypeError` for anything but an object of glob lists.
- `git(args, cwd, env)`: a git command's output.
  - `args`: the subcommand and its arguments.
  - `cwd`: where it runs.
  - `env`: its environment. Git's own variables are kept: `git commit -a` and
    `git commit <paths>` name a temporary index in `GIT_INDEX_FILE`, which is
    what makes the check see exactly what will be committed.
  - Throws `Error` with git's message. A failure is never read as "no files".
- `top(cwd, env)`: the working tree's top folder. In a linked worktree git
  sets `GIT_DIR` for hooks and then takes any `cwd` for the top, so the
  folder is looked up without `HOOK_ENV` first, unless `GIT_WORK_TREE` is
  set. Every other command runs from the result, because the paths git gives
  a hook are relative to it.
  - `cwd`: a folder in the working tree.
  - `env`: the environment git gave the process.
  - Throws `Error` outside a repository.
- `hasHead(top)`: whether the repository has a commit.
  - `top`: from `top`.
- `files(top, all)`: the added, changed and renamed files, compared with
  `HEAD`, or every file in the index with `all` or before the first commit.
  Deletions are left out, so a secret can always be removed.
  - `top`: from `top`.
  - `all`: check every tracked file.
- `staged(top, file)`: the staged content of a file, as stored.
  - `top`: from `top`.
  - `file`: a path from `files`.
- `secretReason(file, read)`: why a file looks like a secret, or `null`. It
  goes by the lower-cased file name; `.env.example` and other samples, type
  declarations, public keys and docs pass. Only an `.npmrc` is opened.
  - `file`: a path from `files`.
  - `read`: returns a file's staged content.
- `hasToken(text)`: whether an `.npmrc` sets a token, auth or password to
  anything but one `${VARIABLE}`.
  - `text`: the file's content.
- `escape(text)`: the text as a regular expression source.
  - `text`: literal text.
- `pattern(glob)`: a glob as a regular expression over the whole path from the
  repository root. `**` crosses folders, `*` and `?` do not, `{a,b}` is a
  choice of literals, and `[id]` is itself, so a route folder needs no
  escaping.
  - `glob`: an entry of `blocked` or `allowed`.
- `findings(files, settings, read)`: the refused files with their reasons.
  `allowed` wins over both a secret's name and `blocked`.
  - `files`: from `files`.
  - `settings`: from `settings`.
  - `read`: returns a file's staged content.

## Tests

`commit-check.test.mjs`: the config's shape, each secret name and its look-alikes,
`.npmrc` values, globs, and which list wins. The git reads are tested with
real repositories in `commit-cli.test.mjs`.
