# install-claude.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only). Claude Code reads `.claude/` and not
`.agents/`, so each installed rule and skill folder gets a relative symlink there.

| Action    | When                                                                      | Apply                     |
| --------- | ------------------------------------------------------------------------- | ------------------------- |
| `link`    | nothing is there, or only files this install moves or removes             | linked, or copied (below) |
| `same`    | the link is right, or belongs to a changed file that is no longer shipped | kept                      |
| `refresh` | an untouched copy is there                                                | replaced                  |
| `shared`  | `.claude`, or its `rules` or `skills` folder, is a link to `.agents`      | nothing to do             |
| `left`    | the project has its own file, folder or link there                        | left, reported            |
| `blocked` | the folder above is a symlink to somewhere else                           | nothing written, reported |
| `unlink`  | an earlier install linked it and its target is gone or going              | removed                   |

Where the system refuses symlinks (Windows without Developer Mode), the files are copied instead,
their hashes go in the manifest's `copies`, and each install refreshes the copies nobody changed.

## `InstallClaude`

Plans and makes the links. A unit is a rule file (`rules/house-core.md`) or a skill folder
(`skills/new-module`).

```ts
class InstallClaude {
  static INSTALLED: Action[]
  static LABELS: Record<"link" | "unlink" | "left" | "blocked", string>
  static unit(path: string): string | null
  static units(entries: Entry[]): string[]
  static pointsTo(link: string, target: string): boolean
  static files(claudeDir: string, unit: string): string[]
  static copied(claudeDir: string, path: string, copies: Record<string, string>): boolean
  static present(file: string): boolean
  static action(
    claudeDir: string,
    agentsDir: string,
    unit: string,
    copies: Record<string, string>,
    going: Set<string>,
  ): LinkAction
  static plan(
    claudeDir: string,
    agentsDir: string,
    entries: Entry[],
    manifest: Manifest,
    going?: Set<string>,
  ): LinkEntry[]
  static removable(
    claudeDir: string,
    agentsDir: string,
    unit: string,
    copies: Record<string, string>,
  ): boolean
  static remove(claudeDir: string, unit: string): void
  static clearEmpty(dir: string): void
  static link(
    claudeDir: string,
    agentsDir: string,
    unit: string,
    symlink?: typeof symlinkSync,
  ): Record<string, string>
  static apply(
    claudeDir: string,
    agentsDir: string,
    plan: LinkEntry[],
    copies: Record<string, string>,
    symlink?: typeof symlinkSync,
  ): { links: string[]; copies: Record<string, string>; linked: string[]; left: string[] }
}
```

`LinkEntry` is `{ path: string; action: LinkAction }`, where `LinkAction` is one of the table's
actions. `Entry` and `Action` are from [install-plan.md](install-plan.md), `Manifest` from
[install-manifest.md](install-manifest.md).

- `INSTALLED`: the plan actions that leave a file in `.agents/`.
- `LABELS`: the word printed before each path; the other actions are not printed.
- `unit(path)`: the unit a shipped path stands for: a rule itself, the folder of a `SKILL.md`, and
  `null` for a skill's other files.
  - `path`: relative to `.agents/`.
- `units(entries)`: the units an install leaves in `.agents/`, sorted.
  - `entries`: from `InstallPlan.build`.
- `pointsTo(link, target)`: whether `link` is a symlink that leads to `target`, which may be missing.
  - `link`: an absolute path.
  - `target`: an absolute path.
- `files(claudeDir, unit)`: the unit's files, relative to `claudeDir`, links included.
  - `claudeDir`: the project's `.claude` folder.
  - `unit`: one that exists.
- `copied(claudeDir, path, copies)`: whether the file is a copy an install made, unchanged.
  - `claudeDir`: the project's `.claude` folder.
  - `path`: relative to it.
  - `copies`: the manifest's `copies`.
- `present(file)`: whether something is at the path, a dangling link included.
  - `file`: an absolute path.
- `action(claudeDir, agentsDir, unit, copies, going)`: the table's action for one installed unit.
  - `claudeDir`: the project's `.claude` folder.
  - `agentsDir`: the project's `.agents` folder.
  - `unit`: from `units`.
  - `copies`: the manifest's `copies`.
  - `going`: the paths in `.claude/` this install moves or removes before linking.
- `plan(claudeDir, agentsDir, entries, manifest, going)`: an entry per installed unit, then one per
  recorded link that is no longer an installed unit.
  - `claudeDir`: the project's `.claude` folder.
  - `agentsDir`: the project's `.agents` folder.
  - `entries`: from `InstallPlan.build`.
  - `manifest`: the previous install's `links` and `copies`.
  - `going`: as above.
- `removable(claudeDir, agentsDir, unit, copies)`: whether what is there is the installer's own: a
  link to the unit in `.agents/`, or an untouched copy.
  - `claudeDir`: the project's `.claude` folder.
  - `agentsDir`: the project's `.agents` folder.
  - `unit`: a recorded link.
  - `copies`: the manifest's `copies`.
- `remove(claudeDir, unit)`: removes the link or copy and the folders that leaves empty.
  - `claudeDir`: the project's `.claude` folder.
  - `unit`: a `removable` or `refresh` one.
- `clearEmpty(dir)`: removes `dir` if it holds nothing but empty folders.
  - `dir`: an absolute path, which may be missing.
- `link(claudeDir, agentsDir, unit, symlink)`: makes the relative link, or copies the unit when the
  system refuses it; returns the hashes of the copied files, none for a link.
  - `claudeDir`: the project's `.claude` folder.
  - `agentsDir`: the project's `.agents` folder.
  - `unit`: one that exists in `.agents/` and not in `.claude/`.
  - `symlink`: `symlinkSync`; tests pass one that fails.
- `apply(claudeDir, agentsDir, plan, copies, symlink)`: carries out the plan and returns the `links`
  and `copies` to record, what was newly linked, and what turned out to be taken.
  - `claudeDir`: the project's `.claude` folder.
  - `agentsDir`: the project's `.agents` folder.
  - `plan`: from `plan`.
  - `copies`: the previous manifest's `copies`.
  - `symlink`: as for `link`.

## Security

Writes nothing through a symlinked `.claude` folder or one inside it, never replaces a file the
installer did not make, and removes only links that lead to the same unit in `.agents/`, whatever
the manifest claims.

## Tests

`install-claude.test.mjs`: the units of a plan; copies when links are refused, refreshed only when
untouched; a link to somewhere else left; a linked folder never written through, and one that leads
to `.agents` needing no links. `cli.test.mjs` covers links made, removed and left out in whole runs.
