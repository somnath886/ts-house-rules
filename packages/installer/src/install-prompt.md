# install-prompt.mjs

Layer: `@ts-house-rules/installer` `src/` (Node only, no I/O of its own). The questions the
installer asks in a terminal: which stacks to install, and what to do with each file that
conflicts.

## `InstallPrompt`

Every question goes through the `ask` function it is given, so tests script the answers. An
`ask` that returns `null` or `undefined` (input closed) quits a conflict question and accepts
the detected stacks.

```ts
class InstallPrompt {
  static CHOICES: string
  static REASON: { true: string; false: string }
  static resolve(
    conflicts: { path: string; display?: string }[],
    { mode, ask, diff, log, manifest }: ResolveOptions,
  ): Promise<Map<string, "overwrite" | "skip"> | null>
  static stacks(detected: Stack[], { ask, parse }: StacksOptions): Promise<Stack[]>
}
```

`ResolveOptions` is `{ mode, ask, diff, log, manifest }` and `StacksOptions` is
`{ ask, parse }`, as described below; `ask` is
`(question: string) => Promise<string | null | undefined>`. `Manifest` is from [install-manifest.md](install-manifest.md); `Stack` from
[install-stacks.md](install-stacks.md).

- `CHOICES`: the answer line: `o` overwrite (the project's copy is backed up first), `s` skip,
  `d` diff, `O` overwrite all, `S` skip all, `q` quit.
- `REASON`: why a file conflicts, keyed by whether the manifest knows the path ("changed here
  since the last install") or not ("already here, not written by an earlier install").
- `resolve(conflicts, { mode, ask, diff, log, manifest })`: a choice per conflicting path, or `null` when the user quits
  (the installer then writes nothing). `d` shows the diff and asks again; an unknown answer asks
  again; `O` and `S` apply to this file and every later one.
  - `conflicts`: the plan entries whose action is `conflict`, named by `display` or as `.agents/<path>`.
  - `mode`: a choice for every file without asking (`--overwrite`, `--keep`), or `null`
    to ask.
  - `ask`: asks one question and resolves to the typed line.
  - `diff`: shows the difference between the project's file and the shipped one.
  - `log`: prints one line.
  - `manifest`: the previous install's manifest, for `REASON`.
- `stacks(detected, { ask, parse })`: the detected list on Enter, else the typed list; asks again
  after a list `parse` rejects.
  - `detected`: from `InstallStacks.detect`.
  - `ask`: as above.
  - `parse`: `InstallStacks.parse`.

## Tests

`install-prompt.test.mjs`: a mode with no questions; per-file answers with a diff, bad input and
overwrite-all; closed input; quit; the stacks on Enter, after an invalid list, and with none
detected.
