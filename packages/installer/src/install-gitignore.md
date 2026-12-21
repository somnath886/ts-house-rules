# install-gitignore.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only). Finds the installed files that git
ignores. A project may ignore `.claude/` (or `.agents/`); then the links Claude Code
needs (or the rules, skills and manifest themselves) would stay on one machine, and teammates and CI would
never get them. The installer reports them, and edits `.gitignore` only with `--apply-ignores`.

## `InstallGitignore`

Asks git which paths are ignored, says how to re-include them, and makes that change when asked.

```ts
class InstallGitignore {
  static FILE: ".gitignore"
  static WHOLE_DIR: RegExp
  static check(root: string, paths: string[]): Ignored[] | null
  static parse(output: string): Ignored[]
  static wholeDir(pattern: string): boolean
  static replacement(pattern: string): string
  static negation(path: string): string
  static advice(ignored: Ignored[]): string[]
  static plan(
    text: string,
    ignored: Ignored[],
  ): { text: string; replaced: string[]; added: string[]; manual: string[] }
  static refuseLink(root: string): void
  static changes(root: string, ignored: Ignored[]): boolean
  static apply(
    root: string,
    ignored: Ignored[],
  ): { text: string; replaced: string[]; added: string[]; manual: string[] }
}
```

`Ignored` is `{ path: string; source: string; line: number; pattern: string }`: the path, and
the file, line and pattern of the rule that ignores it.

- `FILE`: the ignore file `apply` edits, in the project root.
- `WHOLE_DIR`: matches the patterns that exclude `.agents` or `.claude` itself.
- `check(root, paths)`: the ignored paths, from `git check-ignore --no-index -v -z --stdin`; `[]`
  when none is ignored or there are no paths, `null` outside a git repository or when git fails.
  Runs with `core.fsmonitor` off, so the repository's config runs no program.
  - `root`: the project root.
  - `paths`: paths relative to it, such as `.claude/settings.json`.
- `parse(output)`: the entries of the `-z -v` output; a match by a negated (`!`) pattern is not
  ignored and is skipped.
  - `output`: git's output.
- `wholeDir(pattern)`: whether `pattern` excludes `.agents` or `.claude` itself (`.claude`, `/.claude/`,
  `**/.claude`). Git cannot re-include a file whose parent folder is excluded, so such a rule
  must be replaced, not negated.
  - `pattern`: a matched pattern.
- `replacement(pattern)`: the rule a whole-folder rule is replaced with, `/.agents/*` or
  `/.claude/*`, so single entries can be re-included.
  - `pattern`: one `wholeDir` accepts.
- `negation(path)`: the `.gitignore` line that re-includes the path's top folder or file under
  `.agents/` or `.claude/`: `!/.claude/skills/`, `!/.agents/ts-house-rules.json`.
  - `path`: an ignored path.
- `advice(ignored)`: the lines to print: for each whole-folder rule, `first replace the rule
<file>:<line>: <pattern> with <replacement>`, then `then add to .gitignore:` and the unique
  negations; empty when nothing is ignored.
  - `ignored`: from `check`.

- `plan(text, ignored)`: the project's `.gitignore` with the ignored files re-included. A
  whole-folder rule on a line of this file is replaced with `replacement` (`replaced`); one that
  comes from another file (a parent folder's `.gitignore`, the user's excludes) cannot be changed
  here and is listed in `manual`. The negations of `advice` that are not yet lines of the file
  are appended (`added`), after every existing rule so they win. Other lines and the file's line
  endings are kept; with nothing to replace or add the text is returned unchanged.
  - `text`: the current file, empty when there is none.
  - `ignored`: from `check`.
- `refuseLink(root)`: throws (`InstallLink.refuse`) when `.gitignore` is a symlink.
  - `root`: the project root.
- `changes(root, ignored)`: whether `apply` would write the file.
  - `root`: the project root.
  - `ignored`: from `check`.
- `apply(root, ignored)`: writes `plan` to `.gitignore` when it changes the text, and returns
  the plan. Throws as `refuseLink` does, with nothing written. Running it again after a successful apply changes nothing, because `check` then
  reports nothing.
  - `root`: the project root.
  - `ignored`: from `check`.

## Security

Writes one file, the project root's `.gitignore`, and only through `apply`, never through a
symlink (it could point at any file of the user's). Calls git with array
arguments, no shell, `core.fsmonitor` off and `--no-index`, so it reads only `.gitignore` files
and the exclude settings.

## Tests

`install-gitignore.test.mjs`: no repository and no paths; nothing ignored; a `/.claude/*` layout
with its negations; a `.claude/` rule that must be replaced; a repository fsmonitor that never
runs; negated matches skipped; whole-folder patterns and their replacements; negation lines; empty advice; a plan that
appends only the missing negations, replaces a whole-folder rule of this file, keeps CRLF and
leaves a rule from another file to the user; `apply` making the files committable, changing
nothing the second time, creating no file when nothing is ignored and refusing a symlink;
`changes` with and without ignored files.
