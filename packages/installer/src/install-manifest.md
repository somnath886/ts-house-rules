# install-manifest.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only). Reads and writes
`.agents/ts-house-rules.json`, the record of what the last install wrote. With it a reinstall
can tell a file the project changed from one it never touched.

```json
{
  "version": "1.0.0",
  "stacks": ["next", "shadcn"],
  "hook": false,
  "settingsCreated": false,
  "skip": ["a11y-audit", "house-shadcn"],
  "declined": ["skills/typed-env/SKILL.md"],
  "files": { "rules/house-core.md": "<sha256 of what was written>" },
  "kept": { "skills/new-component/SKILL.md": "<sha256 of the shipped file the user declined>" },
  "links": ["rules/house-core.md", "skills/new-component"],
  "copies": {}
}
```

## `InstallManifest`

The manifest file. Paths are relative to `.agents/`, with `/` separators.

```ts
class InstallManifest {
  static DIR: ".agents"
  static LEGACY_DIR: ".claude"
  static FILE: "ts-house-rules.json"
  static UNIT: RegExp
  static SHIPPED: RegExp[]
  static NAME: RegExp
  static isRelativePath(path: unknown): boolean
  static isShippedPath(path: unknown): boolean
  static hash(text: string): string
  static empty(): Manifest
  static names(value: unknown): string[]
  static units(value: unknown): string[]
  static exists(dir: string): boolean
  static refuseLinks(baseDir: string): void
  static read(baseDir: string): Manifest
  static sorted(map: Record<string, string>): Record<string, string>
  static text(manifest: Manifest): string
  static write(baseDir: string, manifest: Manifest): void
}
```

`Manifest` is `{ version: string | null; stacks: string[] | null; hook: boolean | null;
settingsCreated: boolean; skip: string[]; declined: string[]; kits: string[] | null; kitsDir:
string | null; files: Record<string, string>; kept: Record<string, string>; kitFiles:
Record<string, string>; kitKept: Record<string, string>; links: string[]; copies:
Record<string, string>; ignored: string[] }`.
`hook` is whether the commit-hygiene hook is on: `false` from 0.6.1 on, which shelves the hook
(`null` before 0.3.7 or when it could not be decided). `settingsCreated` is whether an install
up to 0.6.0 created `.claude/settings.json` (so an install or uninstall may delete it once only
the hook is left in it); manifests written before this field read as `false`, and no install
sets it any more. `skip` is the names `--skip` left out; `declined` is the shipped paths the
project deleted after an install, which later installs do not write again. `kits` and `kitsDir` are the opted-in kits and the folder they went to; `kitFiles` and
`kitKept` are like `files` and `kept` for the kit files, keyed by their path from the project
root. `links` is the rules and skill folders linked from `.claude/`; `copies` maps each file that
is a copy there, because the system refused a link, to the hash of what was copied
([install-claude.md](install-claude.md)). `ignored` is never written.

- `DIR`: the folder the rules and skills are installed into.
- `LEGACY_DIR`: Claude Code's own folder, where installs before 1.0.0 put everything and where the
  links now go.
- `FILE`: the file name inside `.agents/` (and, before 1.0.0, `.claude/`).
- `UNIT`: the shape of a `links` entry: a rule file or a skill folder.
- `SHIPPED`: the path shapes an install writes, `rules/house-<name>.md` and `skills/<name>/...`,
  plus two that older ones wrote, `agents/<name>.md` (before 1.0.0) and
  `hooks/commit-hygiene.mjs` (up to 0.6.0): they stay accepted so an upgrade or an uninstall can
  remove those files.
- `NAME`: the shape of a skill or rule-layer name in `skip`.
- `isRelativePath(path)`: whether `path` is a non-empty `/`-separated relative path with no
  empty, `.` or `..` segment and no backslash. Kit file keys must pass it; the CLI then keeps only
  those the kits can be copied to.
  - `path`: a manifest key.
- `isShippedPath(path)`: whether `path` is a `/`-separated relative path with no empty, `.` or
  `..` segment and no backslash that matches `SHIPPED`.
  - `path`: a manifest key.
- `hash(text)`: the hex SHA-256 of `text`.
  - `text`: file contents.
- `empty()`: the manifest of a project with no earlier install.
- `names(value)`: the strings of `value` that match `NAME`; empty when it is not an array.
  - `value`: the manifest's `skip`.
- `units(value)`: the strings of `value` that match `UNIT`; empty when it is not an array.
  - `value`: the manifest's `links`.
- `exists(dir)`: whether the folder has a manifest.
  - `dir`: the project's `.agents` or `.claude` folder.
- `refuseLinks(baseDir)`: throws (`InstallLink.refuse`) when `baseDir` or the manifest in it
  is a symlink, a dangling one included. `read` and `write` call it first, so an install, a dry
  run and an uninstall all stop before they touch a file.
  - `baseDir`: the project's `.agents` (or, before 1.0.0, `.claude`) folder; it may not exist yet.
- `read(baseDir)`: the manifest, or `empty()` when the file is missing; fields with the wrong
  type read as empty. A `files` or `kept` key that is not a shipped path (`isShippedPath`), or
  whose value is not a string, is dropped and listed in `ignored`, so a tampered manifest can
  never point a removal or an overwrite outside the folder. A `copies` key is checked the same way. A `declined` entry that is not a
  shipped path is dropped and listed the same way, and a `skip` entry that is not a name is
  dropped.
  - `baseDir`: the project's `.agents` (or, before 1.0.0, `.claude`) folder.
  - Throws when the file is not JSON or not an object, and as `refuseLinks` does.
- `sorted(map)`: `map` with its keys in order, so the file diffs cleanly.
  - `map`: `files` or `kept`.
- `text(manifest)`: the file contents, two-space JSON ending in a newline, with `skip` and
  `declined` sorted.
  - `manifest`: the manifest to write.
- `write(baseDir, manifest)`: writes `text(manifest)` to `FILE`.
  - `baseDir`: the project's `.agents` (or, before 1.0.0, `.claude`) folder, which must exist.
  - `manifest`: the manifest to write.
  - Throws as `refuseLinks` does.

## Security

The manifest is committed and arrives through pull requests, so it is untrusted input: its keys
decide which files a later install deletes or overwrites without asking. `read` keeps only keys
the installer could have written, and `InstallPlan` checks them again before touching a file.

The manifest and the folder it is in can also be symlinks in a hostile repository. Writing
through the first would replace a file outside the project with the manifest; through the second,
every installed file would land wherever it points, such as the user's own `~/.claude`.

## Tests

`install-manifest.test.mjs`: the hash; a missing file; a round trip with sorted keys; malformed
fields; `skip`, `declined` and `settingsCreated` round-tripped sorted, and their malformed
entries dropped; `..`, absolute, backslash and unshipped keys dropped and listed; `links` and `copies` round-tripped with malformed entries dropped; the shipped
path shapes, agent files included; a symlinked manifest and a symlinked folder neither read nor
written; invalid JSON and a non-object.
