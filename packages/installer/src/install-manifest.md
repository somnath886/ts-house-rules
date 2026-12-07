# install-manifest.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only). Reads and writes
`.claude/ts-house-rules.json`, the record of what the last install wrote. With it a reinstall
can tell a file the project changed from one it never touched.

```json
{
  "version": "0.3.0",
  "stacks": ["next", "shadcn"],
  "files": { "rules/house-core.md": "<sha256 of what was written>" },
  "kept": { "skills/new-component/SKILL.md": "<sha256 of the shipped file the user declined>" }
}
```

## `InstallManifest`

The manifest file. Paths are relative to `.claude/`, with `/` separators.

```ts
class InstallManifest {
  static FILE: "ts-house-rules.json"
  static hash(text: string): string
  static empty(): Manifest
  static read(claudeDir: string): Manifest
  static sorted(map: Record<string, string>): Record<string, string>
  static text(manifest: Manifest): string
  static write(claudeDir: string, manifest: Manifest): void
}
```

`Manifest` is `{ version: string | null; stacks: string[] | null; files: Record<string, string>;
kept: Record<string, string> }`.

- `FILE`: the file name inside `.claude/`.
- `hash(text)`: the hex SHA-256 of `text`.
  - `text`: file contents.
- `empty()`: the manifest of a project with no earlier install.
- `read(claudeDir)`: the manifest, or `empty()` when the file is missing; fields with the wrong
  type read as empty.
  - `claudeDir`: the project's `.claude` folder.
  - Throws when the file is not JSON or not an object.
- `sorted(map)`: `map` with its keys in order, so the file diffs cleanly.
  - `map`: `files` or `kept`.
- `text(manifest)`: the file contents, two-space JSON ending in a newline.
  - `manifest`: the manifest to write.
- `write(claudeDir, manifest)`: writes `text(manifest)` to `FILE`.
  - `claudeDir`: the project's `.claude` folder, which must exist.
  - `manifest`: the manifest to write.

## Tests

`install-manifest.test.mjs`: the hash; a missing file; a round trip with sorted keys; malformed
fields; invalid JSON and a non-object.
