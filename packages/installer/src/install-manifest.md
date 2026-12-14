# install-manifest.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only). Reads and writes
`.claude/ts-house-rules.json`, the record of what the last install wrote. With it a reinstall
can tell a file the project changed from one it never touched.

```json
{
  "version": "0.6.1",
  "stacks": ["next", "shadcn"],
  "hook": false,
  "settingsCreated": false,
  "skip": ["a11y-audit", "house-shadcn"],
  "declined": ["skills/typed-env/SKILL.md"],
  "files": { "rules/house-core.md": "<sha256 of what was written>" },
  "kept": { "skills/new-component/SKILL.md": "<sha256 of the shipped file the user declined>" }
}
```

## `InstallManifest`

The manifest file. Paths are relative to `.claude/`, with `/` separators.

```ts
class InstallManifest {
  static FILE: "ts-house-rules.json"
  static SHIPPED: RegExp[]
  static NAME: RegExp
  static isRelativePath(path: unknown): boolean
  static isShippedPath(path: unknown): boolean
  static hash(text: string): string
  static empty(): Manifest
  static names(value: unknown): string[]
  static refuseLinks(claudeDir: string): void
  static read(claudeDir: string): Manifest
  static sorted(map: Record<string, string>): Record<string, string>
  static text(manifest: Manifest): string
  static write(claudeDir: string, manifest: Manifest): void
}
```

`Manifest` is `{ version: string | null; stacks: string[] | null; hook: boolean | null;
settingsCreated: boolean; skip: string[]; declined: string[]; kits: string[] | null; kitsDir:
string | null; files: Record<string, string>; kept: Record<string, string>; kitFiles:
Record<string, string>; kitKept: Record<string, string>; ignored: string[] }`.
`hook` is whether the commit-hygiene hook is on: `false` from 0.6.1 on, which shelves the hook
(`null` before 0.3.7 or when it could not be decided). `settingsCreated` is whether an install
up to 0.6.0 created `.claude/settings.json` (so an install or uninstall may delete it once only
the hook is left in it); manifests written before this field read as `false`, and no install
sets it any more. `skip` is the names `--skip` left out; `declined` is the shipped paths the
project deleted after an install, which later installs do not write again. `kits` and `kitsDir` are the opted-in kits and the folder they went to; `kitFiles` and
`kitKept` are like `files` and `kept` for the kit files, keyed by their path from the project
root. `ignored` is never written.

- `FILE`: the file name inside `.claude/`.
- `SHIPPED`: the path shapes an install writes: `rules/house-<name>.md`, `skills/<name>/...` and
  `agents/<name>.md`, plus `hooks/commit-hygiene.mjs`, which installs up to 0.6.0 wrote: it
  stays accepted so a later install or an uninstall can remove that file.
- `NAME`: the shape of a skill, agent or rule-layer name in `skip`.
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
- `refuseLinks(claudeDir)`: throws (`InstallLink.refuse`) when `claudeDir` or the manifest in it
  is a symlink, a dangling one included. `read` and `write` call it first, so an install, a dry
  run and an uninstall all stop before they touch a file.
  - `claudeDir`: the project's `.claude` folder; it may not exist yet.
- `read(claudeDir)`: the manifest, or `empty()` when the file is missing; fields with the wrong
  type read as empty. A `files` or `kept` key that is not a shipped path (`isShippedPath`), or
  whose value is not a string, is dropped and listed in `ignored`, so a tampered manifest can
  never point a removal or an overwrite outside `.claude/`. A `declined` entry that is not a
  shipped path is dropped and listed the same way, and a `skip` entry that is not a name is
  dropped.
  - `claudeDir`: the project's `.claude` folder.
  - Throws when the file is not JSON or not an object, and as `refuseLinks` does.
- `sorted(map)`: `map` with its keys in order, so the file diffs cleanly.
  - `map`: `files` or `kept`.
- `text(manifest)`: the file contents, two-space JSON ending in a newline, with `skip` and
  `declined` sorted.
  - `manifest`: the manifest to write.
- `write(claudeDir, manifest)`: writes `text(manifest)` to `FILE`.
  - `claudeDir`: the project's `.claude` folder, which must exist.
  - `manifest`: the manifest to write.
  - Throws as `refuseLinks` does.

## Security

The manifest is committed and arrives through pull requests, so it is untrusted input: its keys
decide which files a later install deletes or overwrites without asking. `read` keeps only keys
the installer could have written, and `InstallPlan` checks them again before touching a file.

The manifest and the `.claude` folder can also be symlinks in a hostile repository. Writing
through the first would replace a file outside the project with the manifest; through the second,
every installed file would land wherever it points, such as the user's own `~/.claude`.

## Tests

`install-manifest.test.mjs`: the hash; a missing file; a round trip with sorted keys; malformed
fields; `skip`, `declined` and `settingsCreated` round-tripped sorted, and their malformed
entries dropped; `..`, absolute, backslash and unshipped keys dropped and listed; the shipped
path shapes, agent files included; a symlinked manifest and a symlinked folder neither read nor
written; invalid JSON and a non-object.
