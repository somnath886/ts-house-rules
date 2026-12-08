# install-gitignore.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only). Finds the installed files that git
ignores. A project may ignore `/.claude/*` and re-include only `rules/` and `skills/`; then the
hook, `settings.json` and the manifest would stay on one machine, and teammates and CI would
never get them. The installer reports them and never edits `.gitignore` itself.

## `InstallGitignore`

Asks git which paths are ignored and says how to re-include them.

```ts
class InstallGitignore {
  static DIR: ".claude"
  static WHOLE_DIR: Set<string>
  static check(root: string, paths: string[]): Ignored[] | null
  static parse(output: string): Ignored[]
  static wholeDir(pattern: string): boolean
  static negation(path: string): string
  static advice(ignored: Ignored[]): string[]
}
```

`Ignored` is `{ path: string; source: string; line: number; pattern: string }`: the path, and
the file, line and pattern of the rule that ignores it.

- `DIR`: the installed folder.
- `WHOLE_DIR`: the patterns, without a leading or trailing `/`, that exclude the folder itself.
- `check(root, paths)`: the ignored paths, from `git check-ignore --no-index -v -z --stdin`; `[]`
  when none is ignored or there are no paths, `null` outside a git repository or when git fails.
  Runs with `core.fsmonitor` off, so the repository's config runs no program.
  - `root`: the project root.
  - `paths`: paths relative to it, such as `.claude/settings.json`.
- `parse(output)`: the entries of the `-z -v` output; a match by a negated (`!`) pattern is not
  ignored and is skipped.
  - `output`: git's output.
- `wholeDir(pattern)`: whether `pattern` excludes `.claude` itself (`.claude`, `/.claude/`,
  `**/.claude`). Git cannot re-include a file whose parent folder is excluded, so such a rule
  must be replaced, not negated.
  - `pattern`: a matched pattern.
- `negation(path)`: the `.gitignore` line that re-includes the path's top folder or file under
  `.claude/`: `!/.claude/hooks/`, `!/.claude/settings.json`.
  - `path`: an ignored path.
- `advice(ignored)`: the lines to print: for each whole-folder rule, `first replace the rule
<file>:<line>: <pattern> with /.claude/*`, then `then add to .gitignore:` and the unique
  negations; empty when nothing is ignored.
  - `ignored`: from `check`.

## Security

Never writes a file. Calls git with array arguments, no shell, `core.fsmonitor` off and
`--no-index`, so it reads only `.gitignore` files and the exclude settings.

## Tests

`install-gitignore.test.mjs`: no repository and no paths; nothing ignored; front-v2's
`/.claude/*` layout with its negations; a `.claude/` rule that must be replaced; a repository
fsmonitor that never runs; negated matches skipped; whole-folder patterns; negation lines; empty
advice.
