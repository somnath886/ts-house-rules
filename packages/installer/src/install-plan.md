# install-plan.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only). Works out what an install would do to a
project's `.claude/` folder, and does it.

| Action     | When                                                                           | Apply                                      |
| ---------- | ------------------------------------------------------------------------------ | ------------------------------------------ |
| `create`   | the file is missing                                                            | written                                    |
| `same`     | the file equals the shipped one                                                | recorded                                   |
| `update`   | the file is what the last install wrote (its hash matches the manifest)        | written                                    |
| `kept`     | the user declined this exact shipped version before                            | left; recorded in `kept`                   |
| `conflict` | anything else: the project changed it, or it was there before any install      | backed up and written, or left, as chosen  |
| `remove`   | the last install wrote it, it is no longer shipped, and it is unchanged        | deleted, with any folder that leaves empty |
| `orphan`   | the last install wrote it, it is no longer shipped, and the project changed it | left, and dropped from the manifest        |
| `blocked`  | the path is not a shipped path, or a folder or file on it is a symlink         | left untouched, reported                   |

## `InstallPlan`

Builds and applies the plan. Paths are relative to `.claude/`, with `/` separators.

```ts
class InstallPlan {
  static ALWAYS: ["core", "security"]
  static HOOK: { from: "scripts/commit-hygiene.mjs"; to: "hooks/commit-hygiene.mjs" }
  static BACKUP_DIR: "ts-house-rules-backup"
  static walk(dir: string): string[]
  static posix(file: string): string
  static sources(sourceDir: string, stacks: string[]): Map<string, string>
  static linkFree(claudeDir: string, path: string): boolean
  static DEFAULTS: PlanOptions
  static options(options: Partial<PlanOptions>): PlanOptions
  static safe(claudeDir: string, path: string, allowed?: (path: string) => boolean): boolean
  static read(claudeDir: string, path: string): string | null
  static build(
    claudeDir: string,
    sources: Map<string, string>,
    manifest: Manifest,
    options?: Partial<PlanOptions>,
  ): Entry[]
  static count(entries: { action: Action }[]): Partial<Record<Action, number>>
  static pruneEmpty(claudeDir: string, path: string): void
  static backupPath(path: string, prefix?: string): string
  static backup(claudeDir: string, path: string, options?: BackupOptions): boolean
  static apply(
    claudeDir: string,
    entries: Entry[],
    choices: Map<string, "overwrite" | "skip">,
    base: { version: string; stacks: string[] },
    options?: Partial<PlanOptions> & BackupOptions,
  ): { manifest: Manifest; done: Done }
}
```

`Entry` is `{ path, action, text, upstream }`: `text` is the shipped contents and `upstream`
their hash (both `null` for `remove` and `orphan`). `Action` is one of the table's actions.
`Done` is `{ written, removed, skipped, orphaned, blocked, backedUp }`, each a list of paths. `Manifest` is from
[install-manifest.md](install-manifest.md).

- `ALWAYS`: the rule files every project gets.
- `HOOK`: where the hook script is in the plugin folder and where it goes in `.claude/`.
- `BACKUP_DIR`: the folder in `.claude/` that keeps the project's copy of every file an install
  overwrote. The installer never removes it and never records it in the manifest.
- `walk(dir)`: every file under `dir`, recursively.
  - `dir`: an absolute folder.
- `posix(file)`: `file` with `/` separators.
  - `file`: a relative path.
- `sources(sourceDir, stacks)`: the files to install, keyed by their path in `.claude/`:
  `rules/house-<name>.md` for `ALWAYS` and each stack, every file under `skills/`, and the hook
  script.
  - `sourceDir`: the plugin folder (`plugins/ts-house-rules`).
  - `stacks`: from `InstallStacks`.
- `linkFree(claudeDir, path)`: whether no existing folder or file from `claudeDir` down to
  `path` is a symlink, so a write or a removal cannot land outside `.claude/`.
  - `claudeDir`: the project's `.claude` folder.
  - `path`: relative to it.
- `DEFAULTS`: the `.claude/` plan: `allowed` is `InstallManifest.isShippedPath`, `removes` is
  `true`, `normalize` is the identity and `backupUpdates` is `false`.
- `options(options)`: `DEFAULTS` with `options` laid over them.
  - `options`: `{ allowed, removes, normalize, backupUpdates }`, all optional. The kits plan
    passes `allowed` = the paths the kits can be copied to; `removes: false`, so a dropped kit's
    files are never deleted (project code imports them); `normalize` =
    `InstallKits.normalize`, so a file the project's formatter only reformatted counts as
    unchanged (hashes in the manifest are of the normalized text); and `backupUpdates: true`,
    so an update keeps the project's copy too.
- `safe(claudeDir, path, allowed)`: `allowed(path)` and `linkFree`.
  - `claudeDir`: the folder the paths are relative to (`.claude/`, or the project root for kits).
  - `path`: relative to it.
  - `allowed`: the path check; `InstallManifest.isShippedPath` by default.
- `read(claudeDir, path)`: the project's file, or `null` when it is missing.
  - `claudeDir`: the project's `.claude` folder.
  - `path`: relative to it.
- `build(claudeDir, sources, manifest, options)`: one entry per shipped file, then one per
  manifest file no longer shipped that still exists; any path that is not `safe` is `blocked`.
  With `removes: false` an unchanged file that is no longer shipped is an `orphan`, not a
  `remove`. Files are compared through `normalize`: one that differs from the shipped text only
  in what `normalize` drops is `same` and is not rewritten.
  - `claudeDir`: the base folder (`.claude/`, or the project root for kits).
  - `sources`: from `sources`, or `InstallKits.sources`.
  - `manifest`: the previous install's `files` and `kept` (or `kitFiles` and `kitKept`).
  - `options`: as for `options`.
- `count(entries)`: how many entries have each action.
  - `entries`: from `build`.
- `pruneEmpty(claudeDir, path)`: removes the folders above `path` that are now empty, stopping
  at `claudeDir`.
  - `claudeDir`: the project's `.claude` folder, never removed.
  - `path`: a file just deleted.
- `backupPath(path, prefix)`: where `path`'s backup goes, relative to the backup root.
  - `path`: a shipped path.
  - `prefix`: put before `path` (`kits/` for kit files); empty by default.
- `backup(claudeDir, path, options)`: copies the file at `path` to `backupPath(path, prefix)`
  under the backup root, replacing an older backup; `false`, with nothing written, when a folder
  on the backup path is a symlink.
  - `claudeDir`: the base folder of `path`.
  - `path`: a conflicting file about to be overwritten.
  - `options`: `{ backupRoot, backupPrefix }`; the root defaults to `claudeDir` and the prefix to
    empty. Kit files are backed up under `.claude/ts-house-rules-backup/kits/`.
- `apply(claudeDir, entries, choices, base)`: writes, deletes and records as the table says,
  and returns the new manifest and what was done. It checks `safe` again before every write and
  removal and leaves a failing entry in `blocked`. A conflict chosen for overwrite, and with
  `backupUpdates` an update, is backed up first (`backedUp`); when the backup cannot be written
  the file is left and `blocked`.
  - `claudeDir`: the project's `.claude` folder.
  - `entries`: from `build`.
  - `choices`: from `InstallPrompt.resolve`; a conflict with no choice is left.
  - `base`: the version and stacks to record.
  - `options`: the plan options and the backup options.

## Security

Never writes or deletes outside `.claude/`: every path must be a shipped path and reach its file
without passing a symlink, checked when the plan is built and again when it is applied.

## Tests

`install-plan.test.mjs`: the source list; a first install; update, keep, remove and orphan on a
reinstall; a declined file kept until the shipped version changes; an overwrite; empty folders
pruned; a symlinked `skills/` folder left untouched; a `../` removal refused; an overwrite backed
up, nothing backed up on creates and updates, and an overwrite refused when the backup folder is
a symlink; comparison through `normalize` with a backed-up update; counts.
