# install-skip.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only). The exclude list: the skills and stack
rules a project chose to leave out with `--skip`, and the names `--restore` brings back.

| Name                           | Means                                            | `--skip` | `--restore` |
| ------------------------------ | ------------------------------------------------ | -------- | ----------- |
| a skill folder (`write-tests`) | every file under `.agents/skills/<name>/`        | yes      | yes         |
| `house-next`, `house-vite`, …  | the stack layer `.agents/rules/house-<stack>.md` | yes      | yes         |
| `house-core`, `house-security` | the rules every project gets                     | refused  | yes         |
| `all`                          | every skipped name and every declined file       | no       | yes         |

## `InstallSkip`

Parses, checks and applies the names. `Available` is
`{ skills: string[]; layers: string[] }`.

```ts
class InstallSkip {
  static MANDATORY: string[]
  static RETIRED: string[]
  static ALL: "all"
  static parse(text: string): string[]
  static available(sourceDir: string): Available
  static nameOf(path: string): string
  static isMandatory(path: string): boolean
  static isSkippable(path: string): boolean
  static checkSkip(names: string[], available: Available): string[]
  static checkRestore(names: string[], available: Available, remembered?: string[]): string[]
  static checkKnown(names: string[], known: string[], flag: string): void
  static merge(previous: string[], added: string[], restored: string[]): string[]
  static restores(restored: string[], path: string): boolean
  static filter(sources: Map<string, string>, skip: string[]): Map<string, string>
  static names(paths: string[]): string[]
}
```

- `MANDATORY`: `house-core` and `house-security`, which can never be skipped or declined.
- `RETIRED`: the names of the agents and the rule 1.0.0 stopped shipping, which `merge` drops from
  a remembered list.
- `ALL`: the `--restore` name that stands for everything.
- `parse(text)`: the names of a comma- or space-separated list, lower-cased, each once.
  - `text`: the flag's value.
- `available(sourceDir)`: the names this copy ships: the folders under `skills/`, sorted; and
  as `layers`, `house-<stack>` for every stack of `InstallStacks.ALL`.
  - `sourceDir`: the plugin folder.
- `nameOf(path)`: the name a shipped path belongs to: the skill folder, or the file name without
  its extension (a rule file, or the old hook script, `commit-hygiene`).
  - `path`: a path relative to `.agents/`.
- `isMandatory(path)`: whether the path is one of the `MANDATORY` rule files.
  - `path`: a path relative to `.agents/`.
- `isSkippable(path)`: whether `--skip` can leave the path out: a skill file or a rule file that is not mandatory.
  - `path`: a path relative to `.agents/`.
- `checkSkip(names, available)`: `names`, when every one is a skill or a layer.
  - `names`: from `parse`.
  - `available`: from `available`.
  - Throws when a name is mandatory or unknown, listing the names it expects.
- `checkRestore(names, available, remembered)`: `names`, when every one is a skill, a layer, a mandatory rule, `ALL` or a remembered name. `commit-hygiene` is no longer one.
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
  ones, without the restored and the `RETIRED` ones, sorted; with `ALL` restored, only the added ones.
  - `previous`: the manifest's `skip`.
  - `added`: from `--skip`.
  - `restored`: from `--restore`.
- `restores(restored, path)`: whether `--restore` names the path, by `nameOf` or `ALL`.
  - `restored`: from `--restore`.
  - `path`: a path relative to `.agents/`.
- `filter(sources, skip)`: the files to install without the skippable paths of a skipped name.
  A name in `skip` that is not skippable (a tampered manifest naming `house-core`) removes
  nothing.
  - `sources`: from `InstallPlan.sources`.
  - `skip`: the list to apply.
- `names(paths)`: the names of the paths, each once, sorted.
  - `paths`: paths relative to `.agents/`.

## Security

The manifest's `skip` list arrives through pull requests like the rest of the manifest. It can
only leave files out, and never the mandatory rules.

## Tests

`install-skip.test.mjs`: parsing; the available names; names of paths; mandatory and skippable
paths; `--skip` and `--restore` checks with their errors,
`commit-hygiene` refused by `--restore`; merging, `all` and the retired names; path matching; filtering that never
drops the mandatory rules or a path that is not skippable; unique sorted names.
