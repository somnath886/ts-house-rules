# install-skip.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only). The exclude list: the skills and optional
rule layers a project chose to leave out with `--skip`, and the names `--restore` brings back.

| Name                           | Means                                              | `--skip` | `--restore` |
| ------------------------------ | -------------------------------------------------- | -------- | ----------- |
| a skill folder (`write-tests`) | every file under `.claude/skills/<name>/`          | yes      | yes         |
| `house-next`, `house-vite`, …  | the stack layer `.claude/rules/house-<stack>.md`   | yes      | yes         |
| `house-core`, `house-security` | the rules every project gets                       | refused  | yes         |
| `commit-hygiene`               | the hook script `.claude/hooks/commit-hygiene.mjs` | no       | yes         |
| `all`                          | every skipped name and every declined file         | no       | yes         |

## `InstallSkip`

Parses, checks and applies the names.

```ts
class InstallSkip {
  static MANDATORY: string[]
  static HOOK: "commit-hygiene"
  static ALL: "all"
  static parse(text: string): string[]
  static available(sourceDir: string): { skills: string[]; layers: string[] }
  static nameOf(path: string): string
  static isMandatory(path: string): boolean
  static isSkippable(path: string): boolean
  static checkSkip(names: string[], available: { skills: string[]; layers: string[] }): string[]
  static checkRestore(
    names: string[],
    available: { skills: string[]; layers: string[] },
    remembered?: string[],
  ): string[]
  static checkKnown(names: string[], known: string[], flag: string): void
  static merge(previous: string[], added: string[], restored: string[]): string[]
  static restores(restored: string[], path: string): boolean
  static filter(sources: Map<string, string>, skip: string[]): Map<string, string>
  static names(paths: string[]): string[]
}
```

- `MANDATORY`: `house-core` and `house-security`, which can never be skipped or declined.
- `HOOK`: the name of the hook script, for `--restore`.
- `ALL`: the `--restore` name that stands for everything.
- `parse(text)`: the names of a comma- or space-separated list, lower-cased, each once.
  - `text`: the flag's value.
- `available(sourceDir)`: the names this copy ships: the folders under `skills/`, sorted, and
  `house-<stack>` for every stack of `InstallStacks.ALL`.
  - `sourceDir`: the plugin folder.
- `nameOf(path)`: the name a shipped path belongs to: the skill folder, the rule file without
  `.md`, or `HOOK`.
  - `path`: a path relative to `.claude/`.
- `isMandatory(path)`: whether the path is one of the `MANDATORY` rule files.
  - `path`: a path relative to `.claude/`.
- `isSkippable(path)`: whether `--skip` can leave the path out: a skill file or a rule file that
  is not mandatory. The hook script never is; `--no-hook` turns the hook off.
  - `path`: a path relative to `.claude/`.
- `checkSkip(names, available)`: `names`, when every one is a skill or a stack layer.
  - `names`: from `parse`.
  - `available`: from `available`.
  - Throws when a name is mandatory or unknown, listing the names it expects.
- `checkRestore(names, available, remembered)`: `names`, when every one is a skill, a layer, a
  mandatory rule, `HOOK`, `ALL` or a remembered name.
  - `names`: from `parse`.
  - `available`: from `available`.
  - `remembered`: the manifest's `skip`, so a name that is no longer shipped can still be taken
    off the list.
  - Throws when a name is unknown.
- `checkKnown(names, known, flag)`: throws for the names that are not in `known`.
  - `names`: the names given.
  - `known`: the names accepted.
  - `flag`: the flag to name in the message.
- `merge(previous, added, restored)`: the list to remember: the earlier names and the added
  ones, without the restored ones, sorted; with `ALL` restored, only the added ones.
  - `previous`: the manifest's `skip`.
  - `added`: from `--skip`.
  - `restored`: from `--restore`.
- `restores(restored, path)`: whether `--restore` names the path, by `nameOf` or `ALL`.
  - `restored`: from `--restore`.
  - `path`: a path relative to `.claude/`.
- `filter(sources, skip)`: the files to install without the skippable paths of a skipped name.
  A name in `skip` that is not skippable (a tampered manifest naming `house-core` or the hook)
  removes nothing.
  - `sources`: from `InstallPlan.sources`.
  - `skip`: the list to apply.
- `names(paths)`: the names of the paths, each once, sorted.
  - `paths`: paths relative to `.claude/`.

## Security

The manifest's `skip` list arrives through pull requests like the rest of the manifest. It can
only leave files out, and never the mandatory rules or the hook script.

## Tests

`install-skip.test.mjs`: parsing; the available names; names of paths; mandatory and skippable
paths; `--skip` and `--restore` checks with their errors; merging and `all`; path matching;
filtering that never drops the mandatory rules or the hook; unique sorted names.
