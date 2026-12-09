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
| `declined` | an earlier install knew the file, the project deleted it, and it is declinable | not written; recorded in `declined`        |

## `InstallPlan`

Builds and applies the plan. Paths are relative to `.claude/`, with `/` separators.

```ts
class InstallPlan {
  static ALWAYS: ["core", "security", "agents"]
  static BACKUP_DIR: "ts-house-rules-backup"
  static walk(dir: string): string[]
  static posix(file: string): string
  static sources(sourceDir: string, stacks: string[]): Map<string, string>
  static agentNames(sourceDir: string): string[]
  static linkFree(claudeDir: string, path: string): boolean
  static DEFAULTS: PlanOptions
  static BACKUP_LIMIT: number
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
  static backup(claudeDir: string, path: string, options?: BackupOptions): string | null
  static apply(
    claudeDir: string,
    entries: Entry[],
    choices: Map<string, "overwrite" | "skip">,
    base: { version: string; stacks: string[] },
    options?: Partial<PlanOptions> & BackupOptions,
  ): { manifest: Manifest; done: Done }
  static nothingDone(): Done
}
```

`Entry` is `{ path, action, text, upstream }`: `text` is the shipped contents and `upstream`
their hash (both `null` for `remove` and `orphan`); a `declined` entry also has `fresh`, `true`
the first time the deletion is seen. `Action` is one of the table's actions.
`Done` is `{ written, removed, skipped, orphaned, blocked, backedUp, declined }`, each a list of
paths (`declined` holds only the fresh ones). `Manifest` is from
[install-manifest.md](install-manifest.md).

- `ALWAYS`: the rule files every install writes. `house-agents` among them can be skipped
  (`InstallSkip.OPTIONAL_RULES`).
- `BACKUP_DIR`: the folder in `.claude/` that keeps the project's copy of every file an install
  overwrote. The installer never removes it and never records it in the manifest.
- `walk(dir)`: every file under `dir`, recursively.
  - `dir`: an absolute folder.
- `posix(file)`: `file` with `/` separators.
  - `file`: a relative path.
- `sources(sourceDir, stacks)`: the files to install, keyed by their path in `.claude/`:
  `rules/house-<name>.md` for `ALWAYS` and each stack, every file under `skills/`,
  `agents/<name>.md` for each of `agentNames`. The shelved commit-hygiene script is not one of
  them, so `build` plans a `remove` (or an `orphan`, when changed here) for the copy an older
  install wrote.
  - `sourceDir`: the plugin folder (`plugins/ts-house-rules`).
  - `stacks`: from `InstallStacks`.
- `agentNames(sourceDir)`: the agent definitions this copy ships: the kebab-case `.md` files
  directly under `agents/`, without `.md`, sorted; none when the folder is missing.
  - `sourceDir`: the plugin folder.
- `linkFree(claudeDir, path)`: whether no existing folder or file from `claudeDir` down to
  `path` is a symlink, so a write or a removal cannot land outside `.claude/`.
  - `claudeDir`: the project's `.claude` folder.
  - `path`: relative to it.
- `DEFAULTS`: the `.claude/` plan: `allowed` is `InstallManifest.isShippedPath`, `removes` is
  `true`, `normalize` is the identity, `backupUpdates` is `false`, and `declinable` and `restore`
  accept no path.
- `BACKUP_LIMIT`: how many copies of one file the backup folder may hold before an overwrite is
  refused.
- `options(options)`: `DEFAULTS` with `options` laid over them.
  - `options`: `{ allowed, removes, normalize, backupUpdates, declinable, restore }`, all
    optional. `declinable(path)` says whether a deleted file may stay deleted (the command line
    passes every path except the mandatory rules); `restore(path)` says a `--restore` names it, so it is written again. The kits plan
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
  in what `normalize` drops is `same` and is not rewritten. A shipped file that is missing, that
  the manifest knows (`files`, `kept` or `declined`), that is `declinable` and not named by
  `restore` is `declined`: the project deleted it, so it is not written again.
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
  under the backup root and returns where the copy is. An existing backup is never overwritten:
  when one with the same bytes is already there it is reused, and otherwise the copy goes to the
  first free name with a numeric suffix (`SKILL.md.1`, `SKILL.md.2`). `null`, with nothing
  written, when a folder or file on the backup path is a symlink or `BACKUP_LIMIT` names are
  taken.
  - `claudeDir`: the base folder of `path`.
  - `path`: a conflicting file about to be overwritten.
  - `options`: `{ backupRoot, backupPrefix }`; the root defaults to `claudeDir` and the prefix to
    empty. Kit files are backed up under `.claude/ts-house-rules-backup/kits/`.
- `apply(claudeDir, entries, choices, base)`: writes, deletes and records as the table says,
  and returns the new manifest and what was done. It checks `safe` again before every write and
  removal and leaves a failing entry in `blocked`. A conflict chosen for overwrite, and with
  `backupUpdates` an update, is backed up first (`backedUp`); when the backup cannot be written
  the file is left and `blocked`. No backup is made when the project's file already equals the
  shipped text. A `declined` entry is recorded in the manifest's `declined` and, when fresh, in
  `done.declined`.
  - `claudeDir`: the project's `.claude` folder.
  - `entries`: from `build`.
  - `choices`: from `InstallPrompt.resolve`; a conflict with no choice is left.
  - `base`: the version and stacks to record.
  - `options`: the plan options and the backup options.
- `nothingDone()`: a `Done` with every list empty.

## Security

Never writes or deletes outside `.claude/`: every path must be a shipped path and reach its file
without passing a symlink, checked when the plan is built and again when it is applied.

## Tests

`install-plan.test.mjs`: the source list, without the shelved hook script; the agent names
(top-level kebab-case files only, none without the folder); the hook script a 0.6.0 install
wrote removed, and left as an orphan when changed here; a first install; update, keep, remove and orphan on a
reinstall; a declined file kept until the shipped version changes; an overwrite; empty folders
pruned; a symlinked `skills/` folder left untouched; a `../` removal refused; an overwrite backed
up, nothing backed up on creates and updates, an earlier backup never overwritten (the same copy
reused, a different one given a suffix), no backup when the file equals the shipped text, and an
overwrite refused when the backup folder is a symlink; a deleted file declined, reported fresh
once, kept declined across a new shipped version and written again on restore, with a mandatory
file and a plan without `declinable` re-creating it; comparison through `normalize` with a
backed-up update; counts.
