# install-uninstall.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only). Works out what `ts-house-rules uninstall`
removes from a project: the files in `.agents/` (or in `.claude/`, for an install from before 1.0.0) and the
links to them in `.claude/`. Then removes them.

| Action    | When                                                                    | Apply                                      |
| --------- | ----------------------------------------------------------------------- | ------------------------------------------ |
| `remove`  | the manifest lists the file and its hash still matches                  | deleted, with any folder that leaves empty |
| `changed` | the manifest lists the file and the project changed it since            | left, reported                             |
| `kept`    | the project kept its own file at a shipped path (the manifest's `kept`) | left, reported                             |
| `blocked` | the path is not a shipped path, or a folder or file on it is a symlink  | left untouched, reported                   |

A listed file that is already gone is not an entry. Kit files are never entries: once copied
they are the project's own source, and the command line only lists them as left.

## `InstallUninstall`

Plans and applies an uninstall. Paths are relative to the installed folder, with `/` separators.

```ts
class InstallUninstall {
  static LABELS: Record<"remove" | "changed" | "kept" | "blocked", string>
  static entries(baseDir: string, manifest: Manifest): UninstallEntry[]
  static settings(claudeDir: string, manifest: Manifest): SettingsPlan
  static ignoreLinesLeft(root: string): boolean
  static links(claudeDir: string, agentsDir: string, manifest: Manifest): string[]
  static unlink(claudeDir: string, units: string[]): void
  static apply(
    baseDir: string,
    entries: UninstallEntry[],
    settings: SettingsPlan,
  ): { removed: string[]; left: string[]; blocked: string[] }
}
```

`UninstallEntry` is `{ path: string; action: "remove" | "changed" | "kept" | "blocked" }`.
`SettingsPlan` is `{ file: string; action: "none" | "write" | "delete" | "error"; text: string |
null; error: string | null; local: boolean }`. `Manifest` is from
[install-manifest.md](install-manifest.md).

- `LABELS`: the word printed before each path.
- `entries(baseDir, manifest)`: one entry per manifest file that still exists and per kept
  file, sorted by path.
  - `baseDir`: the folder the manifest is in.
  - `manifest`: the manifest being uninstalled.
- `settings(claudeDir, manifest)`: what to do with `settings.json`: `write` it without the
  commit-hygiene hook an install up to 0.6.0 registered (`InstallSettings.remove`), `delete` it
  when the manifest says the installer created it and nothing but the hook is in it, `none` when
  there is no file or no hook, or `error` with the reason when a file that names the hook cannot
  be parsed or is a symlink (never written through). A manifest with `hook: false` (0.6.1 on, or
  an older `--no-hook`) never registered it, so the plan is `none` whatever the file holds.
  `local` is whether `settings.local.json` names the hook; that file is never changed.
  - `claudeDir`: the project's `.claude` folder.
  - `manifest`: for `hook` and `settingsCreated`.
- `ignoreLinesLeft(root)`: whether the project's `.gitignore` still re-includes the manifest
  (`!/.agents/ts-house-rules.json`, or the `.claude` one of an older install), the sign that `--apply-ignores` lines stay behind.
  - `root`: the project root.
- `links(claudeDir, agentsDir, manifest)`: the recorded links and untouched copies in `.claude/`
  that can go (`InstallClaude.removable`).
  - `claudeDir`: the project's `.claude` folder.
  - `agentsDir`: the project's `.agents` folder.
  - `manifest`: for `links` and `copies`.
- `unlink(claudeDir, units)`: removes them, and `.claude/` when that leaves it empty.
  - `claudeDir`: the project's `.claude` folder.
  - `units`: from `links`.
- `apply(baseDir, entries, settings)`: deletes the `remove` entries (checking
  `InstallPlan.safe` again), prunes the folders that leaves empty, writes or deletes the
  settings file, deletes the manifest, and removes `baseDir` itself when nothing is left in it.
  Returns what was removed, left and refused.
  - `baseDir`: the folder the manifest is in.
  - `entries`: from `entries`.
  - `settings`: from `settings`.

It restores nothing from `ts-house-rules-backup/` and never deletes that folder, and it
leaves the `.gitignore` and `.prettierignore` lines `--apply-ignores` added.

## Security

Deletes only files the manifest lists whose hash still matches, at shipped paths reached without
a symlink, so a tampered manifest or a symlinked folder cannot point a removal outside
the folder.

## Tests

`install-uninstall.test.mjs`: unchanged files removed, changed and kept ones left, missing ones
skipped; a symlinked folder blocked and its target untouched; the settings plan for no file, no
hook, a file the installer made, one the project made, one with other settings, a broken one
that names the hook (and one that does not, left alone), a hook in `settings.local.json`, a
manifest with `hook: false`, and a symlinked file refused with its target unchanged; the leftover ignore lines; files deleted, folders pruned,
the manifest and an emptied `.claude/` removed.
