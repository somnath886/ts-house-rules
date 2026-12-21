# install-migrate.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only). Moves an install from before 1.0.0, which
lived in `.claude/`, to `.agents/`.

## `InstallMigrate`

Finds the old install, says what moves and what stays, and moves it. Paths are relative to either
folder, with `/` separators.

```ts
class InstallMigrate {
  static read(claudeDir: string, agentsDir: string): Manifest | null
  static previous(claudeDir: string, legacy: Manifest): Manifest
  static files(dir: string): string[]
  static moves(
    claudeDir: string,
    agentsDir: string,
    legacy: Manifest,
    sources: Map<string, string>,
  ): Set<string>
  static leftovers(claudeDir: string, legacy: Manifest, moves: Set<string>): Entry[]
  static move(claudeDir: string, agentsDir: string, moves: Set<string>): void
}
```

`Manifest` is from [install-manifest.md](install-manifest.md) and `Entry` from
[install-plan.md](install-plan.md).

- `read(claudeDir, agentsDir)`: the old manifest, or `null` when `.claude/` has none or is a link to
  `.agents/`.
  - `claudeDir`: the project's `.claude` folder.
  - `agentsDir`: the project's `.agents` folder.
  - Throws as `InstallManifest.read` does, so also when `.claude` is a link to somewhere else.
- `previous(claudeDir, legacy)`: the old manifest to plan the new install against, without the files
  behind a symlink, so those are installed fresh instead of taken as deleted.
  - `claudeDir`: the project's `.claude` folder.
  - `legacy`: from `read`.
- `files(dir)`: every entry under `dir` that is not a folder, links included.
  - `dir`: an absolute folder.
- `moves(claudeDir, agentsDir, legacy, sources)`: the paths to move: each recorded file that is
  still shipped and, in the folder of a recorded skill, every other file except an untouched one
  that is no longer shipped. A path that exists in `.agents/`, or is a symlink, stays.
  - `claudeDir`: the project's `.claude` folder.
  - `agentsDir`: the project's `.agents` folder.
  - `legacy`: from `read`.
  - `sources`: the files this install writes, from `InstallPlan.sources`.
- `leftovers(claudeDir, legacy, moves)`: the plan for the recorded files that do not move: `remove`
  when unchanged, `orphan` when the project changed them.
  - `claudeDir`: the project's `.claude` folder.
  - `legacy`: from `read`.
  - `moves`: from `moves`.
- `move(claudeDir, agentsDir, moves)`: moves the files and removes the folders that leaves empty.
  - `claudeDir`: the project's `.claude` folder.
  - `agentsDir`: the project's `.agents` folder.
  - `moves`: from `moves`.

## Security

The old manifest is untrusted, like the new one: only shipped paths reached without a symlink are
moved, and nothing in `.agents/` is replaced.

## Tests

`install-migrate.test.mjs`: a recorded skill moved with the project's own file in it, an unrecorded
skill left, untouched retired files planned for removal; a file already in `.agents/` kept; the
manifest read, or `null` without one. `cli.test.mjs` runs whole upgrades.
