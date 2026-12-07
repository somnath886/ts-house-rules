# install-plan.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only). Works out what an install would do to a
project's `.claude/` folder, and does it.

| Action     | When                                                                           | Apply                                      |
| ---------- | ------------------------------------------------------------------------------ | ------------------------------------------ |
| `create`   | the file is missing                                                            | written                                    |
| `same`     | the file equals the shipped one                                                | recorded                                   |
| `update`   | the file is what the last install wrote (its hash matches the manifest)        | written                                    |
| `kept`     | the user declined this exact shipped version before                            | left; recorded in `kept`                   |
| `conflict` | anything else: the project changed it, or it was there before any install      | written or left, as chosen                 |
| `remove`   | the last install wrote it, it is no longer shipped, and it is unchanged        | deleted, with any folder that leaves empty |
| `orphan`   | the last install wrote it, it is no longer shipped, and the project changed it | left, and dropped from the manifest        |

## `InstallPlan`

Builds and applies the plan. Paths are relative to `.claude/`, with `/` separators.

```ts
class InstallPlan {
  static ALWAYS: ["core", "security"]
  static HOOK: { from: "scripts/commit-hygiene.mjs"; to: "hooks/commit-hygiene.mjs" }
  static walk(dir: string): string[]
  static posix(file: string): string
  static sources(sourceDir: string, stacks: string[]): Map<string, string>
  static read(claudeDir: string, path: string): string | null
  static build(claudeDir: string, sources: Map<string, string>, manifest: Manifest): Entry[]
  static count(entries: { action: Action }[]): Partial<Record<Action, number>>
  static pruneEmpty(claudeDir: string, path: string): void
  static apply(
    claudeDir: string,
    entries: Entry[],
    choices: Map<string, "overwrite" | "skip">,
    base: { version: string; stacks: string[] },
  ): { manifest: Manifest; done: Done }
}
```

`Entry` is `{ path, action, text, upstream }`: `text` is the shipped contents and `upstream`
their hash (both `null` for `remove` and `orphan`). `Action` is one of the table's actions.
`Done` is `{ written, removed, skipped, orphaned }`, each a list of paths. `Manifest` is from
[install-manifest.md](install-manifest.md).

- `ALWAYS`: the rule files every project gets.
- `HOOK`: where the hook script is in the plugin folder and where it goes in `.claude/`.
- `walk(dir)`: every file under `dir`, recursively.
  - `dir`: an absolute folder.
- `posix(file)`: `file` with `/` separators.
  - `file`: a relative path.
- `sources(sourceDir, stacks)`: the files to install, keyed by their path in `.claude/`:
  `rules/house-<name>.md` for `ALWAYS` and each stack, every file under `skills/`, and the hook
  script.
  - `sourceDir`: the plugin folder (`plugins/ts-house-rules`).
  - `stacks`: from `InstallStacks`.
- `read(claudeDir, path)`: the project's file, or `null` when it is missing.
  - `claudeDir`: the project's `.claude` folder.
  - `path`: relative to it.
- `build(claudeDir, sources, manifest)`: one entry per shipped file, then one per manifest
  file no longer shipped that still exists.
  - `claudeDir`: the project's `.claude` folder.
  - `sources`: from `sources`.
  - `manifest`: the previous install's manifest.
- `count(entries)`: how many entries have each action.
  - `entries`: from `build`.
- `pruneEmpty(claudeDir, path)`: removes the folders above `path` that are now empty, stopping
  at `claudeDir`.
  - `claudeDir`: the project's `.claude` folder, never removed.
  - `path`: a file just deleted.
- `apply(claudeDir, entries, choices, base)`: writes, deletes and records as the table says,
  and returns the new manifest and what was done.
  - `claudeDir`: the project's `.claude` folder.
  - `entries`: from `build`.
  - `choices`: from `InstallPrompt.resolve`; a conflict with no choice is left.
  - `base`: the version and stacks to record.

## Tests

`install-plan.test.mjs`: the source list; a first install; update, keep, remove and orphan on a
reinstall; a declined file kept until the shipped version changes; an overwrite; empty folders
pruned; counts.
