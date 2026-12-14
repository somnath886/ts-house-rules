# install-tool-ignores.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only). Says which ignores of `.claude/` the
project's ESLint and Prettier lack. Without them, `eslint .` and a lint-staged `eslint --fix`
report the installed files (a project's naming rules reject the `.claude` folder name and abort
the commit), and Prettier rewrites installed files in the project's style, so the next install
sees them as changed and reports conflicts. It reads config files as text and never runs them.
With `--apply-ignores` it adds the Prettier line itself; an ESLint config is never edited.

## `InstallToolIgnores`

Detects the two tools and their ignores, and words the lines to add.

```ts
class InstallToolIgnores {
  static FLAT_CONFIGS: string[]
  static LEGACY_CONFIGS: string[]
  static PRETTIER_CONFIGS: string[]
  static PRETTIER_IGNORE: ".prettierignore"
  static PRETTIER_LINE: ".claude/"
  static QUOTED: RegExp
  static LINE: RegExp
  static text(root: string, file: string): string | null
  static first(root: string, files: string[]): { file: string; text: string } | null
  static packageJson(root: string): Record<string, unknown> | null
  static depends(pkg: Record<string, unknown> | null, name: string): boolean
  static eslint(root: string, pkg: Record<string, unknown> | null): string | null
  static prettier(root: string, pkg: Record<string, unknown> | null): string | null
  static findings(root: string): { eslint: string | null; prettier: string | null }
  static advice(root: string): string[]
  static refuseLink(root: string): void
  static applyPrettier(root: string): boolean
}
```

- `FLAT_CONFIGS`: the `eslint.config.*` names, checked in order.
- `LEGACY_CONFIGS`: the `.eslintrc*` names.
- `PRETTIER_CONFIGS`: the `.prettierrc*` and `prettier.config.*` names.
- `PRETTIER_IGNORE`: the ignore file `applyPrettier` writes.
- `PRETTIER_LINE`: the line it adds.
- `QUOTED`: a quoted ignore pattern for the folder in a flat config (`".claude/**"`,
  `'/.claude/'`, `` `**/.claude` ``); a path inside it (`".claude/rules/x.md"`) or a comment does
  not count.
- `LINE`: an ignore-file line for the folder (`.claude`, `/.claude/`, `.claude/**`, `/.claude/*`).
- `text(root, file)`: the file's text, or `null` when it is missing or unreadable.
  - `root`: the project root.
  - `file`: relative to it.
- `first(root, files)`: the first of `files` that exists, with its text; `null` when none does.
  - `root`: the project root.
  - `files`: candidate names.
- `packageJson(root)`: the parsed root `package.json`, or `null`.
  - `root`: the project root.
- `depends(pkg, name)`: whether `dependencies` or `devDependencies` names the package.
  - `pkg`: from `packageJson`.
  - `name`: a package name.
- `eslint(root, pkg)`: the line to add, or `null` when the project has no ESLint config or
  already ignores the folder. A flat config is checked for `QUOTED`; a legacy config for a
  `.eslintignore` line or a `package.json` `eslintIgnore` entry.
  - `root`: the project root.
  - `pkg`: from `packageJson`.
- `prettier(root, pkg)`: `.prettierignore: add the line .claude/`, or `null` when Prettier is
  not used (no dependency, config file or `prettier` key) or `.prettierignore` has `LINE`.
  - `root`: the project root.
  - `pkg`: from `packageJson`.
- `findings(root)`: the line each tool lacks, or `null` for a tool that is fine or not used.
  - `root`: the project root.
- `advice(root)`: the lines from `eslint` and `prettier`, in that order.
  - `root`: the project root.
- `refuseLink(root)`: throws (`InstallLink.refuse`) when `.prettierignore` is a symlink.
  - `root`: the project root.
- `applyPrettier(root)`: appends `PRETTIER_LINE` to `.prettierignore` when `prettier` asks for
  it, creating the file when it is missing and keeping its line endings; `false`, with nothing
  written, when Prettier is not used or the line is already there. Throws as `refuseLink` does
  when the line is missing.
  - `root`: the project root.

## Security

Never imports or runs the project's config. It writes one file, `.prettierignore`, and only
through `applyPrettier`, never through a symlink; it never writes an ESLint config or `.eslintignore`.

## Tests

`install-tool-ignores.test.mjs`: no tool; both ignores missing (a comment naming
`.claude/rules` does not count); the accepted ignore forms; legacy `.eslintignore` and
`eslintIgnore`; Prettier found from a config file and a `prettier` key; `QUOTED`, `LINE` and the
readers; `findings` per tool; `applyPrettier` creating the file, appending to one with its line
endings, doing nothing the second time or without Prettier, refusing a symlink, and never touching the ESLint
config.
