# docs-baseline.mjs

Layer: `@ts-house-rules/docs-check` `src/` (Node only, framework-free). The ratchet for every
doc rule: the baseline file (`docs.baseline`, `house-docs-baseline.json` by default) holds, per
doc, how many findings of each rule it is allowed today. `house-docs-check` fails on a doc that
gets worse (a count above its allowance, or a rule or doc not listed) and on a doc that got
better while the baseline still allows the old count, so the baseline only ever shrinks.
Ported from the oi-frontend-toolkit docs check, where only the format rules had a baseline;
here every rule does (`nodoc` is keyed by the doc that should exist), so a repo can adopt the
check before its docs are complete.

Growing it needs sign-off: `--update-baseline` refuses to raise any count without
`--allow-grow`. Fix the doc instead.

## `DocsBaseline`

Reads, compares, writes and summarises the baseline. Only `read` (bad JSON or shape) and
`update` (file system) can throw.

```ts
class DocsBaseline {
  static UPDATE: "house-docs-check --update-baseline"
  static read(file: string): Counts
  static sorted<T>(record: Record<string, T>): Record<string, T>
  static counts(findings: Finding[]): Counts
  static pairs(record: Counts): { doc: string; rule: string; count: number }[]
  static compare(baseline: Counts, counts: Counts): { over: Pair[]; fixed: Pair[] }
  static serialize(counts: Counts): string
  static update(file: string, counts: Counts, { allowGrow }?: { allowGrow?: boolean }): Update
  static newFindings(findings: Finding[], over: Pair[]): Finding[]
  static lines({ findings, over, fixed, all }: Compared): string[]
  static tally(keys: string[]): [string, number][]
  static summary(findings: Finding[], baseline: Counts, { over, fixed }: Compared): string[]
}
```

`Counts` is `{ [doc]: { [rule]: count } }`, both levels sorted. `Pair` is
`{ doc, rule, count, allowed }`. `Update` is `{ written: boolean; over: Pair[] }`.

- `UPDATE`: the command that rewrites the baseline, printed with every fixed entry.
- `read(file)`: the baseline, or `{}` when the file is missing.
  - `file`: the absolute baseline path.
  - Throws when the JSON does not parse, or is not an object of objects of non-negative
    integers (`<file> must be an object of doc path to rule counts`).
- `sorted(record)`: the same entries with sorted keys.
  - `record`: an object.
- `counts(findings)`: the findings counted per doc and rule.
  - `findings`: `DocsCheck.run`.
- `pairs(record)`: one `{ doc, rule, count }` per counted rule.
  - `record`: a `Counts`.
- `compare(baseline, counts)`: `over`: pairs whose count is above the allowance (0 when not
  listed); `fixed`: baselined pairs whose count is now lower, including docs that are gone.
  - `baseline`: the allowance.
  - `counts`: today's counts.
- `serialize(counts)`: two-space JSON with a final newline, which prettier leaves unchanged.
  - `counts`: a `Counts`.
- `update(file, counts, { allowGrow })`: writes `counts` as the new baseline (creating its
  folder) unless something is `over` and growing is not allowed.
  - `file`: the absolute baseline path.
  - `counts`: today's counts.
  - `allowGrow`: allow raising counts; default `false`.
  - Returns `{ written, over }`. Throws when the old baseline is invalid or the write fails.
- `newFindings(findings, over)`: the findings of each doc and rule that is `over`; which of them
  is new cannot be told, so all are printed.
  - `findings`: every finding.
  - `over`: from `compare`.
- `lines({ findings, over, fixed, all })`: the lines the CLI prints: the findings of what is over
  (every finding with `all`), `worse <doc>: <rule> <count>, baseline allows <n>` for a baselined
  pair that grew, and `fixed <doc>: ...; run <UPDATE>` for each fixed pair.
  - `findings`: every finding.
  - `over`: from `compare`.
  - `fixed`: from `compare`.
  - `all`: print every finding, baselined or not (`--all`); default `false`.
- `tally(keys)`: how often each key occurs, sorted by key.
  - `keys`: the keys to count.
- `summary(findings, baseline, { over, fixed })`: three lines: findings and docs with new and
  fixed counts, findings by rule, and baselined docs by area (`DocsTree.area`); none when there
  are no findings and no baseline.
  - `findings`: every finding.
  - `baseline`: the allowance.
  - `over`: from `compare`.
  - `fixed`: from `compare`.

## Tests

`docs-baseline.test.mjs`: reading a missing, a valid and refused files (an array, `null`, a
count that is not an object, a negative count, broken JSON); counting and sorting; docs that
got worse, are new, were fixed or are gone; an update that shrinks (into a folder it creates),
one refused for growing and one allowed with `allowGrow`, and the written text; the printed
lines with and without `all`; the summary.
